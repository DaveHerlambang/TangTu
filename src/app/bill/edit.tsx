import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { ChoiceSheet } from '@/components/ChoiceSheet';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormField } from '@/components/FormField';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ShareBadge } from '@/components/ShareBadge';
import { TextField } from '@/components/TextField';
import { Touchable } from '@/components/Touchable';
import { WalletSheet } from '@/components/WalletSheet';
import { brandLogo } from '@/brands/logos';
import { billHasPayments, deleteBill, getBill, putBackBill, saveBill, setBillEnded, type BillInput } from '@/db/billsRepository';
import { listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useWallets } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { formatDayMonth, formatDayMonthYear, formatMonthYear } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import type { Bill, BillFrequency, Id } from '@/types/models';
import { BILL_FREQUENCIES, BILL_NAME_MAX, dayDate, splitDay } from '@/utils/bills';
import { categoryName } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { localDayKey } from '@/utils/format';
import { hapticSuccess, hapticTick } from '@/utils/haptics';
import { installmentParts } from '@/utils/creditCard';
import { currencySymbol, formatMoney, formatQuickAmount } from '@/utils/money';
import { brandSuggestions, matchBrand } from '@/utils/shares';

interface Draft {
  name: string;
  /** The first letter even when the name matches a logo. */
  letter: boolean;
  /** Digits as typed. */
  amount: string;
  frequency: BillFrequency;
  firstDue: string;
  walletId: Id | null;
  categoryId: Id | null;
  /** An installment on a card (0.15.0): its price and months, as typed. */
  installment: boolean;
  price: string;
  months: string;
}

const invalidate = () => useAppStore.getState().invalidateData();
const BILLS_TAB = '/bills' as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const digitsOf = (v: string) => (/\d/.test(v) ? v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15) : '');
const shown = (digits: string) => (digits === '' ? '' : formatQuickAmount(Number(digits), 'IDR'));

/**
 * A bill's editor (0.14.0, §4): its name (the logo follows as you type, as on Patungan), what it costs, how often
 * (weekly, every 2 weeks, monthly, yearly), the first due day, and where it's paid from and its expense category
 * (both optional: the payment sheet asks and remembers). A bill with payments is ended, not deleted; one without is
 * deleted after a confirm, with Undo. A shared subscription's bill is changed from the share, not here.
 */
export default function BillEditorScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const params = useLocalSearchParams<{ id?: string; day?: string; wallet?: string; installment?: string }>();
  const id = params.id ?? null;
  const startDay = params.day && DAY.test(params.day) ? params.day : localDayKey(new Date());

  const load = useCallback(
    async (db: Db) => {
      const [bill, categories, paid] = await Promise.all([
        id === null ? null : getBill(db, id),
        listCategories(db, 'EXPENSE'),
        id === null ? false : billHasPayments(db, id),
      ]);
      return { bill, categories, paid };
    },
    [id],
  );
  const { data, error, reload, db } = useDbQuery(load);
  const wallets = useWallets();
  const existing = data?.bill ?? null;
  const [edits, setEdits] = useState<Draft | null>(null);
  const [sheet, setSheet] = useState<'date' | 'wallet' | 'category' | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const fromBill = (b: Bill | null): Draft =>
    b
      ? {
          name: b.name,
          letter: b.logo === null && matchBrand(b.name) !== null,
          amount: String(b.amount),
          frequency: b.frequency,
          firstDue: b.first_due,
          walletId: b.wallet_id,
          categoryId: b.category_id,
          installment: !!b.installment_total,
          price: b.installment_total ? String(b.installment_total) : '',
          months: b.installment_months ? String(b.installment_months) : '',
        }
      : {
          name: '',
          letter: false,
          amount: '',
          frequency: 'monthly',
          firstDue: startDay,
          walletId: params.wallet ?? null,
          categoryId: null,
          installment: params.installment === '1',
          price: '',
          months: '',
        };
  const draft = edits ?? (id === null || data ? fromBill(existing) : null);
  const set = (patch: Partial<Draft>) => setEdits({ ...(draft as Draft), ...patch });

  // A category made through "New expense category" is chosen when we come back (as in the transaction form).
  useFocusEffect(
    useCallback(() => {
      const picked = useAppStore.getState().pickedCategoryId;
      if (picked !== null) {
        useAppStore.getState().setPickedCategoryId(null);
        setEdits((prev) => (prev ? { ...prev, categoryId: picked } : prev));
      }
    }, []),
  );

  const frequencyOptions = useMemo(() => BILL_FREQUENCIES.map((f) => ({ value: f, label: t(`bills.freq.${f}`) })), [t]);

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
  if (id !== null && data && (!existing || existing.share_id !== null)) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <Card>
          <AppText tone="muted">{t('error.bill.notFound')}</AppText>
        </Card>
      </View>
    );
  }
  if (!draft) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const categories = data?.categories ?? [];
  const matched = matchBrand(draft.name);
  const logo = draft.letter ? null : matched;
  const suggestions = brandSuggestions(draft.name);
  const wallet = wallets.wallets.find((w) => w.id === draft.walletId) ?? null;
  // On a credit card (0.15.0): recorded by itself, so a category is needed; it may be an installment.
  const onCard = (wallet ?? wallets.main)?.kind === 'card';
  const installment = onCard && draft.installment;
  const price = Number(draft.price || 0);
  const months = Number(draft.months || 0);
  const installmentOk = installment && price >= months && months >= 2 && months <= 120;
  const parts = installmentOk ? installmentParts(price, months, draft.firstDue) : null;
  const amount = installment ? (installmentOk ? Math.floor(price / months) : 0) : Number(draft.amount || 0);
  const category = categories.find((x) => x.id === draft.categoryId) ?? null;
  const first = dayDate(draft.firstDue);
  const [, , firstDay] = splitDay(draft.firstDue);

  const repeatText = (() => {
    switch (draft.frequency) {
      case 'weekly':
        return t('bills.edit.first.weekly', { date: formatDayMonthYear(first, lang) });
      case 'biweekly':
        return t('bills.edit.first.biweekly', { date: formatDayMonthYear(first, lang) });
      case 'yearly':
        return t('bills.edit.first.yearly', { date: formatDayMonth(first, lang) });
      default:
        return t(firstDay > 28 ? 'bills.edit.first.monthlyLast' : 'bills.edit.first.monthly', { day: String(firstDay) });
    }
  })();

  const input = (): BillInput => ({
    name: draft.name,
    logo,
    amount,
    frequency: draft.frequency,
    firstDue: draft.firstDue,
    walletId: draft.walletId,
    categoryId: draft.categoryId,
    installment: installment ? { total: price, months } : null,
  });

  const save = async () => {
    if (busy) return;
    setTried(true);
    if (!draft.name.trim() || amount <= 0 || (onCard && !draft.categoryId)) return;
    setBusy(true);
    try {
      if (existing) {
        const before = existing;
        await saveBill(db, existing.id, input());
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.bill.saved'),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await saveBill(db, before.id, {
              name: before.name,
              logo: before.logo,
              amount: before.amount,
              frequency: before.frequency,
              firstDue: before.first_due,
              walletId: before.wallet_id,
              categoryId: before.category_id,
              installment:
                before.installment_total && before.installment_months ? { total: before.installment_total, months: before.installment_months } : null,
            });
            invalidate();
          },
        });
      } else {
        const newId = await saveBill(db, null, input());
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.bill.added', { name: draft.name.trim() }),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await deleteBill(db, newId).catch(unlessGone('bill.notFound'));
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

  const setEnded = async (b: Bill, at: string | null) => {
    try {
      await setBillEnded(db, b.id, at);
      invalidate();
      router.back();
      showToast({
        message: t(at ? 'toast.bill.ended' : 'toast.bill.restarted', { name: b.name }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await setBillEnded(db, b.id, b.ended_at);
          invalidate();
        },
      });
    } catch (e) {
      fail(e);
    }
  };

  const remove = (b: Bill) => {
    showAlert(t('dialog.deleteBill.title'), t('dialog.deleteBill.body', { name: b.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            const removed = await deleteBill(db, b.id);
            invalidate();
            router.dismissTo(BILLS_TAB);
            showToast({
              kind: 'deleted',
              message: t('toast.bill.deleted', { name: b.name }),
              actionLabel: t('common.undo'),
              onAction: async () => {
                await putBackBill(db, removed);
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

  const fieldButton = (label: string, value: string, onPress: () => void, leading?: React.ReactNode) => (
    <Touchable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 48,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        backgroundColor: pressed || hovered ? c.track : c.surface,
      })}
    >
      {leading}
      <AppText variant="body" numberOfLines={1} style={{ flex: 1 }}>
        {value}
      </AppText>
      <Icon name="chevron-down" size={14} color={c.text} />
    </Touchable>
  );

  const nameMessage = tried && !draft.name.trim() ? t('error.bill.nameEmpty') : null;
  const amountMessage = tried && amount <= 0 ? t(installment ? 'error.bill.installment' : 'error.bill.amount') : null;
  const categoryMessage = tried && onCard && !draft.categoryId ? t('error.bill.cardCategory') : null;
  const shownWallet = wallet ?? wallets.main;

  return (
    <>
      <Stack.Screen options={{ title: t(existing ? 'screen.editBill' : 'screen.newBill') }} />
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
      >
        <FormField label={t('bills.edit.name')} message={nameMessage}>
          <TextField
            value={draft.name}
            onChangeText={(name) => set({ name })}
            placeholder={t('bills.edit.name.placeholder')}
            accessibilityLabel={t('bills.edit.name')}
            maxLength={BILL_NAME_MAX}
            autoCapitalize="words"
            returnKeyType="done"
            leading={<ShareBadge name={draft.name} logo={logo} size={30} />}
          />
          {suggestions.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {suggestions.map((s) => (
                <Touchable
                  key={s.key}
                  onPress={() => {
                    hapticTick();
                    set({ name: s.title, letter: false });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('shares.edit.useName', { name: s.title })}
                  style={({ pressed, hovered }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingLeft: 4,
                    paddingRight: spacing.md,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: pressed || hovered ? c.border : c.track,
                  })}
                >
                  <ShareBadge name={s.title} logo={s.key} size={26} />
                  <AppText variant="label">{s.title}</AppText>
                </Touchable>
              ))}
            </View>
          ) : null}
          {matched ? (
            <Touchable
              onPress={() => set({ letter: !draft.letter })}
              accessibilityRole="button"
              hitSlop={6}
              style={({ pressed }) => ({ alignSelf: 'flex-start', ...pressScale(pressed, 'link') })}
            >
              <AppText variant="label" style={{ color: c.primaryText }}>
                {draft.letter ? t('shares.edit.useLogo', { name: brandLogo(matched)?.title ?? '' }) : t('shares.edit.useLetter')}
              </AppText>
            </Touchable>
          ) : null}
          {!draft.letter && matched ? (
            <AppText variant="caption" tone="muted">
              {t('shares.edit.logoNote')}
            </AppText>
          ) : null}
        </FormField>

        {onCard ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 }}>
            <AppText variant="label" style={{ flex: 1 }}>
              {t('bill.installment.toggle')}
            </AppText>
            <Switch
              value={draft.installment}
              onValueChange={(on) => set({ installment: on, ...(on ? { frequency: 'monthly' as const } : null) })}
              accessibilityLabel={t('bill.installment.toggle')}
              trackColor={{ false: c.track, true: c.primary }}
              thumbColor={c.surface}
            />
          </View>
        ) : null}

        {installment ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 2 }}>
                <FormField label={t('bill.installment.price')} message={amountMessage}>
                  <TextField
                    value={shown(draft.price)}
                    onChangeText={(v) => set({ price: digitsOf(v) })}
                    accessibilityLabel={t('bill.installment.price')}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    leading={
                      <AppText variant="label" tone="muted">
                        {currencySymbol('IDR')}
                      </AppText>
                    }
                  />
                </FormField>
              </View>
              <View style={{ flex: 1 }}>
                <FormField label={t('bill.installment.months')}>
                  <TextField
                    value={draft.months}
                    onChangeText={(v) => set({ months: v.replace(/\D/g, '').slice(0, 3) })}
                    accessibilityLabel={t('bill.installment.months')}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={3}
                  />
                </FormField>
              </View>
            </View>
            {parts ? (
              <AppText variant="caption" tone="muted">
                {t('bill.installment.hint', {
                  amount: formatMoney(amount, 'IDR'),
                  month: (() => {
                    const [y, m] = splitDay(parts[parts.length - 1].day);
                    return formatMonthYear(y, m, lang);
                  })(),
                })}
              </AppText>
            ) : null}
          </View>
        ) : (
        <FormField label={t('bills.edit.amount')} message={amountMessage}>
          <TextField
            value={shown(draft.amount)}
            onChangeText={(v) => set({ amount: digitsOf(v) })}
            placeholder={t('bills.edit.amount.placeholder')}
            accessibilityLabel={t('bills.edit.amount')}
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

        {installment ? null : (
          <FormField label={t('bills.edit.frequency')}>
            <SegmentedControl options={frequencyOptions} value={draft.frequency} onChange={(frequency) => set({ frequency })} />
          </FormField>
        )}

        <FormField label={installment ? t('bill.installment.first') : t('bills.edit.first')}>
          {fieldButton(installment ? t('bill.installment.first') : t('bills.edit.first'), formatDayMonthYear(first, lang), () => setSheet('date'), (
            <Icon name="calendar-outline" size={18} color={c.text} />
          ))}
          <AppText variant="caption" tone="muted">
            {repeatText}
          </AppText>
        </FormField>

        <FormField label={t('tx.wallet.payFrom')}>
          {fieldButton(
            t('tx.wallet.payFrom'),
            shownWallet ? wallets.name(shownWallet) : t('wallet.main'),
            () => setSheet('wallet'),
            shownWallet ? <CategoryBadge icon={shownWallet.icon} tint={shownWallet.tint} size={28} /> : null,
          )}
          {onCard ? (
            <AppText variant="caption" tone="muted">
              {t('bill.onCard.hint')}
            </AppText>
          ) : null}
        </FormField>

        <FormField label={t('tx.category')} optional={!onCard} message={categoryMessage}>
          {categories.length > 0
            ? fieldButton(
                t('tx.category'),
                category ? categoryName(category, lang) : t('bills.edit.noCategory'),
                () => setSheet('category'),
                category ? <CategoryBadge icon={category.icon} tint={category.tint} size={28} /> : null,
              )
            : null}
          <AppText variant="caption" tone="muted">
            {t('bills.edit.category.hint')}
          </AppText>
          <Button
            label={t('bills.pay.newCategory')}
            kind="ghost"
            size="sm"
            icon="add"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => router.push({ pathname: '/category/edit', params: { kind: 'EXPENSE', pick: '1' } })}
          />
        </FormField>

        <View style={{ gap: spacing.sm }}>
          <Button label={t('common.save')} onPress={() => void save()} loading={busy} />
          {existing ? (
            existing.ended_at !== null && !existing.installment_total ? (
              <>
                <AppText variant="caption" tone="muted">
                  {t('bills.endedOn', { date: formatDayMonthYear(new Date(existing.ended_at), lang) })}
                </AppText>
                <Button label={t('bills.restart')} kind="soft" icon="refresh" onPress={() => void setEnded(existing, null)} />
              </>
            ) : data?.paid ? (
              <>
                <Button
                  label={t('bills.end')}
                  kind="soft"
                  icon="stop-circle-outline"
                  onPress={() => void setEnded(existing, new Date().toISOString())}
                />
                <AppText variant="caption" tone="muted">
                  {t('bills.end.hint')}
                </AppText>
              </>
            ) : (
              <>
                <Button label={t('bills.delete')} kind="danger" icon="trash-outline" onPress={() => remove(existing)} />
                <AppText variant="caption" tone="muted">
                  {t('bills.delete.hint')}
                </AppText>
              </>
            )
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      {sheet === 'date' && (
        <DatePickerSheet
          value={first}
          title={t('bills.edit.first')}
          onClose={() => setSheet(null)}
          onPick={(d) => {
            set({ firstDue: localDayKey(d) });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'wallet' && (
        <WalletSheet
          title={t('tx.wallet.payFrom')}
          wallets={wallets.wallets}
          balances={wallets.balances}
          oldDebt={wallets.oldDebt}
          selected={shownWallet?.id ?? null}
          reveals={() => true}
          onClose={() => setSheet(null)}
          onPick={(choice) => {
            if (choice !== 'all') set({ walletId: choice });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'category' && (
        <ChoiceSheet
          title={t('tx.category')}
          options={categories.map((x) => ({
            key: x.id,
            label: categoryName(x, lang),
            leading: <CategoryBadge icon={x.icon} tint={x.tint} size={32} />,
          }))}
          value={draft.categoryId ?? ''}
          onClose={() => setSheet(null)}
          onPick={(key) => {
            set({ categoryId: key });
            setSheet(null);
          }}
        />
      )}
    </>
  );
}
