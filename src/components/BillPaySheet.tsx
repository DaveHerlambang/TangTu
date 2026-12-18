import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CategoryBadge } from '@/components/CategoryBadge';
import { FormField } from '@/components/FormField';
import { Icon } from '@/components/Icon';
import { ShareBadge } from '@/components/ShareBadge';
import { TextField } from '@/components/TextField';
import { Touchable } from '@/components/Touchable';
import { recordBillPayment } from '@/db/billsRepository';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { deleteTransaction } from '@/db/transactionsRepository';
import { useWallets } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { formatDayMonthYear } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import type { Bill, Category, Id } from '@/types/models';
import { billPaymentNote, dayDate } from '@/utils/bills';
import { categoryName } from '@/utils/categoryNames';
import { hapticSuccess, hapticTick } from '@/utils/haptics';
import { currencySymbol, formatMoney, formatQuickAmount } from '@/utils/money';

const invalidate = () => useAppStore.getState().invalidateData();
const digitsOf = (v: string) => (/\d/.test(v) ? v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15) : '');

interface BillPaySheetProps {
  bill: Bill;
  /** The due day it pays, "YYYY-MM-DD". */
  due: string;
  /** The expense categories to pick from. */
  categories: readonly Category[];
  onClose: () => void;
  onFail: (e: unknown) => void;
  db: Db;
}

/**
 * Paying a bill (0.14.0, §4), like a member's payment on Patungan: the amount (the bill's, changeable for a month
 * that cost more or less), where it's paid from and its expense category (the bill's, changeable right here, no
 * second sheet), today's date and the note it will carry. Saving writes one expense transaction linked to the due
 * day and offers Undo; deleting that transaction later opens the day again.
 */
export function BillPaySheet({ bill, due, categories, onClose, onFail, db }: BillPaySheetProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, lang } = useT();
  const wallets = useWallets();
  const now = useMemo(() => new Date(), []);
  const [amount, setAmount] = useState(String(bill.amount));
  const [open, setOpen] = useState<'wallet' | 'category' | null>(null);
  const [walletId, setWalletId] = useState<Id | null>(bill.wallet_id);
  const [categoryId, setCategoryId] = useState<Id | null>(
    categories.some((x) => x.id === bill.category_id) ? bill.category_id : categories.length === 1 ? categories[0].id : null,
  );
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [tried, setTried] = useState(false);

  const wallet = wallets.wallets.find((w) => w.id === walletId) ?? wallets.main;
  const category = categories.find((x) => x.id === categoryId) ?? null;
  const value = Number(amount || 0);
  const note = billPaymentNote(bill);
  const money = (n: number) => formatMoney(n, 'IDR');

  const save = async () => {
    if (busy) return;
    setTried(true);
    if (value <= 0) return;
    if (!category) {
      setMissing(true);
      setOpen('category');
      return;
    }
    setBusy(true);
    try {
      const txId = await recordBillPayment(db, {
        bill,
        due,
        amount: value,
        ...(wallet ? { walletId: wallet.id } : null),
        categoryId: category.id,
        note,
        occurredAt: new Date().toISOString(),
      });
      invalidate();
      hapticSuccess();
      onClose();
      showToast({
        message: t('toast.bill.paid', { name: bill.name }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await deleteTransaction(db, txId).catch(unlessGone('transaction.notFound'));
          invalidate();
        },
      });
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  const picker = (label: string, shown: string, badge: ReactNode, which: 'wallet' | 'category') => (
    <Touchable
      onPress={() => setOpen(open === which ? null : which)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open === which }}
      accessibilityLabel={`${label}: ${shown}`}
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 52,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        backgroundColor: pressed || hovered ? c.track : c.surface,
      })}
    >
      {badge}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" tone="muted">
          {label}
        </AppText>
        <AppText variant="body" numberOfLines={1}>
          {shown}
        </AppText>
      </View>
      <Icon name={open === which ? 'chevron-up' : 'chevron-down'} size={16} color={c.text} />
    </Touchable>
  );

  const option = (key: string, label: string, badge: ReactNode, on: boolean, pick: () => void) => (
    <Touchable
      key={key}
      onPress={() => {
        hapticTick();
        pick();
        setOpen(null);
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 48,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: on || pressed || hovered ? c.track : 'transparent',
      })}
    >
      {badge}
      <AppText variant="body" numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </AppText>
      {on ? <Icon name="checkmark" size={18} color={c.primaryText} /> : null}
    </Touchable>
  );

  return (
    <BottomSheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: 620 }} contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <ShareBadge name={bill.name} logo={bill.logo} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="title" accessibilityRole="header" numberOfLines={2}>
              {t('bills.pay.title', { name: bill.name })}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t('bills.pay.due', { date: formatDayMonthYear(dayDate(due), lang) })}
            </AppText>
          </View>
        </View>

        <FormField label={t('bills.pay.amount')} message={tried && value <= 0 ? t('error.bill.amount') : null}>
          <TextField
            value={amount === '' ? '' : formatQuickAmount(Number(amount), 'IDR')}
            onChangeText={(v) => setAmount(digitsOf(v))}
            accessibilityLabel={t('bills.pay.amount')}
            keyboardType="number-pad"
            inputMode="numeric"
            leading={
              <AppText variant="label" tone="muted">
                {currencySymbol('IDR')}
              </AppText>
            }
          />
        </FormField>

        {picker(
          t('tx.wallet.payFrom'),
          wallet ? wallets.name(wallet) : t('wallet.main'),
          wallet ? <CategoryBadge icon={wallet.icon} tint={wallet.tint} size={32} /> : null,
          'wallet',
        )}
        {open === 'wallet' ? (
          <View style={{ gap: 2 }} accessibilityRole="radiogroup">
            {wallets.wallets.map((w) =>
              option(w.id, wallets.name(w), <CategoryBadge icon={w.icon} tint={w.tint} size={30} />, w.id === wallet?.id, () => setWalletId(w.id)),
            )}
          </View>
        ) : null}

        {picker(
          t('tx.category'),
          category ? categoryName(category, lang) : t('bills.pay.pickCategory'),
          category ? <CategoryBadge icon={category.icon} tint={category.tint} size={32} /> : null,
          'category',
        )}
        {missing && !category ? (
          <AppText variant="label" style={{ color: c.primaryText }}>
            {t('error.transaction.category')}
          </AppText>
        ) : null}
        {open === 'category' ? (
          <View style={{ gap: 2 }} accessibilityRole="radiogroup">
            {categories.map((x) =>
              option(x.id, categoryName(x, lang), <CategoryBadge icon={x.icon} tint={x.tint} size={30} />, x.id === category?.id, () =>
                setCategoryId(x.id),
              ),
            )}
            <Button
              label={t('bills.pay.newCategory')}
              kind="ghost"
              size="sm"
              icon="add"
              onPress={() => {
                onClose();
                router.push({ pathname: '/category/edit', params: { kind: 'EXPENSE' } });
              }}
            />
          </View>
        ) : null}

        <View style={{ gap: 2 }}>
          <AppText variant="caption" tone="muted">
            {t('bills.pay.today', { date: formatDayMonthYear(now, lang) })}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {t('shares.pay.note', { note })}
          </AppText>
        </View>

        <Button label={t('bills.pay.save', { amount: money(value) })} icon="checkmark" onPress={() => void save()} loading={busy} />
        <Button label={t('common.cancel')} kind="soft" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}
