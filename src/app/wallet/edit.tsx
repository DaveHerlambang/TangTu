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
import { TextField } from '@/components/TextField';
import { TintPicker } from '@/components/TintPicker';
import { Touchable } from '@/components/Touchable';
import type { CategoryIcon } from '@/constants/categories';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import {
  archiveWallet,
  createWallet,
  deleteWallet,
  getWallet,
  putWallet,
  updateWallet,
  walletUsage,
} from '@/db/walletsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { formatWeekdayDayMonth } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, type TintKey } from '@/theme/themes';
import type { Wallet } from '@/types/models';
import { iconLabelKey } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { hapticSuccess } from '@/utils/haptics';
import { currencySymbol, formatQuickAmount } from '@/utils/money';
import { walletName } from '@/utils/walletNames';

interface Draft {
  name: string;
  /** Digits as typed; '' = not filled in yet (the starting balance must be filled in, 0 is fine). */
  start: string;
  since: Date;
  icon: CategoryIcon;
  tint: TintKey;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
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
  const params = useLocalSearchParams<{ id?: string }>();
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

  const fromWallet = (w: Wallet | null): Draft =>
    w
      ? {
          name: w.name ?? '',
          start: w.balance_since === null && w.start_balance === 0 ? '' : String(w.start_balance),
          since: startOfDay(w.balance_since ? new Date(w.balance_since) : new Date()),
          icon: w.icon,
          tint: w.tint,
        }
      : { name: '', start: '', since: startOfDay(new Date()), icon: 'wallet', tint: 'sky' };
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
  const uses = data?.uses ?? 0;
  const input = () => ({
    name: draft.name.trim() || null,
    icon: draft.icon,
    tint: draft.tint,
    startBalance: Number(draft.start || 0),
    balanceSince: startOfDay(draft.since).toISOString(),
  });

  const save = async () => {
    if (busy) return;
    if (draft.start === '') {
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

  return (
    <>
      <Stack.Screen options={{ title: t(existing ? 'screen.editWallet' : 'screen.newWallet') }} />
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
      >
        <FormField label={t('editor.name')} message={isMain ? t('wallet.name.mainHint') : null}>
          <TextField
            value={draft.name}
            onChangeText={(name) => set({ name })}
            placeholder={isMain ? t('wallet.main') : t('wallet.name.placeholder')}
            accessibilityLabel={t('editor.name')}
            maxLength={40}
            returnKeyType="done"
            autoCapitalize="sentences"
          />
        </FormField>

        <FormField label={t('wallet.start')} message={missingStart && draft.start === '' ? t('wallet.start.needed') : null}>
          <TextField
            value={startShown}
            onChangeText={(v) => {
              const digits = v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15);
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
