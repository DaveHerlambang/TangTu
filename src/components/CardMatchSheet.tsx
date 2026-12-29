import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { FormField } from '@/components/FormField';
import { TextField } from '@/components/TextField';
import { matchCardStatement, unmatchCardStatement } from '@/db/cardsRepository';
import { createCategory } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { deleteTransaction } from '@/db/transactionsRepository';
import { useT } from '@/i18n';
import { formatDayMonth } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showToast } from '@/store/useToastStore';
import { spacing } from '@/theme/themes';
import type { Category, Id } from '@/types/models';
import { dayDate } from '@/utils/bills';
import { categoryName } from '@/utils/categoryNames';
import { cardEvents, cardTerms, matchStatement, type CardData } from '@/utils/creditCard';
import { hapticSuccess } from '@/utils/haptics';
import { currencySymbol, formatMoney, formatQuickAmount } from '@/utils/money';

const invalidate = () => useAppStore.getState().invalidateData();
const digitsOf = (v: string) =>
  /\d/.test(v)
    ? v
        .replace(/\D/g, '')
        .replace(/^0+(?=\d)/, '')
        .slice(0, 15)
    : '';
/** The category a money difference goes to (owner 2026-12-18): one, "Selisih kartu" / "Card difference", either language. */
const DIFFERENCE_NAMES = ['selisih kartu', 'card difference'];

interface CardMatchSheetProps {
  data: CardData;
  /** The statement day being matched, "YYYY-MM-DD". */
  closes: string;
  /** The expense categories (to find "Card difference"). */
  categories: readonly Category[];
  db: Db;
  onClose: () => void;
  onFail: (e: unknown) => void;
}

/**
 * Match the statement (0.15.0, owner 2026-12-18, B1): the owner types the total the bank printed. A difference made of
 * charges recorded in the last 3 days before the statement day is timing (the bank has them on the next statement):
 * said, nothing recorded. The rest is money (a fee, interest, the exchange rate): one expense on the card in "Card
 * difference" (money back when the bank says less), saved with the printed total in one go, with Undo.
 */
export function CardMatchSheet({ data, closes, categories, db, onClose, onFail }: CardMatchSheetProps) {
  const translator = useT();
  const { t, lang } = translator;
  const [printed, setPrinted] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  const value = printed === '' ? null : Number(printed);
  const events = cardEvents(data);
  const match = value === null ? null : matchStatement(cardTerms(data.card), events, closes, value);
  const ours = value === null ? null : value - (match?.difference ?? 0);
  const money = (n: number) => formatMoney(n, 'IDR');
  const date = formatDayMonth(dayDate(closes), lang);
  const existingDifference = categories.find((x) => DIFFERENCE_NAMES.includes(categoryName(x, lang).toLowerCase()));
  const differenceName = existingDifference ? categoryName(existingDifference, lang) : t('match.category');
  const timingTotal = match ? match.timing.reduce((s, e) => s + e.amount, 0) : 0;
  const timingNames = match ? match.timing.map((e) => e.label || formatDayMonth(dayDate(e.day), lang)).join(', ') : '';

  const save = async () => {
    setTried(true);
    if (busy || value === null || !match) return;
    setBusy(true);
    try {
      let categoryId: Id | null = existingDifference?.id ?? null;
      if (match.money !== 0 && !categoryId) {
        categoryId = await createCategory(db, { kind: 'EXPENSE', name: t('match.category'), templateKey: null, icon: 'card', tint: 'slate' });
      }
      const { transactionId, replaced } = await matchCardStatement(db, {
        walletId: data.card.id,
        closes,
        printed: value,
        money:
          match.money !== 0 && categoryId
            ? {
                amount: Math.abs(match.money),
                refund: match.money < 0,
                categoryId,
                occurredAt: new Date(dayDate(closes).getTime() + 12 * 3_600_000).toISOString(),
                note: t('match.note', { date }),
              }
            : null,
      });
      invalidate();
      hapticSuccess();
      onClose();
      showToast({
        message: t('toast.card.matched'),
        actionLabel: t('common.undo'),
        onAction: async () => {
          if (transactionId) await deleteTransaction(db, transactionId).catch(unlessGone('transaction.notFound'));
          await unmatchCardStatement(db, data.card.id, closes, replaced);
          invalidate();
        },
      });
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: 620 }} contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <AppText variant="title" accessibilityRole="header">
          {t('match.title', { date })}
        </AppText>
        <FormField label={t('match.printed')} message={tried && value === null ? t('error.move.amount') : t('match.printed.hint')}>
          <TextField
            value={printed === '' ? '' : formatQuickAmount(Number(printed), 'IDR')}
            onChangeText={(v) => setPrinted(digitsOf(v))}
            accessibilityLabel={t('match.printed')}
            keyboardType="number-pad"
            inputMode="numeric"
            leading={
              <AppText variant="label" tone="muted">
                {currencySymbol('IDR')}
              </AppText>
            }
          />
        </FormField>

        {match && ours !== null ? (
          <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
            <AppText variant="caption" tone="muted">
              {t('match.ours', { amount: money(ours) })}
            </AppText>
            {match.money === 0 && match.timing.length === 0 ? <AppText variant="body">{t('match.same')}</AppText> : null}
            {match.timing.length > 0 ? (
              <AppText variant="body">{t('match.timing', { amount: money(timingTotal), names: timingNames, date })}</AppText>
            ) : null}
            {match.money > 0 ? <AppText variant="body">{t('match.more', { amount: money(match.money), category: differenceName })}</AppText> : null}
            {match.money < 0 ? <AppText variant="body">{t('match.less', { amount: money(-match.money), category: differenceName })}</AppText> : null}
          </View>
        ) : null}

        <Button label={t('match.save')} icon="checkmark" onPress={() => void save()} loading={busy} />
        <Button label={t('common.cancel')} kind="soft" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}
