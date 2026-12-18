import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddFab, FAB_CLEARANCE } from '@/components/AddFab';
import { AppText } from '@/components/AppText';
import { BillCalendar } from '@/components/BillCalendar';
import { BillPaySheet } from '@/components/BillPaySheet';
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
import { listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { DomainError } from '@/db/errors';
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
import type { Bill } from '@/types/models';
import { billTotals, dayDate, duesBetween, nextDueDay, periodDays, type Due } from '@/utils/bills';
import { errorAlert } from '@/utils/errorMessage';
import { localDayKey } from '@/utils/format';
import { formatMoney } from '@/utils/money';

/**
 * Tagihan (0.14.0, §4; owner's option A): the bills of the period Home and Charts show, as a calendar. On top what's
 * still to pay of the period's total; tapping a day lists its bills with Pay and Edit (or the payment's transaction).
 * Under it every bill with its next due day, ended ones last. A shared subscription shown as a bill opens the share.
 * Amounts aren't hidden by the eye here, like Patungan and Charts (§8.6).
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
      const [bills, payments, categories] = await Promise.all([listBills(db), listBillPayments(db, from, to), listCategories(db, 'EXPENSE')]);
      return { bills, payments, categories };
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
  const [picked, setPicked] = useState<string | null>(null);
  const [paying, setPaying] = useState<Due | null>(null);

  const selected = picked !== null && picked >= from && picked <= to ? picked : today >= from && today <= to ? today : (dues[0]?.day ?? from);
  const dayDues = dues.filter((d) => d.day === selected);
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

  const dueCard = (d: Due) => {
    const paid = d.payment !== null;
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
            {money(d.payment?.amount ?? d.bill.amount)}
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
          ) : (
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
              <BillCalendar from={from} to={to} dues={dues} today={today} selected={selected} onSelect={setPicked} />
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
    </View>
  );
}
