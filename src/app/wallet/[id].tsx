import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CardMatchSheet } from '@/components/CardMatchSheet';
import { CardPaySheet } from '@/components/CardPaySheet';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { LoadingCards } from '@/components/LoadingCards';
import { ProgressBar } from '@/components/ProgressBar';
import { ShareBadge } from '@/components/ShareBadge';
import { Touchable } from '@/components/Touchable';
import { loadCardData } from '@/db/cardsRepository';
import { listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { getWallet } from '@/db/walletsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useWallets } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { formatDayMonth, formatMonthYear, formatWeekdayDayMonth } from '@/i18n/dates';
import { showAlert } from '@/store/useDialogStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import { dayDate, splitDay } from '@/utils/bills';
import { cardView } from '@/utils/creditCard';
import { errorAlert } from '@/utils/errorMessage';
import { localDayKey } from '@/utils/format';
import { formatMoney } from '@/utils/money';
import { walletName } from '@/utils/walletNames';

const DAY_MS = 86_400_000;

/**
 * A credit card's own screen (0.15.0, owner's option B, 2026-12-22): what it owes with a bar of its limit; the
 * statement to pay (its total, the due day, matched with the bank or "Match the statement", and "Pay from Main
 * wallet"); the cycle running now (spent so far, card bills still to come, the estimate); each installment with how
 * far it is. Amounts aren't hidden by the eye here, as on Tagihan. Opened from Manage wallets and Home.
 */
export default function CardScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, tp, lang } = translator;
  const { id } = useLocalSearchParams<{ id: string }>();
  const wallets = useWallets();
  const [sheet, setSheet] = useState<'pay' | 'match' | null>(null);

  const load = useCallback(
    async (db: Db) => {
      const card = await getWallet(db, id);
      if (!card || card.kind !== 'card') return { card: null, data: null, categories: [] };
      const [data, categories] = await Promise.all([loadCardData(db, card), listCategories(db, 'EXPENSE')]);
      return { card, data, categories };
    },
    [id],
  );
  const { data: read, error, reload, db } = useDbQuery(load);
  const today = localDayKey(new Date());
  const money = (n: number) => formatMoney(n, 'IDR');
  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  const card = read?.card ?? null;
  const data = read?.data ?? null;
  const title = card ? walletName(card, translator) : '';
  const header = (
    <Stack.Screen
      options={{
        title,
        headerRight: card
          ? () => (
              <Touchable
                onPress={() => router.push({ pathname: '/wallet/edit', params: { id: card.id } })}
                accessibilityRole="button"
                accessibilityLabel={t('screen.editWallet')}
                hitSlop={8}
                style={({ pressed }) => ({ padding: 4, ...pressScale(pressed, 'link') })}
              >
                <Icon name="create-outline" size={20} color={c.text} />
              </Touchable>
            )
          : undefined,
      }}
    />
  );

  if (error && !read) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        {header}
        <LoadError onRetry={() => void reload()} />
      </View>
    );
  }
  if (read && !card) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        {header}
        <Card>
          <AppText tone="muted">{t('error.wallet.notFound')}</AppText>
        </Card>
      </View>
    );
  }
  if (!card || !data) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        {header}
        <LoadingCards count={3} height={150} />
      </View>
    );
  }

  const v = cardView(data, today);
  const s = v.statement;
  const daysLeft = Math.round((dayDate(s.due).getTime() - dayDate(today).getTime()) / DAY_MS);
  const dueWhen = daysLeft > 0 ? tp('card.dueIn', daysLeft) : daysLeft === 0 ? t('card.dueToday') : t('card.duePast');
  const payer = wallets.main;
  const monthOf = (key: string) => {
    const [y, m] = splitDay(key);
    return formatMonthYear(y, m, lang);
  };
  const owedLine = v.owed > 0 ? money(v.owed) : v.owed < 0 ? t('card.holds', { amount: money(-v.owed) }) : t('card.noDebt');

  return (
    <>
      {header}
      <ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + spacing.xl }}
      >
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="label" tone="muted">
            {t('card.owedNow')}
          </AppText>
          <AppText variant="display" numberOfLines={1} adjustsFontSizeToFit>
            {owedLine}
          </AppText>
          {v.limit !== null ? (
            <View style={{ gap: 4 }}>
              <ProgressBar value={Math.max(0, v.owed)} total={v.limit} color={c.primary} height={8} />
              <AppText variant="caption" tone="muted">
                {v.overLimit > 0 ? t('card.overLimit', { amount: money(v.overLimit) }) : t('card.limitOf', { limit: money(v.limit) })}
              </AppText>
            </View>
          ) : null}
          {v.oldDebtLeft > 0 ? (
            <AppText variant="caption" tone="muted">
              {t('card.oldDebtLeft', { amount: money(v.oldDebtLeft) })}
            </AppText>
          ) : null}
          <AppText variant="caption" tone="muted">
            {t('card.terms', { day: card.statement_day ?? 1, days: card.due_after_days ?? 1 })}
          </AppText>
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <AppText variant="heading" accessibilityRole="header">
            {t('card.statement.title', { date: formatDayMonth(dayDate(s.closes), lang) })}
          </AppText>
          <AppText variant="title">{money(Math.max(0, s.total))}</AppText>
          <AppText variant="caption" tone="muted">
            {`${t('card.statement.due', { date: formatWeekdayDayMonth(dayDate(s.due), lang) })}${s.leftToPay > 0 ? ` · ${dueWhen}` : ''}`}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon
              name={s.printed !== null ? 'checkmark-circle-outline' : 'ellipse-outline'}
              size={16}
              color={s.printed !== null ? c.success : c.textMuted}
            />
            <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
              {s.printed !== null ? t('card.matched') : t('card.notMatched')}
            </AppText>
          </View>
          {s.leftToPay > 0 && s.leftToPay < s.total ? <AppText variant="body">{t('card.toPay', { amount: money(s.leftToPay) })}</AppText> : null}
          {s.leftToPay > 0 ? (
            <Button
              label={t('card.payFrom', { name: payer ? wallets.name(payer) : t('wallet.main') })}
              icon="arrow-forward"
              onPress={() => setSheet('pay')}
            />
          ) : (
            <AppText variant="body">{s.total > 0 ? t('card.paid') : t('card.nothingToPay')}</AppText>
          )}
          {s.printed === null ? <Button label={t('card.match')} kind="soft" icon="git-compare-outline" onPress={() => setSheet('match')} /> : null}
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <AppText variant="heading" accessibilityRole="header">
            {t('card.cycle.title', { from: formatDayMonth(dayDate(v.cycle.opens), lang), to: formatDayMonth(dayDate(v.cycle.closes), lang) })}
          </AppText>
          {(
            [
              ['card.cycle.spent', v.cycle.spent],
              ['card.cycle.bills', v.cycle.billsToCome],
              ['card.cycle.estimate', v.cycle.estimate],
            ] as const
          ).map(([key, amount], i) => (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
              <AppText variant={i === 2 ? 'label' : 'body'} tone={i === 2 ? undefined : 'muted'} style={{ flex: 1 }}>
                {t(key)}
              </AppText>
              <AppText variant={i === 2 ? 'heading' : 'body'}>{money(amount)}</AppText>
            </View>
          ))}
          <AppText variant="caption" tone="muted">
            {t('card.cycle.due', { date: formatDayMonth(dayDate(v.cycle.closes), lang), due: formatDayMonth(dayDate(v.cycle.due), lang) })}
          </AppText>
        </Card>

        <Card style={{ gap: spacing.md }}>
          <AppText variant="heading" accessibilityRole="header">
            {t('card.installments')}
          </AppText>
          {v.installments.map((inst) => (
            <Touchable
              key={inst.bill.id}
              onPress={() => router.push({ pathname: '/bill/edit', params: { id: inst.bill.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${inst.bill.name}, ${t('card.installment.progress', { done: inst.done, months: inst.months })}`}
              style={({ pressed }) => ({ gap: 6, ...pressScale(pressed, 'card') })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <ShareBadge name={inst.bill.name} logo={inst.bill.logo} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="heading" numberOfLines={1}>
                    {inst.bill.name}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {t('card.installment.perMonth', { amount: money(inst.perMonth) })}
                  </AppText>
                </View>
                <AppText variant="label">{t('card.installment.progress', { done: inst.done, months: inst.months })}</AppText>
              </View>
              <ProgressBar value={inst.done} total={inst.months} color={c.primary} height={6} />
              <AppText variant="caption" tone="muted">
                {t('card.installment.left', { amount: money(inst.left), month: monthOf(inst.ends) })}
              </AppText>
            </Touchable>
          ))}
          <Button
            label={t('card.installment.add')}
            kind="soft"
            size="sm"
            icon="add"
            onPress={() => router.push({ pathname: '/bill/edit', params: { wallet: card.id, installment: '1' } })}
          />
        </Card>

        <Button
          label={t('card.transactions')}
          kind="ghost"
          icon="list-outline"
          onPress={() => {
            wallets.select(card.id);
            router.dismissTo('/');
          }}
        />
      </ScrollView>

      {sheet === 'pay' ? (
        <CardPaySheet
          card={card}
          amount={s.leftToPay}
          oldDebt={v.oldDebtLeft}
          categories={read?.categories ?? []}
          db={db}
          onClose={() => setSheet(null)}
          onFail={fail}
        />
      ) : null}
      {sheet === 'match' ? (
        <CardMatchSheet data={data} closes={s.closes} categories={read?.categories ?? []} db={db} onClose={() => setSheet(null)} onFail={fail} />
      ) : null}
    </>
  );
}
