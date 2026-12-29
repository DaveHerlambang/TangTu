import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddFab, FAB_CLEARANCE } from '@/components/AddFab';
import { AppText } from '@/components/AppText';
import { BillCalendar } from '@/components/BillCalendar';
import { BillPaySheet } from '@/components/BillPaySheet';
import { CardPaySheet } from '@/components/CardPaySheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { LoadingCards } from '@/components/LoadingCards';
import { PeriodHeader } from '@/components/PeriodHeader';
import { ProgressBar } from '@/components/ProgressBar';
import { ShareBadge } from '@/components/ShareBadge';
import { Touchable } from '@/components/Touchable';
import { listBillPayments, listBills } from '@/db/billsRepository';
import { loadCardsData } from '@/db/cardsRepository';
import { listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { isCard, listWallets } from '@/db/walletsRepository';
import { usePeriodSettings, useSelectedPeriod } from '@/hooks/usePeriodSettings';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { useT } from '@/i18n';
import { formatDayMonth, formatDayMonthYear, formatWeekdayDayMonth } from '@/i18n/dates';
import { showAlert } from '@/store/useDialogStore';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import type { Bill, Wallet } from '@/types/models';
import { billTotals, dayDate, dueAmount, duesBetween, nextDueDay, periodDays, type Due } from '@/utils/bills';
import { cardDuesBetween, oldDebtLeft, type StatementView } from '@/utils/creditCard';
import { walletName } from '@/utils/walletNames';
import { errorAlert } from '@/utils/errorMessage';
import { localDayKey } from '@/utils/format';
import { formatMoney } from '@/utils/money';

/**
 * Tagihan (0.14.0, §4; owner's option A): the bills of the period Home and Charts show, as a calendar. On top what's
 * still to pay of the period's total; tapping a day lists its bills with Pay and Edit (or the payment's transaction).
 * Under it every bill with its next due day, ended ones last. A shared subscription shown as a bill opens the share.
 * Amounts aren't hidden by the eye here, like Patungan and Charts (§8.6). Since 0.15.0 a credit card's due day shows
 * "Pay the card" with what is left to pay (not in the period's bill total: the card's bills are in it already), and a
 * bill on a card is recorded by itself, so it has no Pay.
 */
export default function BillsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const { startDay, word } = usePeriodSettings();
  const { key } = useSelectedPeriod();
  const { from, to } = useMemo(() => periodDays(key, startDay), [key, startDay]);
  const load = useCallback(
    async (db: Db) => {
      const [bills, payments, categories, wallets] = await Promise.all([
        listBills(db),
        listBillPayments(db, from, to),
        listCategories(db, 'EXPENSE'),
        listWallets(db),
      ]);
      const cards = await loadCardsData(db, wallets.filter(isCard), bills);
      return { bills, payments, categories, cards };
    },
    [from, to],
  );
  const { data, error, reload, db } = useDbQuery(load);
  const refresh = useRefreshControl(reload);
  const fab = useHideOnScroll();
  // "Today" moves on with every read (focus, a write).
  const today = useMemo(() => (data ? localDayKey(new Date()) : localDayKey(new Date())), [data]);
  const dues = useMemo(() => (data ? duesBetween(data.bills, data.payments, from, to, today) : []), [data, from, to, today]);
  const totals = useMemo(() => billTotals(dues), [dues]);
  // "Pay the card" (0.15.0): each card's statements due in the period, shown on the calendar as a due of their own.
  const cardDues = useMemo(() => {
    const out = new Map<string, { card: Wallet; view: StatementView; oldDebt: number }>();
    for (const cd of data?.cards ?? []) {
      for (const view of cardDuesBetween(cd, from, to, today)) {
        out.set(`card:${cd.card.id}:${view.closes}`, { card: cd.card, view, oldDebt: oldDebtLeft(cd.card, cd.oldDebtPayments) });
      }
    }
    return out;
  }, [data, from, to, today]);
  const shownDues = useMemo(() => {
    const extra: Due[] = [...cardDues.entries()].map(([id, { card, view }]) => {
      const paid = view.leftToPay === 0;
      const bill = {
        id,
        share_id: null,
        name: walletName(card, translator),
        logo: null,
        amount: paid ? view.total : view.leftToPay,
        frequency: 'monthly',
        first_due: view.due,
        month_day: null,
        wallet_id: null,
        category_id: null,
        ended_at: null,
        created_at: card.created_at,
      } satisfies Bill;
      return {
        bill,
        day: view.due,
        payment: paid ? { id: '', bill_id: id, bill_due: view.due, amount: view.total, occurred_at: dayDate(view.due).toISOString() } : null,
        state: paid ? 'paid' : view.due < today ? 'late' : view.due === today ? 'today' : 'later',
      };
    });
    return [...dues, ...extra].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }, [dues, cardDues, today, translator]);
  const [picked, setPicked] = useState<string | null>(null);
  const [paying, setPaying] = useState<Due | null>(null);
  const [payingCard, setPayingCard] = useState<{ card: Wallet; view: StatementView; oldDebt: number } | null>(null);
  const cardIds = useMemo(() => new Set((data?.cards ?? []).map((cd) => cd.card.id)), [data]);

  const selected = picked !== null && picked >= from && picked <= to ? picked : today >= from && today <= to ? today : (shownDues[0]?.day ?? from);
  const dayDues = shownDues.filter((d) => d.day === selected);
  const active = (data?.bills ?? []).filter((b) => b.ended_at === null);
  const ended = (data?.bills ?? []).filter((b) => b.ended_at !== null);
  const money = (n: number) => formatMoney(n, 'IDR');
  const notReady = error instanceof DomainError && error.code === 'bill.notReady';

  const create = (day?: string) => router.push({ pathname: '/bill/edit', params: day ? { day } : {} });
  const edit = (bill: Bill) =>
    bill.share_id
      ? router.push({ pathname: '/share/[id]', params: { id: bill.share_id } })
      : router.push({ pathname: '/bill/edit', params: { id: bill.id } });
  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  const stateText = (d: Due) => {
    const date = formatDayMonth(dayDate(d.day), lang);
    switch (d.state) {
      case 'paid':
        return t('bills.state.paid', { date: formatDayMonth(new Date(d.payment?.occurred_at ?? d.day), lang) });
      case 'late':
        return t('bills.state.late', { date });
      case 'today':
        return t('bills.state.today');
      case 'tomorrow':
        return t('bills.state.tomorrow');
      default:
        return t('bills.state.later', { date });
    }
  };

  const cardDueCard = (d: Due, { card, view, oldDebt }: { card: Wallet; view: StatementView; oldDebt: number }) => {
    const paid = view.leftToPay === 0;
    return (
      <Card key={d.bill.id} style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c.track,
              opacity: paid ? 0.5 : 1,
            }}
          >
            <Icon name="card-outline" size={20} color={c.text} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="heading" numberOfLines={1}>
              {t('bills.payCard')}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {`${paid ? t('card.paid') : stateText(d)} · ${t('bills.onCard', { card: walletName(card, translator) })}`}
            </AppText>
          </View>
          <AppText variant="label" tone={paid ? 'muted' : 'default'}>
            {money(paid ? view.total : view.leftToPay)}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {paid ? null : (
            <Button label={t('bills.pay')} size="sm" icon="checkmark" style={{ flex: 1 }} onPress={() => setPayingCard({ card, view, oldDebt })} />
          )}
          <Button
            label={t('card.open')}
            kind="soft"
            size="sm"
            icon="card-outline"
            style={{ flex: 1 }}
            onPress={() => router.push({ pathname: '/wallet/[id]', params: { id: card.id } })}
          />
        </View>
      </Card>
    );
  };

  const dueCard = (d: Due) => {
    const forCard = cardDues.get(d.bill.id);
    if (forCard) return cardDueCard(d, forCard);
    const paid = d.payment !== null;
    // A bill on a credit card is recorded by itself (0.15.0): no Pay.
    const onCard = d.bill.wallet_id !== null && cardIds.has(d.bill.wallet_id);
    return (
      <Card key={`${d.bill.id}|${d.day}`} style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <ShareBadge name={d.bill.name} logo={d.bill.logo} dimmed={paid} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="heading" numberOfLines={1}>
              {d.bill.name}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {d.bill.share_id ? `${stateText(d)} · ${t('bills.fromShare')}` : stateText(d)}
            </AppText>
          </View>
          <AppText variant="label" tone={paid ? 'muted' : 'default'}>
            {money(d.payment?.amount ?? dueAmount(d.bill, d.day))}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {paid && d.payment ? (
            <Button
              label={t('bills.seeTransaction')}
              kind="soft"
              size="sm"
              icon="receipt-outline"
              style={{ flex: 1 }}
              onPress={() => d.payment && router.push({ pathname: '/transaction/[id]', params: { id: d.payment.id } })}
            />
          ) : onCard ? null : (
            <Button
              label={t('bills.pay')}
              size="sm"
              icon="checkmark"
              accessibilityLabel={t('bills.pay.label', { name: d.bill.name })}
              style={{ flex: 1 }}
              onPress={() => setPaying(d)}
            />
          )}
          <Button
            label={t('common.edit')}
            kind="soft"
            size="sm"
            icon="create-outline"
            accessibilityLabel={t('bills.edit.label', { name: d.bill.name })}
            style={{ flex: 1 }}
            onPress={() => edit(d.bill)}
          />
        </View>
      </Card>
    );
  };

  const billRow = (b: Bill, i: number) => {
    const next = nextDueDay(b, today);
    const frequency = b.share_id ? t('bills.fromShare') : t(`bills.freq.${b.frequency}`);
    const meta =
      b.ended_at !== null
        ? t('bills.endedOn', { date: formatDayMonthYear(new Date(b.ended_at), lang) })
        : next
          ? t('bills.next', { frequency, date: formatDayMonthYear(dayDate(next), lang) })
          : frequency;
    return (
      <View key={b.id}>
        {i > 0 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
        <Touchable
          onPress={() => edit(b)}
          accessibilityRole="button"
          accessibilityLabel={`${b.name}, ${money(b.amount)}. ${meta}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            minHeight: 56,
            paddingVertical: spacing.sm,
            ...pressScale(pressed, 'card'),
          })}
        >
          <ShareBadge name={b.name} logo={b.logo} size={34} dimmed={b.ended_at !== null} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="body" numberOfLines={1}>
              {b.name}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {meta}
            </AppText>
          </View>
          <AppText variant="label" tone="muted">
            {money(b.amount)}
          </AppText>
          <Icon name="chevron-forward" size={14} color={c.textMuted} />
        </Touchable>
      </View>
    );
  };

  const hasBills = (data?.bills.length ?? 0) > 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        refreshControl={refresh}
        onScroll={fab.onScroll}
        scrollEventThrottle={fab.scrollEventThrottle}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.md, paddingBottom: FAB_CLEARANCE, gap: spacing.md }}
      >
        <PeriodHeader caption={t('bills.caption', { period: word })} />

        {notReady ? (
          <Card>
            <AppText tone="muted">{t('error.bill.notReady')}</AppText>
          </Card>
        ) : error ? (
          <LoadError onRetry={() => void reload()} />
        ) : data === undefined ? (
          <LoadingCards count={2} height={160} />
        ) : null}

        {data && !hasBills ? (
          <Card style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.track }}>
                <Icon name="calendar-outline" size={20} color={c.text} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading">{t('bills.empty.title')}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('bills.empty.body')}
                </AppText>
              </View>
            </View>
            <Button label={t('bills.empty.action')} icon="add" onPress={() => create()} />
          </Card>
        ) : null}

        {data && hasBills ? (
          <>
            <Card style={{ gap: spacing.sm }}>
              <AppText variant="label">
                {totals.total === 0
                  ? t('bills.summary.none', { period: word })
                  : totals.unpaid > 0
                    ? t('bills.summary', { unpaid: money(totals.unpaid), total: money(totals.total) })
                    : t('bills.summary.allPaid', { total: money(totals.total) })}
              </AppText>
              {totals.total > 0 ? <ProgressBar value={totals.paid} total={totals.total} color={c.primary} height={6} /> : null}
            </Card>

            <Card style={{ paddingHorizontal: spacing.xs + 2 }}>
              <BillCalendar from={from} to={to} dues={shownDues} today={today} selected={selected} onSelect={setPicked} />
            </Card>

            <AppText variant="label" tone="muted" accessibilityRole="header">
              {formatWeekdayDayMonth(dayDate(selected), lang)}
            </AppText>
            {dayDues.length > 0 ? (
              dayDues.map(dueCard)
            ) : (
              <Card style={{ gap: spacing.sm }}>
                <AppText tone="muted">{t('bills.day.none')}</AppText>
                <Button label={t('bills.day.add')} kind="soft" size="sm" icon="add" onPress={() => create(selected)} />
              </Card>
            )}

            <AppText variant="label" tone="muted" accessibilityRole="header" style={{ marginTop: spacing.sm }}>
              {t('bills.all')}
            </AppText>
            {active.length > 0 ? <Card style={{ paddingVertical: spacing.xs }}>{active.map(billRow)}</Card> : null}
            {ended.length > 0 ? (
              <>
                <AppText variant="label" tone="muted" style={{ marginTop: spacing.sm }}>
                  {t('bills.ended')}
                </AppText>
                <Card style={{ paddingVertical: spacing.xs }}>{ended.map(billRow)}</Card>
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {hasBills ? <AddFab label={t('bills.empty.action')} onPress={() => create(selected)} style={fab.style} /> : null}

      {paying && data ? (
        <BillPaySheet bill={paying.bill} due={paying.day} categories={data.categories} onClose={() => setPaying(null)} onFail={fail} db={db} />
      ) : null}
      {payingCard && data ? (
        <CardPaySheet
          card={payingCard.card}
          amount={payingCard.view.leftToPay}
          oldDebt={payingCard.oldDebt}
          categories={data.categories}
          db={db}
          onClose={() => setPayingCard(null)}
          onFail={fail}
        />
      ) : null}
    </View>
  );
}
