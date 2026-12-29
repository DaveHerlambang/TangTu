import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountsToggle } from '@/components/AmountsToggle';
import { DetailsPill } from '@/components/DetailsPill';
import { AmountText } from '@/components/AmountText';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { LegacyOffer } from '@/components/LegacyOffer';
import { AddFab } from '@/components/AddFab';
import { LoadError } from '@/components/LoadError';
import { LoadingCards } from '@/components/LoadingCards';
import { SearchNoResults } from '@/components/SearchNoResults';
import { NotificationBell } from '@/components/NotificationBell';
import { PeriodHeader } from '@/components/PeriodHeader';
import { SearchPanel } from '@/components/SearchPanel';
import { Touchable } from '@/components/Touchable';
import { WideHome } from '@/components/wide/WideHome';
import type { Db } from '@/db/db';
import { loadBillsBetween } from '@/db/billsRepository';
import { loadCardsData } from '@/db/cardsRepository';
import { listTransactions, SEARCH_LIMIT } from '@/db/transactionsRepository';
import { useAmounts, useHideAmountsOnLeave } from '@/hooks/useAmounts';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { useTransactionActions } from '@/hooks/useTransactionActions';
import { useTransactionSearch } from '@/hooks/useTransactionSearch';
import { useWallets } from '@/hooks/useWallets';
import { MoveRow } from '@/components/MoveRow';
import { closeOpenSwipe } from '@/components/SwipeActions';
import { WalletSwitcher } from '@/components/WalletSwitcher';
import { BRAND } from '@/constants/brand';
import { listMoves } from '@/db/walletsRepository';
import { useAppStore } from '@/store/useAppStore';
import { useWideLayout } from '@/hooks/useWideLayout';
import { usePeriodSettings, useSelectedPeriod } from '@/hooks/usePeriodSettings';
import { useT } from '@/i18n';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import { spacing, type Theme } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import { categoryName } from '@/utils/categoryNames';
import { billsStillDue, periodDays } from '@/utils/bills';
import { cardsStillDue } from '@/utils/creditCard';
import { formatDayLabel, formatPeriodName, localDayKey, periodRange } from '@/utils/format';
import { DEFAULT_CURRENCY, formatMoney } from '@/utils/money';
import {
  groupByDay,
  moveTotals,
  summarize,
  totalsByCurrency,
  withBills,
  withMoves,
  type PeriodSummary,
  withMovesByDay,
  type DayEntry,
} from '@/utils/summary';

/**
 * Home (§4): the period header, the summary card (amounts hidden until the eye is tapped), the search
 * field, the period's transactions grouped by day (newest first, day total on the right), and the +
 * button, which slides away while scrolling down. Touching the search field turns search on: the card
 * gives way to a one-line count, date and category chips appear, and the list shows the matches live.
 * Cancel or Back ends it. Swipe a row left for Again · Edit · Delete; long-press for the same in a sheet.
 */
export default function HomeScreen() {
  // Layout E, "Buku kas", on a wide web window (0.6.0, §13.9); the phone layout everywhere else.
  return useWideLayout() ? <WideHome /> : <PhoneHome />;
}

function PhoneHome() {
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, tp } = translator;
  const { startDay, kind: periodKind } = usePeriodSettings();
  const { key, isCurrent } = useSelectedPeriod();
  const currency = DEFAULT_CURRENCY;
  useHideAmountsOnLeave();

  // The wallet shown (0.7.0): reads wait until the wallets are known, so "All wallets" never flashes first.
  const wallets = useWallets();
  const { ready: walletsReady, walletId } = wallets;
  const mainId = wallets.main?.id;
  const cardList = useMemo(() => wallets.wallets.filter((w) => w.kind === 'card'), [wallets.wallets]);
  const countMoves = useAppStore((s) => s.countMoves);
  const load = useCallback(
    async (db: Db) => {
      if (!walletsReady) return null;
      const range = periodRange(key, startDay);
      const days = periodDays(key, startDay);
      const [rows, moves, bills] = await Promise.all([
        listTransactions(db, { ...range, walletId }),
        listMoves(db, { ...range, walletId }),
        loadBillsBetween(db, days.from, days.to),
      ]);
      // The cards' statements due in the period come off the paying wallet's own "left" (0.15.0): the main one.
      const cards = walletId !== undefined && walletId === mainId ? await loadCardsData(db, cardList, bills.bills) : [];
      return { rows, moves, bills, cards };
    },
    [key, startDay, walletsReady, walletId, mainId, cardList],
  );
  const { data: read, error, reload } = useDbQuery(load);
  const data = read?.rows;
  const rows = useMemo(() => read?.rows ?? [], [read]);
  const moves = useMemo(() => read?.moves ?? [], [read]);
  const moved = useMemo(() => moveTotals(moves, walletId ?? null), [moves, walletId]);
  const summary = useMemo(() => {
    const plain = summarize(rows, currency, { key, startDay });
    const base = countMoves && walletId ? withMoves(plain, moved) : plain;
    // Bills not paid yet in this period come off "left" (0.14.0, §3).
    const bills = read?.bills;
    if (!bills) return base;
    const today = localDayKey(new Date());
    const due = billsStillDue(bills.bills, bills.payments, { key, startDay }, today, {
      walletId: walletId ?? null,
      mainId: wallets.main?.id ?? null,
    });
    return withBills(base, due + cardsStillDue(read?.cards ?? [], periodDays(key, startDay), today));
  }, [rows, currency, key, startDay, countMoves, walletId, moved, read, wallets.main]);
  const balance = walletId ? (wallets.balances.get(walletId) ?? 0) : wallets.total;
  // A credit card shows what it owes (0.15.0) and opens its own screen.
  const shownCard = wallets.current?.kind === 'card' && !wallets.isAll ? wallets.current : null;
  const walletLabelOf = (id: string) => {
    const w = wallets.wallets.find((x) => x.id === id);
    return w ? wallets.name(w) : t('wallet.main');
  };

  const search = useTransactionSearch(key, startDay, { walletId });
  const results = search.results;
  const shownRows = useMemo(() => (search.active ? (results ?? []) : rows), [search.active, results, rows]);
  // Transactions by day, with the period's moves on their days (not while searching: search finds transactions).
  const sections = useMemo(
    () => withMovesByDay(groupByDay(shownRows, currency), search.active ? [] : moves).map((d) => ({ ...d, data: d.entries })),
    [shownRows, currency, search.active, moves],
  );
  const resultsSpent = useMemo(() => (results ? (totalsByCurrency(results).get(currency)?.spent ?? 0) : 0), [results, currency]);
  // Back ends the search before it leaves Home.
  const { active: searching, exit: exitSearch } = search;
  useFocusEffect(
    useCallback(() => {
      if (!searching) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        Keyboard.dismiss();
        exitSearch();
        return true;
      });
      return () => sub.remove();
    }, [searching, exitSearch]),
  );

  const fab = useHideOnScroll();
  const [refreshing, setRefreshing] = useState(false);
  const actions = useTransactionActions();
  const list = useRef<SectionList<DayEntry, (typeof sections)[number]>>(null);

  /** The Transactions stat: bring the first day of the list to the top. */
  const scrollToList = () => {
    if (sections.length > 0) list.current?.scrollToLocation({ sectionIndex: 0, itemIndex: 0, viewOffset: insets.top + spacing.md, animated: true });
  };

  const header = (
    <View style={{ gap: spacing.lg, marginBottom: spacing.xs }}>
      <PeriodHeader
        caption={BRAND.name}
        right={
          <>
            <NotificationBell />
            <IconButton icon="settings-outline" tone="outline" label={t('home.settings')} onPress={() => router.push('/settings')} />
          </>
        }
      />
      <LegacyOffer />
      {wallets.current && wallets.current.kind !== 'card' && wallets.current.balance_since === null && !search.active ? (
        <Card style={{ gap: spacing.md }}>
          <View style={{ gap: 2 }}>
            <AppText variant="heading">{t('wallet.setup.title')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('wallet.setup.body', { name: wallets.name(wallets.current) })}
            </AppText>
          </View>
          <Button
            label={t('wallet.setup.action')}
            kind="soft"
            icon="create-outline"
            onPress={() => wallets.current && router.push({ pathname: '/wallet/edit', params: { id: wallets.current.id } })}
          />
        </Card>
      ) : null}
      {error || search.error ? <LoadError onRetry={() => void Promise.all([reload(), search.reload()])} /> : null}
      {search.active ? (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
            {results === null
              ? ' '
              : [
                  tp('count.transactions', results.length),
                  resultsSpent > 0 ? t('search.spent', { amount: formatMoney(resultsSpent, currency) }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ') + (results.length >= SEARCH_LIMIT ? ` · ${t('search.capped', { count: SEARCH_LIMIT })}` : '')}
          </AppText>
        </Animated.View>
      ) : read === undefined && !error ? (
        // The first read: a calm card, not a summary of zeros (0.14.1, audit I9).
        <LoadingCards count={1} height={220} />
      ) : (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <SummaryCard
            summary={summary}
            balance={balance}
            card={
              shownCard
                ? { owed: wallets.owed(shownCard), onOpen: () => router.push({ pathname: '/wallet/[id]', params: { id: shownCard.id } }) }
                : null
            }
            moveLine={
              walletId
                ? !countMoves && (moved.in || moved.out)
                  ? { in: moved.in, out: moved.out }
                  : null
                : moved.between
                  ? { between: moved.between }
                  : null
            }
            canMove={wallets.wallets.length > 1}
            switcher={<WalletSwitcher wallets={wallets} stretch />}
            caption={isCurrent ? t(periodKind === 'month' ? 'home.this.month' : 'home.this.period') : formatPeriodName(key, translator.lang)}
            onCountPress={scrollToList}
          />
        </Animated.View>
      )}
      <Animated.View layout={LinearTransition.duration(200)}>
        <SearchPanel search={search} />
      </Animated.View>
      {search.active && results && results.length === 0 ? (
        <Card>
          <SearchNoResults search={search} />
        </Card>
      ) : null}
      {!search.active && data && rows.length === 0 ? (
        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={styles.emptyIcon}>
              <Icon name="wallet-outline" size={20} color={c.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading">{t(periodKind === 'month' ? 'home.empty.title.month' : 'home.empty.title.period')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('home.empty.body')}
              </AppText>
            </View>
          </View>
          <Button label={t('home.empty.action')} kind="soft" icon="add" onPress={() => router.push('/transaction/new')} />
        </Card>
      ) : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <SectionList
        ref={list}
        sections={sections}
        keyExtractor={(e) => (e.kind === 'tx' ? e.tx.id : `move:${e.move.id}`)}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.md, paddingBottom: 110 }}
        onScroll={(e) => {
          // An open row closes as soon as the list moves (0.9.0).
          closeOpenSwipe();
          fab.onScroll(e);
        }}
        scrollEventThrottle={fab.scrollEventThrottle}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            colors={[c.primaryText]}
            tintColor={c.primaryText}
            progressBackgroundColor={c.surface}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([reload(), search.reload()]);
              setRefreshing(false);
            }}
          />
        }
        renderSectionHeader={({ section }) => {
          const day = formatDayLabel(section.date, translator);
          const total =
            section.spent > 0 ? formatMoney(section.spent, currency) : section.income > 0 ? `+${formatMoney(section.income, currency)}` : null;
          return (
            <View
              style={styles.sectionHeader}
              accessible
              accessibilityRole="header"
              accessibilityLabel={
                section.spent > 0
                  ? t('home.dayTotal', { day, amount: formatMoney(section.spent, currency) })
                  : section.income > 0
                    ? t('home.dayIncome', { day, amount: formatMoney(section.income, currency) })
                    : day
              }
            >
              <AppText variant="label" tone="muted" style={{ flex: 1 }}>
                {day}
              </AppText>
              {total ? (
                <AppText variant="label" tone={section.spent > 0 ? 'muted' : 'success'}>
                  {total}
                </AppText>
              ) : null}
            </View>
          );
        }}
        renderItem={({ item }) =>
          item.kind === 'tx' ? (
            actions.renderItem(item.tx, wallets.isAll ? walletLabelOf(item.tx.wallet_id) : undefined)
          ) : (
            <View style={{ marginBottom: spacing.sm }}>
              <MoveRow
                move={item.move}
                walletId={walletId ?? null}
                nameOf={walletLabelOf}
                onPress={() => router.push({ pathname: '/move/[id]', params: { id: item.move.id } })}
              />
            </View>
          )
        }
      />

      <AddFab label={t('home.add')} onPress={() => router.push('/transaction/new')} style={fab.style} />

      {actions.sheet}
    </View>
  );
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------

/**
 * The dashboard card (§4, since 0.3.0): the period → **Spent | Income** side by side at the same size
 * (TangTu tracks both) → a small "left" line → other currencies (not in totals) → Top category · Daily
 * average · Transactions. "Left" shows only once there is income in the period: without it, it would just
 * be minus the spending (§5, owner). Over the income it reads calmly, never red. Every amount follows
 * the eye; screen readers hear "hidden" while it's closed. The stats are buttons: the top category opens
 * its screen, the average opens Charts, the count scrolls to the list.
 */
function SummaryCard({
  summary: s,
  balance,
  card,
  moveLine,
  canMove,
  switcher,
  caption,
  onCountPress,
}: {
  summary: PeriodSummary;
  /** The shown wallet's balance (or every wallet's), 0.7.0. */
  balance: number;
  /** A credit card is shown (0.15.0): what it owes instead of a balance, and its screen. */
  card: { owed: number; onOpen: () => void } | null;
  /** Moves this period: in/out of one wallet, or between wallets in "All wallets"; null = none to show. */
  moveLine: { in: number; out: number } | { between: number } | null;
  canMove: boolean;
  /** The wallet pill (0.7.1): first in the card, next to the balance it owns. */
  switcher: ReactNode;
  /** "This month" / "This period" / the period's name: now the label over Spent and Income. */
  caption: string;
  onCountPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { t, tp, lang } = useT();
  const { spoken } = useAmounts();
  const top = s.byCategory[0] ?? null;
  const showLeft = s.income > 0;
  const leftText = (f: (n: number, c: typeof s.currency) => string) =>
    s.left >= 0 ? t('home.summary.left', { amount: f(s.left, s.currency) }) : t('home.summary.over', { amount: f(-s.left, s.currency) });
  const others = s.others
    .flatMap((o) => [o.spent > 0 ? formatMoney(o.spent, o.currency) : null, o.income > 0 ? `+${formatMoney(o.income, o.currency)}` : null])
    .filter((x): x is string => x !== null);

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {switcher}
        <AmountsToggle />
        <DetailsPill />
      </View>

      {card ? (
        <Touchable
          onPress={card.onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${t('card.owedNow')}: ${card.owed > 0 ? spoken(card.owed, s.currency) : t('card.noDebt')}`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, ...pressScale(pressed, 'card') })}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="label" tone="muted">
              {t('card.owedNow')}
            </AppText>
            <AmountText variant="display" numberOfLines={1} adjustsFontSizeToFit>
              {(f) =>
                card.owed > 0 ? f(card.owed, s.currency) : card.owed < 0 ? t('card.holds', { amount: f(-card.owed, s.currency) }) : t('card.noDebt')
              }
            </AmountText>
          </View>
          <Icon name="chevron-forward" size={20} color={styles.chevron.color} />
        </Touchable>
      ) : (
        <View accessible accessibilityLabel={`${t('home.summary.balance')}: ${spoken(balance, s.currency)}`} style={{ gap: 2 }}>
          <AppText variant="label" tone="muted">
            {t('home.summary.balance')}
          </AppText>
          <AmountText variant="display" numberOfLines={1} adjustsFontSizeToFit>
            {(f) => (balance < 0 ? `\u2212${f(-balance, s.currency)}` : f(balance, s.currency))}
          </AmountText>
        </View>
      )}

      <View
        accessible
        accessibilityLabel={[
          caption,
          `${t('home.summary.spent')}: ${spoken(s.spent, s.currency)}`,
          `${t('home.summary.income')}: ${spoken(s.income, s.currency)}`,
          showLeft ? leftText(spoken) : null,
          showLeft && s.billsDue > 0 ? t('home.summary.bills', { amount: spoken(s.billsDue, s.currency) }) : null,
        ]
          .filter(Boolean)
          .join('. ')}
        style={{ gap: spacing.sm }}
      >
        <AppText variant="label" tone="muted" numberOfLines={1}>
          {caption}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={styles.total}>
            <AppText variant="label" tone="muted">
              {t('home.summary.spent')}
            </AppText>
            <AmountText variant="title" tone="accent" numberOfLines={1} adjustsFontSizeToFit>
              {(f) => f(s.spent, s.currency)}
            </AmountText>
          </View>
          <View style={styles.vDivider} />
          <View style={styles.total}>
            <AppText variant="label" tone="muted">
              {t('home.summary.income')}
            </AppText>
            <AmountText variant="title" tone={s.income > 0 ? 'success' : 'muted'} numberOfLines={1} adjustsFontSizeToFit>
              {(f) => f(s.income, s.currency)}
            </AmountText>
          </View>
        </View>
        {showLeft ? (
          <AmountText variant="caption" tone="muted">
            {(f) => leftText(f)}
          </AmountText>
        ) : null}
        {showLeft && s.billsDue > 0 ? (
          <AmountText variant="caption" tone="muted">
            {(f) => t('home.summary.bills', { amount: f(s.billsDue, s.currency) })}
          </AmountText>
        ) : null}
        {others.length > 0 ? (
          <AppText variant="caption" tone="muted">
            {t('home.summary.others', { amounts: others.join(' · ') })}
          </AppText>
        ) : null}
        {moveLine ? (
          <AmountText variant="caption" tone="muted">
            {(f) =>
              'between' in moveLine
                ? t('move.line.all', { amount: f(moveLine.between, s.currency) })
                : t('move.line', { in: f(moveLine.in, s.currency), out: f(moveLine.out, s.currency) })
            }
          </AmountText>
        ) : null}
      </View>
      {canMove ? (
        <Button
          label={t('move.money')}
          kind="soft"
          size="sm"
          icon="swap-vertical"
          onPress={() => router.push({ pathname: '/transaction/new', params: { kind: 'MOVE' } })}
        />
      ) : null}

      <View style={styles.stats}>
        <Touchable
          disabled={!top}
          onPress={() => top && router.push({ pathname: '/category/[id]', params: { id: String(top.category.id) } })}
          accessibilityRole="button"
          accessibilityLabel={`${t('home.stat.top')}: ${top ? categoryName(top.category, lang) : t('home.stat.top.none')}`}
          accessibilityHint={top ? t('home.stat.top.hint') : undefined}
          style={({ pressed }) => [styles.stat, pressScale(pressed, 'card')]}
        >
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {t('home.stat.top')}
          </AppText>
          {top ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <CategoryBadge icon={top.category.icon} tint={top.category.tint} size={22} />
              <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
                {categoryName(top.category, lang)}
              </AppText>
            </View>
          ) : (
            <AppText variant="label" tone="muted">
              {t('home.stat.top.none')}
            </AppText>
          )}
        </Touchable>
        <View style={styles.vDivider} />
        <Touchable
          onPress={() => router.navigate('/charts')}
          accessibilityRole="button"
          accessibilityLabel={`${t('home.stat.average')}: ${spoken(s.dailyAverage, s.currency)}`}
          accessibilityHint={t('home.stat.average.hint')}
          style={({ pressed }) => [styles.stat, pressScale(pressed, 'card')]}
        >
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {t('home.stat.average')}
          </AppText>
          <AmountText variant="label" numberOfLines={1} adjustsFontSizeToFit>
            {(f) => f(s.dailyAverage, s.currency)}
          </AmountText>
        </Touchable>
        <View style={styles.vDivider} />
        <Touchable
          disabled={s.count === 0}
          onPress={onCountPress}
          accessibilityRole="button"
          accessibilityLabel={tp('count.transactions', s.count)}
          accessibilityHint={s.count > 0 ? t('home.stat.count.hint') : undefined}
          style={({ pressed }) => [styles.stat, pressScale(pressed, 'card')]}
        >
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {t('home.stat.count')}
          </AppText>
          <AppText variant="label">{s.count}</AppText>
        </Touchable>
      </View>
    </Card>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.background },
    stats: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: spacing.md,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: t.colors.border,
    },
    stat: { flex: 1, gap: 4, justifyContent: 'center' },
    chevron: { color: t.colors.textMuted },
    total: { flex: 1, gap: 2 },
    vDivider: { width: 1, backgroundColor: t.colors.border },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.sm },
    emptyIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.track,
    },
  });
