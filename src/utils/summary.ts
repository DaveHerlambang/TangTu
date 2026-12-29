/**
 * The one place totals are computed (§3): Home, Charts and the category screens all call
 * `summarize`, so their numbers can never disagree. Pure (runs under the Node tests).
 *
 * Currencies (§14.1): totals, "left", the top category and the daily average count only the
 * default currency. Transactions in other currencies are listed per currency in `others`
 * ("not in totals") until conversion exists.
 *
 * A refund (0.15.0, owner 2026-12-18) is an expense that counts as minus: it lowers spending, its category's too,
 * in its period. It is never income.
 */
import type { Category, Id, Move, Transaction, TransactionWithCategory } from '@/types/models';
import { localDayKey, periodKey, periodLastDay, periodStart, shiftPeriodKey } from '@/utils/format';
import { CURRENCIES, type Currency } from '@/utils/money';

export interface CurrencyTotals {
  currency: Currency;
  spent: number;
  income: number;
  count: number;
}

export interface CategoryTotal {
  category: Category;
  spent: number;
}

export interface PeriodSummary {
  currency: Currency;
  /** Σ EXPENSE in the default currency. */
  spent: number;
  /** Σ INCOME in the default currency. */
  income: number;
  /** income − spent − `billsDue` (may be negative). */
  left: number;
  /** Bills still to pay in the period (0.14.0, `withBills`); 0 when none or the period is over. */
  billsDue: number;
  /** Every transaction in the period, any currency. */
  count: number;
  /** Other currencies used in the period, in `CURRENCIES` order. Not in the totals above. */
  others: CurrencyTotals[];
  /** Expense categories by spending (default currency), largest first; ties by the user's order. */
  byCategory: CategoryTotal[];
  /** spent ÷ days counted (rounded); 0 when no day has started yet. */
  dailyAverage: number;
  /** Days the average divides by: the days so far in the current period, all of them in a past one. */
  daysCounted: number;
}

/** An expense as spending counts it (0.15.0): a refund is minus. */
export const spendOf = (t: Pick<Transaction, 'amount' | 'refund'>): number => (t.refund ? -t.amount : t.amount);

const DAY_MS = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);

/** Days of period `key` up to and including `now` (all of them once it's over; 0 before it starts). */
export function daysCounted(key: string, startDay: number, now: Date = new Date()): number {
  const first = periodStart(key, startDay);
  const last = periodLastDay(key, startDay);
  if (now < first) return 0;
  const until = now > last ? last : now;
  return daysBetween(first, until) + 1;
}

/** Spent, income and count per currency, for any set of rows (a period, a search). `summarize` builds on it. */
export function totalsByCurrency(rows: readonly TransactionWithCategory[]): Map<Currency, CurrencyTotals> {
  const totals = new Map<Currency, CurrencyTotals>();
  for (const r of rows) {
    const t = totals.get(r.currency) ?? { currency: r.currency, spent: 0, income: 0, count: 0 };
    t.count += 1;
    if (r.kind === 'EXPENSE') t.spent += spendOf(r);
    else t.income += r.amount;
    totals.set(r.currency, t);
  }
  return totals;
}

export function summarize(
  rows: readonly TransactionWithCategory[],
  currency: Currency,
  period: { key: string; startDay: number; now?: Date },
): PeriodSummary {
  const totals = totalsByCurrency(rows);
  const perCategory = new Map<Id, CategoryTotal>();
  for (const r of rows) {
    if (r.kind === 'EXPENSE' && r.currency === currency) {
      const c = perCategory.get(r.category_id) ?? { category: r.category, spent: 0 };
      c.spent += spendOf(r);
      perCategory.set(r.category_id, c);
    }
  }
  const main = totals.get(currency) ?? { currency, spent: 0, income: 0, count: 0 };
  const days = daysCounted(period.key, period.startDay, period.now);
  return {
    currency,
    spent: main.spent,
    income: main.income,
    left: main.income - main.spent,
    billsDue: 0,
    count: rows.length,
    others: CURRENCIES.filter((c) => c !== currency && totals.has(c)).map((c) => totals.get(c)!),
    byCategory: [...perCategory.values()].sort((a, b) => b.spent - a.spent || a.category.position - b.category.position),
    dailyAverage: days > 0 ? Math.round(main.spent / days) : 0,
    daysCounted: days,
  };
}

/** Moves seen from one wallet (0.7.0): what came in, what went out; for every wallet, what moved between them. */
export interface MoveTotals {
  in: number;
  out: number;
  /** Σ of every move (the "All wallets" view: money that only changed wallets). */
  between: number;
}

export function moveTotals(moves: readonly Move[], walletId: Id | null): MoveTotals {
  const totals: MoveTotals = { in: 0, out: 0, between: 0 };
  for (const m of moves) {
    totals.between += m.amount;
    if (walletId !== null && m.to_wallet_id === walletId) totals.in += m.amount;
    if (walletId !== null && m.from_wallet_id === walletId) totals.out += m.amount;
  }
  return totals;
}

/**
 * One wallet's summary with its moves counted as spending (out) and income (in): the `countMoves` preference
 * (§5, off by default). "Left" and the daily average follow; the categories don't (a move has none). Pure.
 */
export function withMoves(s: PeriodSummary, m: MoveTotals): PeriodSummary {
  const spent = s.spent + m.out;
  const income = s.income + m.in;
  return { ...s, spent, income, left: income - spent - s.billsDue, dailyAverage: s.daysCounted > 0 ? Math.round(spent / s.daysCounted) : 0 };
}

/**
 * The summary with the period's unpaid bills taken from "left" (0.14.0, owner: bills still to pay lower what's
 * left). `due` comes from `billsStillDue` (`@/utils/bills`). Spent, income and the categories don't change: a bill
 * is spending only once it's paid. Pure.
 */
export function withBills(s: PeriodSummary, due: number): PeriodSummary {
  return due > 0 ? { ...s, billsDue: due, left: s.left - due } : s;
}

export interface DayGroup {
  /** Local date "YYYY-MM-DD". */
  key: string;
  /** 00:00 local of that day. */
  date: Date;
  items: TransactionWithCategory[];
  /** Σ EXPENSE that day in the default currency (the header's figure). */
  spent: number;
  /** Σ INCOME that day in the default currency (shown when nothing was spent). */
  income: number;
}

/** Newest-first rows → day groups (newest day first), each with its day total (§4). */
export function groupByDay(rows: readonly TransactionWithCategory[], currency: Currency): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const r of rows) {
    const date = startOfDay(new Date(r.occurred_at));
    const key = localDayKey(date);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, date, items: [], spent: 0, income: 0 };
      groups.push(g);
    }
    g.items.push(r);
    if (r.currency === currency) {
      if (r.kind === 'EXPENSE') g.spent += spendOf(r);
      else g.income += r.amount;
    }
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Charts (§9). Every figure below comes from `summarize`'s rules: EXPENSE in the default currency.

export interface CategoryShare extends CategoryTotal {
  /** spent ÷ the period's spent, 0–1. */
  share: number;
}

export interface CategoryRanking {
  /** The largest categories, largest first. */
  top: CategoryShare[];
  /** The rest, folded into "Other" (empty when nothing is folded). */
  rest: CategoryShare[];
  /** Σ spent of `rest`. */
  restSpent: number;
}

/**
 * Ranked category bars: the top `limit` categories plus "Other". "Other" is only used when it would
 * hold at least two categories — folding a single one would just hide its name.
 */
export function rankCategories(summary: PeriodSummary, limit = 7): CategoryRanking {
  const all = summary.byCategory
    .filter((c) => c.spent > 0)
    .map((c) => ({ ...c, share: summary.spent > 0 ? c.spent / summary.spent : 0 }));
  if (all.length <= limit + 1) return { top: all, rest: [], restSpent: 0 };
  const rest = all.slice(limit);
  return { top: all.slice(0, limit), rest, restSpent: rest.reduce((sum, c) => sum + c.spent, 0) };
}

/** A share as a whole percentage: "34%"; "<1%" for a sliver that would round to 0. */
export function formatShare(share: number): string {
  if (share <= 0) return '0%';
  const pct = Math.round(share * 100);
  return pct === 0 ? '<1%' : `${pct}%`;
}

export interface DaySpend {
  /** Local date "YYYY-MM-DD". */
  key: string;
  /** 00:00 local. */
  date: Date;
  /** Σ EXPENSE that day in the default currency. */
  spent: number;
}

/** One entry per day of period `key`, first day first, each with what was spent that day (§9.3). */
export function spendByDay(rows: readonly TransactionWithCategory[], currency: Currency, period: { key: string; startDay: number }): DaySpend[] {
  const byKey = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== 'EXPENSE' || r.currency !== currency) continue;
    const k = localDayKey(new Date(r.occurred_at));
    byKey.set(k, (byKey.get(k) ?? 0) + spendOf(r));
  }
  const first = periodStart(period.key, period.startDay);
  const last = periodLastDay(period.key, period.startDay);
  const days: DaySpend[] = [];
  for (let d = first; d <= last; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const key = localDayKey(d);
    days.push({ key, date: d, spent: byKey.get(key) ?? 0 });
  }
  return days;
}

export interface TrendPoint {
  /** Period key. */
  key: string;
  /** `summarize(...).spent` for that period. */
  spent: number;
  /** `summarize(...).income` for that period. */
  income: number;
}

/**
 * The periods a trend shows (§9.2): up to `count` periods ending at the shown one (or the current
 * one, if a future period is shown), starting no earlier than the first period with data.
 * `firstKey` null (no data at all) → none.
 */
export function trendKeys(shown: string, current: string, firstKey: string | null, count = 6): string[] {
  if (!firstKey) return [];
  const last = shown < current ? shown : current;
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const k = shiftPeriodKey(last, -i);
    if (k >= firstKey) keys.push(k);
  }
  return keys;
}

/** Each period's spent and income, from rows covering all of `keys` — through `summarize`, so they match Home. */
export function trendPoints(rows: readonly TransactionWithCategory[], currency: Currency, keys: readonly string[], startDay: number): TrendPoint[] {
  const buckets = new Map<string, TransactionWithCategory[]>(keys.map((k) => [k, []]));
  for (const r of rows) buckets.get(periodKey(new Date(r.occurred_at), startDay))?.push(r);
  return keys.map((key) => {
    const s = summarize(buckets.get(key)!, currency, { key, startDay });
    return { key, spent: s.spent, income: s.income };
  });
}

/** A row of a day's list (0.7.0): a transaction, or a move between wallets. */
export type DayEntry = { kind: 'tx'; tx: TransactionWithCategory } | { kind: 'move'; move: Move };
export interface DayEntries extends DayGroup {
  entries: DayEntry[];
}

/**
 * The day groups with moves added on their days (a day with only moves gets its own group). The day's figures stay
 * the transactions' (a move isn't spending or income). Newest first, inside each day too. Pure.
 */
export function withMovesByDay(groups: readonly DayGroup[], moves: readonly Move[]): DayEntries[] {
  const days: DayEntries[] = groups.map((g) => ({ ...g, entries: g.items.map((tx): DayEntry => ({ kind: 'tx', tx })) }));
  for (const m of moves) {
    const date = startOfDay(new Date(m.occurred_at));
    const key = localDayKey(date);
    let day = days.find((d) => d.key === key);
    if (!day) {
      day = { key, date, items: [], spent: 0, income: 0, entries: [] };
      days.push(day);
    }
    day.entries.push({ kind: 'move', move: m });
  }
  const at = (e: DayEntry) => (e.kind === 'tx' ? e.tx.occurred_at : e.move.occurred_at);
  for (const day of days) day.entries.sort((a, b) => at(b).localeCompare(at(a)));
  return days.sort((a, b) => b.date.getTime() - a.date.getTime());
}
