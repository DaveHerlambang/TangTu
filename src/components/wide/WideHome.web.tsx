import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { ScrollView, StyleSheet, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmountsToggle } from '@/components/AmountsToggle';
import { AmountText } from '@/components/AmountText';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { DetailsPill } from '@/components/DetailsPill';
import { Icon, type IconName } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { LoadError } from '@/components/LoadError';
import { NotificationBell } from '@/components/NotificationBell';
import { PeriodHeader } from '@/components/PeriodHeader';
import { useSearchRangeLabel } from '@/components/SearchPanel';
import { SearchNoResults } from '@/components/SearchNoResults';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { Touchable } from '@/components/Touchable';
import { BRAND } from '@/constants/brand';
import { listCategoriesByUse } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { NOTE_MAX_LENGTH, SEARCH_LIMIT, createTransaction, deleteTransaction, listTransactions } from '@/db/transactionsRepository';
import { useAmounts, useHideAmountsOnLeave } from '@/hooks/useAmounts';
import { useDbQuery } from '@/hooks/useDbQuery';
import { usePeriodSettings, useSelectedPeriod } from '@/hooks/usePeriodSettings';
import { useTransactionActions } from '@/hooks/useTransactionActions';
import { useTransactionSearch, type TransactionSearch } from '@/hooks/useTransactionSearch';
import { useT } from '@/i18n';
import { formatTime } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, spacing, type Theme } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import { CATEGORY_KINDS, type CategoryKind, type Id, type Move, type TransactionWithCategory, type Wallet } from '@/types/models';
import { categoryName } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { formatDayLabel, formatPeriodName, localDayKey, parseDayKey, periodLastDay, periodRange, periodStart } from '@/utils/format';
import { DEFAULT_CURRENCY, compactAmount, currencySymbol, formatCompactNumber, formatMoney, formatQuickAmount, maskMoney } from '@/utils/money';
import { fitFontSize } from '@/utils/fitText';
import { SEARCH_RANGE_CHOICES } from '@/utils/searchRange';
import { groupByDay, moveTotals, summarize, totalsByCurrency, withBills, withMoves, withMovesByDay, type PeriodSummary } from '@/utils/summary';
import { useWallets, type WalletsState } from '@/hooks/useWallets';
import { createMove, deleteMove, listMoves } from '@/db/walletsRepository';
import { loadBillsBetween } from '@/db/billsRepository';
import { billsStillDue, periodDays } from '@/utils/bills';
import { loadCardsData } from '@/db/cardsRepository';
import { walletAmountText } from '@/utils/cardText';
import { cardsStillDue } from '@/utils/creditCard';
import { DomainError, unlessGone } from '@/db/errors';

const currency = DEFAULT_CURRENCY;
const invalidate = () => useAppStore.getState().invalidateData();
/** Rupiah has no decimals; twelve digits is the number pad's limit too (§4). */
const MAX_DIGITS = 15;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Layout E, "Buku kas" (0.6.0, §13.9; owner, 2026-11-26): Home on a wide web window. The filters stay on the left
 * (search text, dates, categories); on the right, the period with the bell and Settings, the totals in one line,
 * a quick-entry row (Expense | Income · amount · category · note · day · Save, all by keyboard: Tab between
 * fields, Enter saves and returns to the amount), and the transactions as a table grouped by day. A row opens the
 * editor; Again · Edit · Delete sit at the end of each row. Same rules as the phone: Undo after every change,
 * Delete asks first.
 */
export function WideHome() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const translator = useT();
  const { t } = translator;
  const { startDay, kind: periodKind } = usePeriodSettings();
  const { key, isCurrent } = useSelectedPeriod();
  useHideAmountsOnLeave();

  // The wallet shown (0.7.0): chosen in the panel on the left; reads wait until the wallets are known.
  const wallets = useWallets();
  const { walletId, ready } = wallets;
  const mainId = wallets.main?.id;
  const cardList = useMemo(() => wallets.wallets.filter((w) => w.kind === 'card'), [wallets.wallets]);
  const countMoves = useAppStore((s) => s.countMoves);
  const load = useCallback(
    async (db: Db) => {
      if (!ready) return undefined;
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
    [key, startDay, walletId, ready, mainId, cardList],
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
  }, [rows, key, startDay, countMoves, walletId, moved, read, wallets.main]);
  const balance = walletId ? (wallets.balances.get(walletId) ?? 0) : wallets.total;
  // A credit card shows what it owes (0.15.0), with a way to its own screen.
  const shownCard = wallets.current?.kind === 'card' && !wallets.isAll ? wallets.current : null;
  const nameOf = (id: Id) => {
    const w = wallets.wallets.find((x) => x.id === id);
    return w ? wallets.name(w) : t('wallet.main');
  };

  const search = useTransactionSearch(key, startDay, { panel: true, walletId });
  const results = search.results;
  const shownRows = useMemo(() => (search.filtered ? (results ?? []) : rows), [search.filtered, results, rows]);
  // Transactions by day with the period's moves on their days (not while filtering: the filters find transactions).
  const days = useMemo(() => withMovesByDay(groupByDay(shownRows, currency), search.filtered ? [] : moves), [shownRows, search.filtered, moves]);
  const resultsSpent = useMemo(() => (results ? (totalsByCurrency(results).get(currency)?.spent ?? 0) : 0), [results]);
  const actions = useTransactionActions();
  const amountRef = useRef<TextInputInstance>(null);

  const caption = isCurrent ? t(periodKind === 'month' ? 'home.this.month' : 'home.this.period') : formatPeriodName(key, translator.lang);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <FilterPanel search={search} wallets={wallets} />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          <PeriodHeader
            caption={wallets.isAll ? t('wallet.all') : wallets.current ? wallets.name(wallets.current) : BRAND.name}
            right={
              <>
                <NotificationBell />
                <IconButton icon="settings-outline" tone="outline" label={t('home.settings')} onPress={() => router.push('/settings')} />
              </>
            }
          />

          {error || search.error ? <LoadError onRetry={() => void Promise.all([reload(), search.reload()])} /> : null}

          {search.filtered ? (
            <ResultsCard count={results?.length ?? null} spent={resultsSpent} />
          ) : (
            <SummaryCard
              summary={summary}
              caption={caption}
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
            />
          )}

          <QuickEntry amountRef={amountRef} wallets={wallets} />

          <View style={styles.table} accessibilityRole="list">
            {days.map((day) => (
              <View key={day.date.toISOString()}>
                <DayHeader date={day.date} spent={day.spent} income={day.income} />
                {day.entries.map((entry) =>
                  entry.kind === 'tx' ? (
                    <Row key={entry.tx.id} item={entry.tx} actions={actions} walletLabel={wallets.isAll ? nameOf(entry.tx.wallet_id) : undefined} />
                  ) : (
                    <MoveTableRow key={`move:${entry.move.id}`} move={entry.move} walletId={walletId ?? null} nameOf={nameOf} />
                  ),
                )}
              </View>
            ))}
            {search.filtered && results && results.length === 0 ? (
              <View style={{ padding: spacing.lg }}>
                <SearchNoResults search={search} />
              </View>
            ) : null}
            {!search.filtered && data && rows.length === 0 ? (
              <View style={{ padding: spacing.lg, gap: spacing.xs }}>
                <AppText variant="heading">{t(periodKind === 'month' ? 'home.empty.title.month' : 'home.empty.title.period')}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('home.empty.body')}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------

/** One figure of the summary: a small label over the value. `big` = Spent and Income. */
function Stat({ label, big, children }: { label: string; big?: boolean; children: React.ReactNode }) {
  return (
    <View style={{ gap: 2, minWidth: big ? 150 : 0 }}>
      <AppText variant={big ? 'label' : 'caption'} tone="muted" numberOfLines={1}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

function Divider() {
  const { theme } = useTheme();
  return <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: theme.colors.border }} />;
}

/** The size of the two headline figures on a wide window (bigger than the phone card's `title`, owner 0.6.2). */
const BIG = { fontSize: 30, lineHeight: 38 } as const;

/**
 * The phone's summary card, laid out wide (0.6.2, owner: the figures must catch the eye): Spent and Income large,
 * side by side; then Left (only with income, calm when over), Daily average and Transactions. The eye and Details
 * on the top right, as on the phone.
 */
function SummaryCard({
  summary: s,
  caption,
  balance,
  card,
  moveLine,
}: {
  summary: PeriodSummary;
  caption: string;
  balance: number;
  /** A credit card is shown (0.15.0): what it owes instead of a balance, and its screen. */
  card: { owed: number; onOpen: () => void } | null;
  /** What moved this period (shown when moves aren't counted, or between all wallets). */
  moveLine: { in: number; out: number } | { between: number } | null;
}) {
  const { t, tp } = useT();
  const { spoken } = useAmounts();
  return (
    <Card style={{ gap: spacing.lg, padding: spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="label" tone="muted" style={{ flex: 1 }}>
          {caption}
        </AppText>
        {card ? <Button label={t('card.open')} kind="soft" size="sm" icon="card-outline" onPress={card.onOpen} /> : null}
        <AmountsToggle />
        <DetailsPill />
      </View>
      <View
        accessible
        accessibilityLabel={[
          caption,
          card
            ? `${t('card.owedNow')}: ${spoken(Math.max(0, card.owed), s.currency)}`
            : `${t('home.summary.balance')}: ${spoken(balance, s.currency)}`,
          `${t('home.summary.spent')}: ${spoken(s.spent, s.currency)}`,
          `${t('home.summary.income')}: ${spoken(s.income, s.currency)}`,
          s.income > 0
            ? s.left >= 0
              ? t('home.summary.left', { amount: spoken(s.left, s.currency) })
              : t('home.summary.over', { amount: spoken(-s.left, s.currency) })
            : null,
          s.income > 0 && s.billsDue > 0 ? t('home.summary.bills', { amount: spoken(s.billsDue, s.currency) }) : null,
          tp('count.transactions', s.count),
        ]
          .filter(Boolean)
          .join('. ')}
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: spacing.xl, rowGap: spacing.md }}
      >
        <Stat label={card ? t('card.owedNow') : t('home.summary.balance')} big>
          <AmountText variant="display" style={BIG} numberOfLines={1}>
            {(f) =>
              card
                ? card.owed > 0
                  ? f(card.owed, s.currency)
                  : card.owed < 0
                    ? t('card.holds', { amount: f(-card.owed, s.currency) })
                    : t('card.noDebt')
                : balance < 0
                  ? `\u2212${f(-balance, s.currency)}`
                  : f(balance, s.currency)
            }
          </AmountText>
        </Stat>
        <Divider />
        <Stat label={t('home.summary.spent')} big>
          <AmountText variant="display" tone="accent" style={BIG} numberOfLines={1}>
            {(f) => f(s.spent, s.currency)}
          </AmountText>
        </Stat>
        <Divider />
        <Stat label={t('home.summary.income')} big>
          <AmountText variant="display" tone={s.income > 0 ? 'success' : 'muted'} style={BIG} numberOfLines={1}>
            {(f) => f(s.income, s.currency)}
          </AmountText>
        </Stat>
        <View style={{ flex: 1, minWidth: spacing.md }} />
        {/* The smaller figures stay together: on a narrower window they move to the next line as one group. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xl }}>
          {s.income > 0 ? (
            <Stat label={t(s.left >= 0 ? 'wide.stat.left' : 'wide.stat.over')}>
              <AmountText variant="title" tone="muted" numberOfLines={1}>
                {(f) => f(Math.abs(s.left), s.currency)}
              </AmountText>
            </Stat>
          ) : null}
          <Stat label={t('home.stat.average')}>
            <AmountText variant="title" numberOfLines={1}>
              {(f) => f(s.dailyAverage, s.currency)}
            </AmountText>
          </Stat>
          <Stat label={t('home.stat.count')}>
            <AppText variant="title">{s.count}</AppText>
          </Stat>
        </View>
      </View>
      {s.income > 0 && s.billsDue > 0 ? (
        <AmountText variant="caption" tone="muted">
          {(f) => t('home.summary.bills', { amount: f(s.billsDue, s.currency) })}
        </AmountText>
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
    </Card>
  );
}

/** While filtering: what the filters found, in the same card (spent large, as above). */
function ResultsCard({ count, spent }: { count: number | null; spent: number }) {
  const { t, tp } = useT();
  return (
    <Card style={{ gap: spacing.lg, padding: spacing.xl }} accessibilityLiveRegion="polite">
      <AppText variant="label" tone="muted">
        {t('wide.results')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: spacing.xl, rowGap: spacing.md }}>
        <Stat label={t('home.summary.spent')} big>
          <AppText variant="display" tone="accent" style={BIG} numberOfLines={1}>
            {count === null ? ' ' : formatMoney(spent, currency)}
          </AppText>
        </Stat>
        <Divider />
        <Stat label={t('home.stat.count')}>
          <AppText variant="title">{count === null ? ' ' : tp('count.transactions', count)}</AppText>
        </Stat>
        {count !== null && count >= SEARCH_LIMIT ? (
          <AppText variant="caption" tone="muted" style={{ alignSelf: 'center' }}>
            {t('search.capped', { count: SEARCH_LIMIT })}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------------------

/** The quick-entry fields are taller than the phone's (0.6.2): a roomier row reads as the main thing to do. */
const FIELD_HEIGHT = 56;

/** A plain field look for the browser's own controls (select, date), matching `TextField`. */
function fieldStyle(theme: Theme, focused: boolean, missing = false): CSSProperties {
  const c = theme.colors;
  return {
    height: FIELD_HEIGHT,
    boxSizing: 'border-box',
    padding: '0 14px',
    borderRadius: radius.md,
    border: `1.5px solid ${focused || missing ? c.primaryText : c.outline}`,
    backgroundColor: c.surface,
    color: c.text,
    fontFamily: fonts.semibold,
    fontSize: 15,
    outline: 'none',
    colorScheme: theme.isDark ? 'dark' : 'light',
  };
}

/**
 * The quick-entry row (§13.9). Saving keeps the kind, the category and the day (the next entry is often alike)
 * and empties the amount and the note, with the cursor back in the amount. Missing parts: the field gets the
 * focus and a calm line says what to do, as on the phone.
 */
function QuickEntry({ amountRef, wallets }: { amountRef: React.RefObject<TextInputInstance | null>; wallets: WalletsState }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const [kind, setKind] = useState<CategoryKind>('EXPENSE');
  // Move money between wallets (0.7.0): the third choice, with two wallets instead of a category.
  const [move, setMove] = useState(false);
  const [pickedWallet, setPickedWallet] = useState<Id | null>(null);
  const [pickedTo, setPickedTo] = useState<Id | null>(null);
  // A move never leaves a credit card (0.15.0): from a card's view it goes from the main wallet into the card.
  const isCardId = (id: Id | null) => wallets.wallets.find((w) => w.id === id)?.kind === 'card';
  const shownCard = wallets.current?.kind === 'card' ? wallets.current.id : null;
  const picked = pickedWallet ?? wallets.current?.id ?? wallets.main?.id ?? null;
  const walletId = move && isCardId(picked) ? (wallets.main?.id ?? null) : picked;
  const toWalletId =
    pickedTo && pickedTo !== walletId ? pickedTo : ((move ? shownCard : null) ?? wallets.wallets.find((w) => w.id !== walletId)?.id ?? null);
  const canMove = wallets.wallets.length > 1;
  const [digits, setDigits] = useState('');
  const [categoryId, setCategoryId] = useState<Id | null>(null);
  const [note, setNote] = useState('');
  // Today unless a day was picked (0.6.6: the day was fixed when the page opened, so after midnight entries went
  // to yesterday).
  const [pickedDay, setDay] = useState<Date | null>(null);
  const day = pickedDay ?? startOfDay(new Date());
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<'amount' | 'category' | null>(null);
  const [focus, setFocus] = useState<'category' | 'day' | null>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  const loadCategories = useCallback((d: Db) => listCategoriesByUse(d, kind), [kind]);
  const { data: active, db } = useDbQuery(loadCategories);
  const categories = useMemo(() => (active ?? []).filter((cat) => cat.kind === kind), [active, kind]);
  const category = categories.find((cat) => cat.id === categoryId) ?? null;
  const amount = digits ? Number(digits) : 0;
  // From a billion up (0.8.0): the amount in words under the row, and a smaller font so 15 digits fit the field.
  const compact = compactAmount(amount);
  const shownAmount = digits ? formatQuickAmount(amount, currency) : '';

  // A category made through "New" is selected when we come back (as in the phone form).
  useFocusEffect(
    useCallback(() => {
      const id = useAppStore.getState().pickedCategoryId;
      if (id !== null) {
        useAppStore.getState().setPickedCategoryId(null);
        setCategoryId(id);
      }
    }, []),
  );

  if ((missing === 'amount' && amount > 0) || (missing === 'category' && category !== null)) setMissing(null);

  const saveMove = async () => {
    if (!walletId || !toWalletId || walletId === toWalletId) {
      const { title, message } = errorAlert(new DomainError('move.sameWallet'), translator);
      showAlert(title, message);
      return;
    }
    setBusy(true);
    const now = new Date();
    try {
      const id = await createMove(db, {
        fromWalletId: walletId,
        toWalletId,
        amount,
        note,
        occurredAt: new Date(day.getFullYear(), day.getMonth(), day.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()).toISOString(),
      });
      invalidate();
      const nameOf = (wid: Id) => wallets.name(wallets.wallets.find((w) => w.id === wid) ?? { name: null });
      showToast({
        message: t('toast.move.added', { amount: formatMoney(amount, currency), from: nameOf(walletId), to: nameOf(toWalletId) }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await deleteMove(db, id).catch(unlessGone('move.notFound'));
          invalidate();
        },
      });
      setDigits('');
      setNote('');
      amountRef.current?.focus();
    } catch (e) {
      const { title, message } = errorAlert(e, translator);
      showAlert(title, message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (busy) return;
    if (amount === 0) {
      setMissing('amount');
      amountRef.current?.focus();
      return;
    }
    if (move) return saveMove();
    if (!category) {
      setMissing('category');
      selectRef.current?.focus();
      return;
    }
    setBusy(true);
    const now = new Date();
    try {
      const id = await createTransaction(db, {
        kind,
        amount,
        currency,
        categoryId: category.id,
        walletId: walletId ?? undefined,
        note,
        occurredAt: new Date(day.getFullYear(), day.getMonth(), day.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()).toISOString(),
      });
      invalidate();
      showToast({
        message: t('toast.tx.added', { amount: formatMoney(amount, currency), category: categoryName(category, lang) }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await deleteTransaction(db, id).catch(unlessGone('transaction.notFound'));
          invalidate();
        },
      });
      setDigits('');
      setNote('');
      amountRef.current?.focus();
    } catch (e) {
      const { title, message } = errorAlert(e, translator);
      showAlert(title, message);
    } finally {
      setBusy(false);
    }
  };
  const onEnter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    }
  };

  return (
    <Card style={{ gap: spacing.lg, padding: spacing.xl }}>
      {/* Title on the left, Expense | Income on the right: the kind sets the amount's colour and the category list. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          {t('screen.newTransaction')}
        </AppText>
        <View style={{ width: canMove ? 300 : 220 }}>
          <SegmentedControl<CategoryKind | 'MOVE'>
            options={[...CATEGORY_KINDS, ...(canMove ? (['MOVE'] as const) : [])].map((k) => ({ value: k, label: t(`kind.${k}`) }))}
            value={move ? 'MOVE' : kind}
            onChange={(k) => {
              if (k === 'MOVE') {
                setMove(true);
                return;
              }
              setMove(false);
              if (k === kind) return;
              setKind(k);
              setCategoryId(null);
            }}
          />
        </View>
      </View>
      {/* Two groups that wrap whole: what (amount, category) and the rest (note, day, Save). On a narrower window the
          second group takes its own line, with the note stretching, instead of Save dropping alone. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <TextField
            ref={amountRef}
            style={[{ width: 230, minHeight: FIELD_HEIGHT, borderRadius: radius.md }, missing === 'amount' ? { borderColor: c.primaryText } : null]}
            inputStyle={{
              fontFamily: fonts.extrabold,
              fontSize: fitFontSize(shownAmount, 160, 24),
              color: amount === 0 ? c.textMuted : kind === 'INCOME' ? c.success : c.text,
            }}
            value={shownAmount}
            onChangeText={(v) => setDigits(v.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS))}
            onSubmitEditing={() => void save()}
            inputMode="numeric"
            placeholder="0"
            accessibilityLabel={t('tx.amount')}
            leading={
              <AppText variant="heading" tone="muted">
                {currencySymbol(currency)}
              </AppText>
            }
            autoFocus
          />
          {move || canMove ? (
            <WalletSelect
              label={move ? t('move.from') : kind === 'INCOME' ? t('tx.wallet.into') : t('tx.wallet.payFrom')}
              wallets={move ? wallets.wallets.filter((w) => w.kind !== 'card') : wallets.wallets}
              value={walletId}
              onChange={(id) => {
                setPickedWallet(id);
                if (id === toWalletId) setPickedTo(walletId);
              }}
              nameOf={wallets.name}
              onEnter={onEnter}
            />
          ) : null}
          {move ? (
            <>
              <IconButton
                icon="swap-horizontal"
                tone="primary"
                size="lg"
                label={t('move.swap')}
                onPress={() => {
                  if (isCardId(toWalletId)) return;
                  setPickedWallet(toWalletId);
                  setPickedTo(walletId);
                }}
              />
              <WalletSelect
                label={t('move.to')}
                wallets={wallets.wallets.filter((w) => w.id !== walletId)}
                value={toWalletId}
                onChange={setPickedTo}
                nameOf={wallets.name}
                onEnter={onEnter}
              />
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              {/* The browser's own list (keyboard: type a letter to jump), drawn without its arrow; TangTu's chevron
              instead, and the chosen category's badge inside the field (0.6.2). */}
              <View style={{ width: 210, justifyContent: 'center' }}>
                <select
                  ref={selectRef}
                  aria-label={t('tx.category')}
                  value={category ? String(category.id) : ''}
                  onChange={(e) => setCategoryId(e.target.value || null)}
                  onKeyDown={onEnter}
                  onFocus={() => setFocus('category')}
                  onBlur={() => setFocus(null)}
                  style={{
                    ...fieldStyle(theme, focus === 'category', missing === 'category'),
                    width: '100%',
                    paddingLeft: category ? 50 : 14,
                    paddingRight: 36,
                    appearance: 'none',
                    WebkitAppearance: 'none',
                    MozAppearance: 'none',
                    cursor: 'pointer',
                    color: category ? c.text : c.textMuted,
                  }}
                >
                  <option value="" disabled style={{ backgroundColor: c.surface, color: c.textMuted }}>
                    {t('wide.entry.category')}
                  </option>
                  {categories.map((cat) => (
                    <option key={String(cat.id)} value={String(cat.id)} style={{ backgroundColor: c.surface, color: c.text }}>
                      {categoryName(cat, lang)}
                    </option>
                  ))}
                </select>
                {category ? (
                  <View pointerEvents="none" style={{ position: 'absolute', left: 12 }}>
                    <CategoryBadge icon={category.icon} tint={category.tint} size={28} />
                  </View>
                ) : null}
                <View pointerEvents="none" style={{ position: 'absolute', right: 12 }}>
                  <Icon name="chevron-down" size={16} color={c.textMuted} />
                </View>
              </View>
              <Button
                size="sm"
                kind="soft"
                icon="add"
                label={t('tx.newCategory')}
                accessibilityLabel={t('screen.newCategory')}
                onPress={() => router.push({ pathname: '/category/edit', params: { kind, pick: '1' } })}
              />
            </View>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 480, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <TextField
            style={{ flex: 1, minWidth: 160, minHeight: FIELD_HEIGHT }}
            value={note}
            onChangeText={setNote}
            onSubmitEditing={() => void save()}
            maxLength={NOTE_MAX_LENGTH}
            placeholder={move ? t('move.note.placeholder') : t('tx.note.placeholder')}
            accessibilityLabel={t('tx.note')}
          />
          <input
            type="date"
            aria-label={t('wide.entry.day')}
            value={localDayKey(day)}
            onChange={(e) => {
              const picked = parseDayKey(e.target.value);
              if (picked) setDay(picked);
            }}
            onKeyDown={onEnter}
            onFocus={() => setFocus('day')}
            onBlur={() => setFocus(null)}
            style={{ ...fieldStyle(theme, focus === 'day'), width: 160 }}
          />
          <Button
            label={move ? t('move.save') : t('common.save')}
            icon="checkmark"
            onPress={() => void save()}
            loading={busy}
            style={{ height: FIELD_HEIGHT, paddingHorizontal: spacing.xxl }}
          />
        </View>
      </View>
      {compact ? (
        <AppText variant="label" style={{ color: c.primaryText }}>
          {`${currencySymbol(currency)} ${t(`amount.${compact.unit}`, { n: formatCompactNumber(compact.value, lang) })}`}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
        {/* No categories yet (a new account starts with none, §7.3): say how to add one straight away, not only after Save. */}
        {move
          ? missing === 'amount'
            ? t('tx.amount.needed')
            : t('move.hint')
          : active !== undefined && categories.length === 0
            ? t('tx.noCategories')
            : missing === 'amount'
              ? t('tx.amount.needed')
              : missing === 'category'
                ? t('tx.category.needed')
                : t('wide.entry.hint')}
      </AppText>
    </Card>
  );
}

// ---------------------------------------------------------------------------

function DayHeader({ date, spent, income }: { date: Date; spent: number; income: number }) {
  const { theme } = useTheme();
  const translator = useT();
  const { t } = translator;
  const label = formatDayLabel(date, translator);
  const total = spent > 0 ? formatMoney(spent, currency) : income > 0 ? `+${formatMoney(income, currency)}` : null;
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={
        spent > 0
          ? t('home.dayTotal', { day: label, amount: formatMoney(spent, currency) })
          : income > 0
            ? t('home.dayIncome', { day: label, amount: formatMoney(income, currency) })
            : label
      }
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
        paddingBottom: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
      }}
    >
      <AppText variant="label" tone="muted" style={{ flex: 1 }}>
        {label}
      </AppText>
      {total ? (
        <AppText variant="label" tone={spent > 0 ? 'muted' : 'success'}>
          {total}
        </AppText>
      ) : null}
    </View>
  );
}

/** One transaction: time · category · note · amount · Again, Edit, Delete. The row itself opens the editor. */
function Row({
  item,
  actions,
  walletLabel,
}: {
  item: TransactionWithCategory;
  actions: ReturnType<typeof useTransactionActions>;
  walletLabel?: string;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, lang } = useT();
  const name = categoryName(item.category, lang);
  // A refund (0.15.0) shows "+" too, and says so under its category.
  const income = item.kind === 'INCOME' || item.refund === true;
  const tool = (icon: IconName, label: string, onPress: () => void, color: string = c.textMuted) => (
    <Touchable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        ...pressScale(pressed, 'link'),
      })}
    >
      <Icon name={icon} size={17} color={color} />
    </Touchable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border }}>
      <Touchable
        onPress={() => actions.edit(item)}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${item.note ? `${item.note}, ` : ''}${income ? '+' : ''}${formatMoney(item.amount, item.currency)}`}
        style={({ pressed, hovered }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.sm,
          paddingLeft: spacing.lg,
          backgroundColor: pressed || hovered ? c.track : 'transparent',
        })}
      >
        <AppText variant="caption" tone="muted" style={{ width: 44 }}>
          {formatTime(new Date(item.occurred_at))}
        </AppText>
        <View style={{ width: 220, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <CategoryBadge icon={item.category.icon} tint={item.category.tint} size={26} dimmed={item.category.archived_at !== null} />
          <View style={{ flexShrink: 1 }}>
            <AppText variant="label" numberOfLines={1}>
              {name}
            </AppText>
            {walletLabel || item.refund ? (
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {[item.refund ? t('tx.row.refund') : null, walletLabel ?? null].filter(Boolean).join(' · ')}
              </AppText>
            ) : null}
          </View>
        </View>
        <AppText tone="muted" numberOfLines={1} style={{ flex: 1 }}>
          {item.note}
        </AppText>
        <AppText variant="heading" tone={income ? 'success' : 'default'} style={{ width: 150, textAlign: 'right' }}>
          {income ? `+${formatMoney(item.amount, item.currency)}` : formatMoney(item.amount, item.currency)}
        </AppText>
      </Touchable>
      <View style={{ flexDirection: 'row', paddingHorizontal: spacing.sm }}>
        {tool('repeat', t('common.again'), () => void actions.again(item))}
        {tool('create-outline', t('common.edit'), () => actions.edit(item))}
        {tool('trash-outline', t('common.delete'), () => actions.confirmDelete(item), c.danger)}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

/** The filters, always on the left (§13.9): search text, the date choices (with two day fields for "Pick dates"), categories. */
function FilterPanel({ search, wallets }: { search: TransactionSearch; wallets: WalletsState }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, lang } = useT();
  const { startDay } = usePeriodSettings();
  const { key } = useSelectedPeriod();
  const rangeLabel = useSearchRangeLabel(search.days);
  const insets = useSafeAreaInsets();
  const [focus, setFocus] = useState<'from' | 'to' | null>(null);

  const option = (opts: { key: string; on: boolean; label: string; onPress: () => void; role: 'radio' | 'checkbox'; leading?: React.ReactNode }) => (
    <Touchable
      key={opts.key}
      onPress={opts.onPress}
      accessibilityRole={opts.role}
      accessibilityState={opts.role === 'radio' ? { selected: opts.on } : { checked: opts.on }}
      accessibilityLabel={opts.label}
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minHeight: 36,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.sm,
        backgroundColor: opts.on || pressed || hovered ? c.track : 'transparent',
      })}
    >
      {opts.leading}
      <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
        {opts.label}
      </AppText>
      {opts.on ? <Icon name="checkmark" size={16} color={c.primaryText} /> : null}
    </Touchable>
  );

  const dayField = (which: 'from' | 'to') => {
    const value = search.days?.[which];
    return (
      <View style={{ gap: 2 }}>
        <AppText variant="caption" tone="muted">
          {t(which === 'from' ? 'wide.filters.from' : 'wide.filters.to')}
        </AppText>
        <input
          type="date"
          aria-label={t(which === 'from' ? 'wide.filters.from' : 'wide.filters.to')}
          value={value ? localDayKey(value) : ''}
          onChange={(e) => {
            const picked = parseDayKey(e.target.value);
            if (picked && search.days) search.pickDays({ ...search.days, [which]: picked });
          }}
          onFocus={() => setFocus(which)}
          onBlur={() => setFocus(null)}
          style={{ ...fieldStyle(theme, focus === which), width: '100%' }}
        />
      </View>
    );
  };

  return (
    <ScrollView
      style={{ width: 260, flexGrow: 0, borderRightWidth: 1, borderRightColor: c.border, backgroundColor: c.surface }}
      contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.lg + insets.top, gap: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <WalletList wallets={wallets} />
      <AppText variant="title" accessibilityRole="header">
        {t('wide.filters')}
      </AppText>
      <TextField
        value={search.text}
        onChangeText={search.setText}
        placeholder={t('search.placeholder')}
        accessibilityLabel={t('home.search')}
        autoCorrect={false}
        leading={<Icon name="search-outline" size={18} color={c.textMuted} />}
        trailing={
          search.text ? (
            <Touchable onPress={() => search.setText('')} accessibilityRole="button" accessibilityLabel={t('search.clear')} hitSlop={10}>
              <Icon name="close-circle" size={18} color={c.textMuted} />
            </Touchable>
          ) : null
        }
      />

      <View style={{ gap: 2 }} accessibilityRole="radiogroup" accessibilityLabel={t('search.range.hint')}>
        <AppText variant="label" tone="muted" style={{ marginBottom: spacing.xs }}>
          {t('wide.filters.date')}
        </AppText>
        {SEARCH_RANGE_CHOICES.map((choice) =>
          option({
            key: choice,
            role: 'radio',
            on: search.range === choice,
            label: choice === 'custom' && search.range !== 'custom' ? t('search.range.pick') : rangeLabel(choice),
            onPress: () => {
              if (choice !== 'custom') return search.setRange(choice);
              // Starts as the shown period, then each day can be changed.
              search.pickDays(search.days ?? { from: periodStart(key, startDay), to: periodLastDay(key, startDay) });
            },
          }),
        )}
        {search.range === 'custom' ? (
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            {dayField('from')}
            {dayField('to')}
          </View>
        ) : null}
      </View>

      {search.categories.length > 0 ? (
        <View style={{ gap: 2 }} accessibilityLabel={t('search.filter.hint')}>
          <AppText variant="label" tone="muted" style={{ marginBottom: spacing.xs }}>
            {t('wide.filters.categories')}
          </AppText>
          {search.categories.map((cat) =>
            option({
              key: String(cat.id),
              role: 'checkbox',
              on: search.picked.includes(cat.id),
              label: categoryName(cat, lang),
              onPress: () => search.toggleCategory(cat.id),
              leading: <CategoryBadge icon={cat.icon} tint={cat.tint} size={22} dimmed={cat.archived_at !== null} />,
            }),
          )}
        </View>
      ) : null}

      {search.filtered ? <Button label={t('wide.filters.clear')} kind="soft" size="sm" icon="close" onPress={search.reset} /> : null}
    </ScrollView>
  );
}

/**
 * The wallets, at the top of the left panel (0.7.0, §4): each with its balance, the shown one marked, "All wallets"
 * at the bottom, then Add and Manage. The eye reveals only the shown wallet's balance — every one while "All
 * wallets" is shown (owner).
 */
function WalletList({ wallets }: { wallets: WalletsState }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t } = translator;
  const { visible } = useAmounts();
  const shown = (amount: number, reveal: boolean) => {
    const f = visible && reveal ? formatMoney : maskMoney;
    return amount < 0 ? `−${f(-amount, currency)}` : f(amount, currency);
  };
  // A card reads what it owes (0.15.0).
  const amountOf = (w: Wallet, reveal: boolean) =>
    walletAmountText(w, wallets.balances.get(w.id) ?? 0, wallets.owed(w), (n) => shown(n, reveal), translator);
  const row = (key: string, on: boolean, name: string, badge: React.ReactNode, amountLine: string, onPress: () => void) => (
    <Touchable
      key={key}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={name}
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minHeight: 44,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.sm,
        backgroundColor: on || pressed || hovered ? c.track : 'transparent',
      })}
    >
      {badge}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="label" numberOfLines={1}>
          {name}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {amountLine}
        </AppText>
      </View>
      {on ? <Icon name="checkmark" size={16} color={c.primaryText} /> : null}
    </Touchable>
  );
  return (
    <View style={{ gap: 2 }} accessibilityRole="radiogroup" accessibilityLabel={t('wide.wallets')}>
      <AppText variant="title" accessibilityRole="header" style={{ marginBottom: spacing.xs }}>
        {t('wide.wallets')}
      </AppText>
      {wallets.wallets.map((w) =>
        row(
          w.id,
          !wallets.isAll && wallets.current?.id === w.id,
          wallets.name(w),
          <CategoryBadge icon={w.icon} tint={w.tint} size={26} />,
          amountOf(w, wallets.isAll || (!wallets.isAll && wallets.current?.id === w.id)),
          () => wallets.select(w.id),
        ),
      )}
      <View style={{ height: 1, marginVertical: spacing.xs, backgroundColor: c.border }} />
      {row(
        'all',
        wallets.isAll,
        t('wallet.all'),
        <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.track }}>
          <Icon name="layers-outline" size={15} color={c.text} />
        </View>,
        shown(wallets.total, wallets.isAll),
        () => wallets.select('all'),
      )}
      <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm }}>
        <Button
          label={t('wallet.add')}
          icon="add"
          kind="soft"
          size="sm"
          style={{ flex: 1, paddingHorizontal: spacing.sm }}
          onPress={() => router.push('/wallet/edit')}
        />
        <Button
          label={t('wallet.manage')}
          kind="ghost"
          size="sm"
          style={{ flex: 1, paddingHorizontal: spacing.sm }}
          onPress={() => router.push('/wallets')}
        />
      </View>
    </View>
  );
}

/** A wallet field in the quick entry: the browser's own list, drawn like the category one (badge, chevron). */
function WalletSelect({
  label,
  wallets,
  value,
  onChange,
  nameOf,
  onEnter,
}: {
  label: string;
  wallets: readonly Wallet[];
  value: Id | null;
  onChange: (id: Id) => void;
  nameOf: (w: Pick<Wallet, 'name'>) => string;
  onEnter: (e: KeyboardEvent) => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [focused, setFocused] = useState(false);
  const chosen = wallets.find((w) => w.id === value) ?? null;
  return (
    <View style={{ width: 200, justifyContent: 'center' }}>
      <select
        aria-label={label}
        title={label}
        value={value ?? ''}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onKeyDown={onEnter}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          ...fieldStyle(theme, focused),
          width: '100%',
          paddingLeft: chosen ? 50 : 14,
          paddingRight: 36,
          appearance: 'none',
          WebkitAppearance: 'none',
          MozAppearance: 'none',
          cursor: 'pointer',
        }}
      >
        {wallets.map((w) => (
          <option key={w.id} value={w.id} style={{ backgroundColor: c.surface, color: c.text }}>
            {nameOf(w)}
          </option>
        ))}
      </select>
      {chosen ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 12 }}>
          <CategoryBadge icon={chosen.icon} tint={chosen.tint} size={28} />
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', right: 12 }}>
        <Icon name="chevron-down" size={16} color={c.textMuted} />
      </View>
    </View>
  );
}

/** A move in the table (0.7.0): time · "Moved to …" (or from) · note · amount; opens the move's editor. */
function MoveTableRow({ move, walletId, nameOf }: { move: Move; walletId: Id | null; nameOf: (id: Id) => string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t } = useT();
  const out = walletId !== null && move.from_wallet_id === walletId;
  const into = walletId !== null && move.to_wallet_id === walletId;
  const title = out
    ? t('move.row.to', { name: nameOf(move.to_wallet_id) })
    : into
      ? t('move.row.from', { name: nameOf(move.from_wallet_id) })
      : `${nameOf(move.from_wallet_id)} \u2192 ${nameOf(move.to_wallet_id)}`;
  const amount = (out ? '\u2212' : into ? '+' : '') + formatMoney(move.amount, currency);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border }}>
      <Touchable
        onPress={() => router.push({ pathname: '/move/[id]', params: { id: move.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${move.note ? `${move.note}, ` : ''}${amount}`}
        style={({ pressed, hovered }) => ({
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingVertical: spacing.sm,
          paddingLeft: spacing.lg,
          paddingRight: spacing.sm + 96,
          backgroundColor: pressed || hovered ? c.track : 'transparent',
        })}
      >
        <AppText variant="caption" tone="muted" style={{ width: 44 }}>
          {formatTime(new Date(move.occurred_at))}
        </AppText>
        <View style={{ width: 220, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View
            style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.tints.sky.fill }}
          >
            <Icon name="swap-vertical-outline" size={15} color={theme.tints.sky.ink} />
          </View>
          <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </AppText>
        </View>
        <AppText tone="muted" numberOfLines={1} style={{ flex: 1 }}>
          {move.note}
        </AppText>
        <AppText variant="heading" tone={into ? 'success' : out ? 'default' : 'muted'} style={{ width: 150, textAlign: 'right' }}>
          {amount}
        </AppText>
      </Touchable>
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, flexDirection: 'row', backgroundColor: t.colors.background },
    main: { padding: spacing.xl, alignItems: 'center' },
    column: { width: '100%', maxWidth: 1200, gap: spacing.lg },
    table: {
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.border,
      overflow: 'hidden',
      paddingBottom: spacing.xs,
    },
  });
