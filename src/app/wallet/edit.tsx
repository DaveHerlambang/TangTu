import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormField } from '@/components/FormField';
import { Icon } from '@/components/Icon';
import { IconPickerSheet } from '@/components/IconPickerSheet';
import { LoadError } from '@/components/LoadError';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { TintPicker } from '@/components/TintPicker';
import { Touchable } from '@/components/Touchable';
import type { CategoryIcon } from '@/constants/categories';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { archiveWallet, cardInputOf, createWallet, deleteWallet, getWallet, putWallet, updateWallet, walletUsage } from '@/db/walletsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { formatWeekdayDayMonth } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, type TintKey } from '@/theme/themes';
import type { Wallet, WalletKind } from '@/types/models';
import { iconLabelKey } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { hapticSuccess } from '@/utils/haptics';
import { currencySymbol, formatQuickAmount } from '@/utils/money';
import { walletName } from '@/utils/walletNames';

interface Draft {
  /** A credit card (0.15.0) or a wallet; chosen only for a new one. */
  kind: WalletKind;
  name: string;
  /** Digits as typed; '' = not filled in yet (the starting balance must be filled in, 0 is fine). */
  start: string;
  since: Date;
  icon: CategoryIcon;
  tint: TintKey;
  /** A card's terms, as typed (digits). */
  statementDay: string;
  dueAfter: string;
  /** '' = no limit. */
  limit: string;
  /** '' = none. */
  openingDebt: string;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const digits = (v: string, max: number) =>
  v
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, max);
const invalidate = () => useAppStore.getState().invalidateData();

/**
 * A wallet's editor (0.7.0, §4): name, starting balance (required; 0 is fine) and the day it counts from, icon and
 * colour. An existing wallet can be archived (it has transactions) or deleted (it has none); the main wallet can
 * be renamed but stays. Saving closes and offers Undo, like every change (§5).
 */
export default function WalletEditorScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const params = useLocalSearchParams<{ id?: string; kind?: string }>();
  const id = params.id ?? null;

  const load = useCallback(
    async (db: Db) => (id === null ? { wallet: null, uses: 0 } : { wallet: await getWallet(db, id), uses: await walletUsage(db, id) }),
    [id],
  );
  const { data, error, reload, db } = useDbQuery(load);
  const existing = data?.wallet ?? null;
  const [edits, setEdits] = useState<Draft | null>(null);
  const [missingStart, setMissingStart] = useState(false);
  const [sheet, setSheet] = useState<'icon' | 'since' | null>(null);
  const [busy, setBusy] = useState(false);

  const fromWallet = (w: Wallet | null): Draft => {
    if (!w) {
      const card = params.kind === 'card';
      return {
        kind: card ? 'card' : 'wallet',
        name: '',
        start: '',
        since: startOfDay(new Date()),
        icon: card ? 'card' : 'wallet',
        tint: card ? 'rose' : 'sky',
        statementDay: '',
        dueAfter: '',
        limit: '',
        openingDebt: '',
      };
    }
    const terms = cardInputOf(w);
    return {
      kind: w.kind,
      name: w.name ?? '',
      start: w.balance_since === null && w.start_balance === 0 ? '' : String(w.start_balance),
      since: startOfDay(w.balance_since ? new Date(w.balance_since) : new Date()),
      icon: w.icon,
      tint: w.tint,
      statementDay: w.kind === 'card' ? String(terms.statementDay) : '',
      dueAfter: w.kind === 'card' ? String(terms.dueAfterDays) : '',
      limit: terms.limit === null ? '' : String(terms.limit),
      openingDebt: w.opening_debt > 0 ? String(w.opening_debt) : '',
    };
  };
  const draft = edits ?? (id === null || data ? fromWallet(existing) : null);
  const set = (patch: Partial<Draft>) => setEdits({ ...(draft as Draft), ...patch });

  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  if (error && !data) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <LoadError onRetry={() => void reload()} />
      </View>
    );
  }
  if (id !== null && data && !existing) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <Card>
          <AppText tone="muted">{t('error.wallet.notFound')}</AppText>
        </Card>
      </View>
    );
  }
  if (!draft) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const isMain = existing?.is_main ?? false;
  const isCard = draft.kind === 'card';
  const uses = data?.uses ?? 0;
  const input = () => ({
    name: draft.name.trim() || null,
    icon: draft.icon,
    tint: draft.tint,
    startBalance: isCard ? 0 : Number(draft.start || 0),
    balanceSince: startOfDay(draft.since).toISOString(),
    ...(isCard
      ? {
          card: {
            statementDay: Number(draft.statementDay || 0),
            dueAfterDays: Number(draft.dueAfter || 0),
            limit: draft.limit === '' ? null : Number(draft.limit),
            openingDebt: Number(draft.openingDebt || 0),
          },
        }
      : null),
  });

  const save = async () => {
    if (busy) return;
    if (!isCard && draft.start === '') {
      setMissingStart(true);
      return;
    }
    setBusy(true);
    try {
      if (existing) {
        const before = existing;
        await updateWallet(db, existing.id, input());
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.wallet.saved'),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await putWallet(db, before);
            invalidate();
          },
        });
      } else {
        const newId = await createWallet(db, input());
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.wallet.added', { name: draft.name.trim() }),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await deleteWallet(db, newId).catch(unlessGone('wallet.notFound'));
            invalidate();
          },
        });
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const archive = async (w: Wallet) => {
    try {
      await archiveWallet(db, w.id);
      if (useAppStore.getState().selectedWallet === w.id) useAppStore.getState().setSelectedWallet(null);
      invalidate();
      router.back();
      showToast({
        kind: 'archived',
        message: t('toast.wallet.archived', { name: walletName(w, translator) }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await putWallet(db, w);
          invalidate();
        },
      });
    } catch (e) {
      fail(e);
    }
  };

  const remove = (w: Wallet) => {
    const name = walletName(w, translator);
    showAlert(t('dialog.deleteWallet.title'), t('dialog.deleteWallet.body', { name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            const removed = await deleteWallet(db, w.id);
            if (useAppStore.getState().selectedWallet === w.id) useAppStore.getState().setSelectedWallet(null);
            invalidate();
            router.back();
            showToast({
              kind: 'deleted',
              message: t('toast.wallet.deleted', { name }),
              actionLabel: t('common.undo'),
              onAction: async () => {
                await putWallet(db, removed);
                invalidate();
              },
            });
          } catch (e) {
            fail(e);
          }
        },
      },
    ]);
  };

  const startShown = draft.start === '' ? '' : formatQuickAmount(Number(draft.start), 'IDR');
  const amountField = (value: string, onChange: (v: string) => void, label: string, placeholder: string) => (
    <TextField
      value={value === '' ? '' : formatQuickAmount(Number(value), 'IDR')}
      onChangeText={(v) => onChange(/\d/.test(v) ? digits(v, 15) : '')}
      placeholder={placeholder}
      accessibilityLabel={label}
      keyboardType="number-pad"
      inputMode="numeric"
      leading={
        <AppText variant="label" tone="muted">
          {currencySymbol('IDR')}
        </AppText>
      }
    />
  );
  const dayField = (value: string, onChange: (v: string) => void, label: string) => (
    <TextField
      value={value}
      onChangeText={(v) => onChange(digits(v, 2))}
      accessibilityLabel={label}
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={2}
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: t(existing ? 'screen.editWallet' : 'screen.newWallet') }} />
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
      >
        {existing ? null : (
          <FormField label={t('wallet.kind')} message={t('wallet.kind.hint')}>
            <SegmentedControl<WalletKind>
              options={[
                { value: 'wallet', label: t('wallet.kind.wallet') },
                { value: 'card', label: t('wallet.kind.card') },
              ]}
              value={draft.kind}
              onChange={(kind) =>
                set({
                  kind,
                  // An untouched badge follows the kind.
                  ...(draft.icon === (draft.kind === 'card' ? 'card' : 'wallet') ? { icon: kind === 'card' ? 'card' : 'wallet' } : null),
                  ...(draft.tint === (draft.kind === 'card' ? 'rose' : 'sky') ? { tint: kind === 'card' ? 'rose' : 'sky' } : null),
                })
              }
            />
          </FormField>
        )}

        <FormField label={t('editor.name')} message={isMain ? t('wallet.name.mainHint') : null}>
          <TextField
            value={draft.name}
            onChangeText={(name) => set({ name })}
            placeholder={isMain ? t('wallet.main') : isCard ? t('card.name.placeholder') : t('wallet.name.placeholder')}
            accessibilityLabel={t('editor.name')}
            maxLength={40}
            returnKeyType="done"
            autoCapitalize="sentences"
          />
        </FormField>

        {isCard ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <FormField label={t('card.statementDay')}>
                  {dayField(draft.statementDay, (statementDay) => set({ statementDay }), t('card.statementDay'))}
                </FormField>
              </View>
              <View style={{ flex: 1 }}>
                <FormField label={t('card.dueAfter')}>{dayField(draft.dueAfter, (dueAfter) => set({ dueAfter }), t('card.dueAfter'))}</FormField>
              </View>
            </View>
            <AppText variant="caption" tone="muted" style={{ marginTop: -spacing.sm }}>
              {`${t('card.statementDay.hint')} ${t('card.dueAfter.hint')}`}
            </AppText>
            <FormField label={`${t('card.limit')} (${t('common.optional')})`}>
              {amountField(draft.limit, (limit) => set({ limit }), t('card.limit'), t('card.limit.placeholder'))}
            </FormField>
            <FormField label={t('card.openingDebt')} message={t('card.openingDebt.hint')}>
              {amountField(draft.openingDebt, (openingDebt) => set({ openingDebt }), t('card.openingDebt'), t('card.openingDebt.placeholder'))}
            </FormField>
          </>
        ) : null}

        {isCard ? null : (
          <FormField label={t('wallet.start')} message={missingStart && draft.start === '' ? t('wallet.start.needed') : null}>
            <TextField
              value={startShown}
              onChangeText={(v) => {
                const digits = v
                  .replace(/\D/g, '')
                  .replace(/^0+(?=\d)/, '')
                  .slice(0, 15);
                set({ start: /\d/.test(v) ? digits : '' });
              }}
              placeholder={t('wallet.start.placeholder')}
              accessibilityLabel={t('wallet.start')}
              keyboardType="number-pad"
              inputMode="numeric"
              leading={
                <AppText variant="label" tone="muted">
                  {currencySymbol('IDR')}
                </AppText>
              }
            />
          </FormField>
        )}

        {isCard ? null : (
          <FormField label={t('wallet.since')} message={t('wallet.since.hint')}>
            <Touchable
              onPress={() => setSheet('since')}
              accessibilityRole="button"
              accessibilityLabel={`${t('wallet.since')}: ${formatWeekdayDayMonth(draft.since, lang)}`}
              style={({ pressed, hovered }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                minHeight: 46,
                paddingHorizontal: spacing.md,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: c.border,
                backgroundColor: pressed || hovered ? c.track : c.surface,
                alignSelf: 'flex-start',
              })}
            >
              <Icon name="calendar-outline" size={18} color={c.text} />
              <AppText variant="label">{formatWeekdayDayMonth(draft.since, lang)}</AppText>
              <Icon name="chevron-down" size={14} color={c.text} />
            </Touchable>
          </FormField>
        )}

        <FormField label={t('editor.icon')}>
          <Touchable
            onPress={() => setSheet('icon')}
            accessibilityRole="button"
            accessibilityLabel={`${t('editor.icon.change')}: ${t(iconLabelKey(draft.icon))}`}
            style={({ pressed, hovered }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              minHeight: 52,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: pressed || hovered ? c.track : c.surface,
              borderWidth: 1.5,
              borderColor: c.border,
            })}
          >
            <CategoryBadge icon={draft.icon} tint={draft.tint} />
            <AppText variant="body" style={{ flex: 1 }}>
              {t(iconLabelKey(draft.icon))}
            </AppText>
            <AppText variant="label" style={{ color: c.primaryText }}>
              {t('editor.icon.change')}
            </AppText>
          </Touchable>
        </FormField>

        <FormField label={t('editor.colour')}>
          <TintPicker value={draft.tint} onChange={(tint) => set({ tint })} />
        </FormField>

        <View style={{ gap: spacing.sm }}>
          <Button label={t('common.save')} onPress={save} loading={busy} />
          {existing && !isMain ? (
            uses > 0 ? (
              <>
                <Button label={t('wallet.archive')} kind="soft" icon="archive-outline" onPress={() => void archive(existing)} />
                <AppText variant="caption" tone="muted">
                  {t('wallet.archive.hint')}
                </AppText>
              </>
            ) : (
              <>
                <Button label={t('wallet.delete')} kind="danger" icon="trash-outline" onPress={() => remove(existing)} />
                <AppText variant="caption" tone="muted">
                  {t('wallet.delete.hint')}
                </AppText>
              </>
            )
          ) : null}
          {isMain ? (
            <AppText variant="caption" tone="muted">
              {t('wallet.main.hint')}
            </AppText>
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      {sheet === 'icon' && (
        <IconPickerSheet
          value={draft.icon}
          tint={draft.tint}
          onClose={() => setSheet(null)}
          onPick={(icon) => {
            set({ icon });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'since' && (
        <DatePickerSheet
          value={draft.since}
          title={t('wallet.since')}
          onClose={() => setSheet(null)}
          onPick={(day) => {
            set({ since: startOfDay(day) });
            setSheet(null);
          }}
        />
      )}
    </>
  );
}
