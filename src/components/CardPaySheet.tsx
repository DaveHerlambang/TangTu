import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CategoryBadge } from '@/components/CategoryBadge';
import { FormField } from '@/components/FormField';
import { Icon } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { Touchable } from '@/components/Touchable';
import { archiveCategory, restoreCategory } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { createTransaction, deleteTransaction } from '@/db/transactionsRepository';
import { createMove, deleteMove } from '@/db/walletsRepository';
import { useWallets } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { formatDayMonthYear } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import type { Category, Id, Wallet } from '@/types/models';
import { categoryName } from '@/utils/categoryNames';
import { splitCardPayment } from '@/utils/creditCard';
import { hapticSuccess, hapticTick } from '@/utils/haptics';
import { currencySymbol, formatMoney, formatQuickAmount } from '@/utils/money';

const invalidate = () => useAppStore.getState().invalidateData();
const digitsOf = (v: string) =>
  /\d/.test(v)
    ? v
        .replace(/\D/g, '')
        .replace(/^0+(?=\d)/, '')
        .slice(0, 15)
    : '';
/** A category the owner used for paying the card before 0.15.0 (owner 2026-12-15: "the old Kartu kredit category"). */
const looksLikeCard = (name: string) => /kartu|credit card|card/i.test(name);

interface CardPaySheetProps {
  card: Wallet;
  /** What is left to pay of the latest statement (the amount it starts with). */
  amount: number;
  /** The card's old debt not paid yet. */
  oldDebt: number;
  /** The expense categories, for the part that pays the old debt. */
  categories: readonly Category[];
  db: Db;
  onClose: () => void;
  onFail: (e: unknown) => void;
}

/**
 * Paying the card (0.15.0, §4 "Kartu kredit"): the amount (what is left to pay of the latest statement, changeable),
 * the wallet it comes from (never a card), today. It is a move into the card, never spending; only the part that pays
 * the card's old debt is an expense from that wallet, in the category the owner used for it. Undo takes both back.
 * When that part pays the last of the old debt, TangTu offers to archive the category (archived, never deleted).
 */
export function CardPaySheet({ card, amount: start, oldDebt, categories, db, onClose, onFail }: CardPaySheetProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const wallets = useWallets();
  const now = useMemo(() => new Date(), []);
  const [amount, setAmount] = useState(start > 0 ? String(start) : '');
  const sources = wallets.wallets.filter((w) => w.kind !== 'card');
  const [fromId, setFromId] = useState<Id | null>(wallets.main?.id ?? sources[0]?.id ?? null);
  const [categoryId, setCategoryId] = useState<Id | null>(
    () => categories.find((x) => looksLikeCard(categoryName(x, lang)))?.id ?? (categories.length === 1 ? categories[0].id : null),
  );
  const [open, setOpen] = useState<'wallet' | 'category' | null>(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  const from = sources.find((w) => w.id === fromId) ?? null;
  const category = categories.find((x) => x.id === categoryId) ?? null;
  const value = Number(amount || 0);
  const split = splitCardPayment(value, oldDebt);
  const money = (n: number) => formatMoney(n, 'IDR');
  const cardName = wallets.name(card);
  const note = t('pay.note', { card: cardName });

  const save = async () => {
    if (busy) return;
    setTried(true);
    if (value <= 0 || !from) return;
    if (split.oldDebt > 0 && !category) {
      setOpen('category');
      return;
    }
    setBusy(true);
    const occurredAt = new Date().toISOString();
    const made: { tx: Id | null; move: Id | null } = { tx: null, move: null };
    try {
      if (split.oldDebt > 0 && category) {
        made.tx = await createTransaction(db, {
          kind: 'EXPENSE',
          amount: split.oldDebt,
          currency: 'IDR',
          categoryId: category.id,
          walletId: from.id,
          oldDebtCardId: card.id,
          note,
          occurredAt,
        });
      }
      if (split.move > 0) {
        made.move = await createMove(db, { fromWalletId: from.id, toWalletId: card.id, amount: split.move, note, occurredAt });
      }
      invalidate();
      hapticSuccess();
      onClose();
      showToast({
        message: t('toast.card.paid', { amount: money(value), card: cardName }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          if (made.move) await deleteMove(db, made.move).catch(unlessGone('move.notFound'));
          if (made.tx) await deleteTransaction(db, made.tx).catch(unlessGone('transaction.notFound'));
          invalidate();
        },
      });
      if (made.tx && category && split.oldDebt >= oldDebt) offerArchive(category);
    } catch (e) {
      // Half done (the expense saved, the move refused): take the half back, so nothing is paid twice.
      if (made.tx && !made.move && split.move > 0) await deleteTransaction(db, made.tx).catch(() => undefined);
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  // The old debt is paid: the category that paid it has done its job (owner 2026-12-15; archive, never delete).
  const offerArchive = (old: Category) => {
    const name = categoryName(old, lang);
    showAlert(t('pay.oldDebtDone.title'), t('pay.oldDebtDone.body', { name }), [
      { text: t('pay.oldDebtDone.keep'), style: 'cancel' },
      {
        text: t('common.archive'),
        onPress: () =>
          void archiveCategory(db, old.id)
            .then(() => {
              invalidate();
              showToast({
                message: t('toast.category.archived', { name }),
                actionLabel: t('common.undo'),
                onAction: async () => {
                  await restoreCategory(db, old.id);
                  invalidate();
                },
              });
            })
            .catch(onFail),
      },
    ]);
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
          <CategoryBadge icon={card.icon} tint={card.tint} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="title" accessibilityRole="header" numberOfLines={2}>
              {t('pay.title')}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {cardName}
            </AppText>
          </View>
        </View>

        <FormField label={t('bills.pay.amount')} message={tried && value <= 0 ? t('error.move.amount') : null}>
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
          t('pay.from'),
          from ? wallets.name(from) : t('wallet.main'),
          from ? <CategoryBadge icon={from.icon} tint={from.tint} size={32} /> : null,
          'wallet',
        )}
        {open === 'wallet' ? (
          <View style={{ gap: 2 }} accessibilityRole="radiogroup">
            {sources.map((w) =>
              option(w.id, wallets.name(w), <CategoryBadge icon={w.icon} tint={w.tint} size={30} />, w.id === from?.id, () => setFromId(w.id)),
            )}
          </View>
        ) : null}

        {split.oldDebt > 0 ? (
          <>
            <AppText variant="body">{t('pay.oldDebt', { amount: money(split.oldDebt) })}</AppText>
            {picker(
              t('pay.oldDebt.category'),
              category ? categoryName(category, lang) : t('bills.pay.pickCategory'),
              category ? <CategoryBadge icon={category.icon} tint={category.tint} size={32} /> : null,
              'category',
            )}
            {tried && !category ? (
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
              </View>
            ) : null}
          </>
        ) : null}

        <View style={{ gap: 2 }}>
          <AppText variant="caption" tone="muted">
            {t('pay.hint')}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t('bills.pay.today', { date: formatDayMonthYear(now, lang) })}
          </AppText>
        </View>

        <Button label={t('pay.save')} icon="checkmark" onPress={() => void save()} loading={busy} />
        <Button label={t('common.cancel')} kind="soft" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}
