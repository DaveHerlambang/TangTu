/**
 * Credit cards (0.15.0, docs/SPEC.md §4 "Kartu kredit"): the card's statement cycle, what is
 * owed, installments (cicilan) month by month, matching the printed statement, and what the card screen, the Tagihan
 * calendar and the paying wallet's "left" show. Pure (no React Native imports) so the tests run it under Node.
 *
 * Owner's decisions (2026-12-15 / 2026-12-18):
 * - A card is a wallet that can go negative; its debt shows as "Utang Rp X". Paying it is a move (never spending).
 * - The statement (tanggal rekening) is a day of the month; the due date is a number of days after it (the owner's
 *   bank: the 20th + 16 days → 6 Oct, 5 Nov, 6 Dec), not a fixed day of the month.
 * - A1: an installment counts in Spent month by month (each month's part), like the bank bills it.
 * - B1: "match the statement": the owner types the printed total; a difference that is money (exchange rate, fees)
 *   is recorded, one that is only timing (a charge the bank posted after the cut-off) is not.
 *
 * Day keys are calendar days in the user's own time, "YYYY-MM-DD" (as in `bills.ts`).
 */
import type { Bill, CardStatement, Move, Transaction, Wallet } from '@/types/models';
import { dueAmount, dueDays, splitDay } from '@/utils/bills';
import { localDayKey } from '@/utils/format';

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const dayNumber = (key: string) => {
  const [y, m, d] = splitDay(key);
  return Math.round(Date.UTC(y, m, d) / DAY_MS);
};
const fromDayNumber = (n: number) => {
  const d = new Date(n * DAY_MS);
  return keyOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
export const addDays = (key: string, days: number): string => fromDayNumber(dayNumber(key) + days);

export interface CardTerms {
  /** 1–31: the day the statement is printed; in a shorter month its last day. */
  statementDay: number;
  /** Days from the statement to the due date (for example 16). */
  dueAfterDays: number;
}

/** The statement day in month `m` (0-based) of year `y`. */
export const statementIn = (terms: CardTerms, y: number, m: number): string => keyOf(y, m, Math.min(terms.statementDay, daysIn(y, m)));

export interface Cycle {
  /** First day it collects charges: the day after the previous statement. */
  opens: string;
  /** The statement day: charges up to and including it are on this statement. */
  closes: string;
  /** When it must be paid. */
  due: string;
}

/** The cycle a day's charge falls in (by the day TangTu has, not the bank's posting day). */
export function cycleFor(terms: CardTerms, day: string): Cycle {
  const [y, m] = splitDay(day);
  let closes = statementIn(terms, y, m);
  if (day > closes) closes = statementIn(terms, m === 11 ? y + 1 : y, (m + 1) % 12);
  const [cy, cm] = splitDay(closes);
  const prev = statementIn(terms, cm === 0 ? cy - 1 : cy, (cm + 11) % 12);
  return { opens: addDays(prev, 1), closes, due: addDays(closes, terms.dueAfterDays) };
}

/** Something that changes what is owed on the card. Amounts are whole rupiah > 0; the kind gives the sign. */
export type CardEvent =
  /** An expense paid with the card (one-off, a bill recorded on it, an installment's part, a fee), or its old debt. */
  | { kind: 'charge'; day: string; amount: number; label: string; opening?: true }
  /** Money back on the card (a refund, a cancelled charge). */
  | { kind: 'refund'; day: string; amount: number; label: string }
  /** A move from a wallet to the card. Never spending. */
  | { kind: 'payment'; day: string; amount: number; label: string };

const signed = (e: CardEvent) => (e.kind === 'charge' ? e.amount : -e.amount);

/** What is owed at the end of `day` (> 0 = debt, "Utang Rp X"; < 0 = the card holds money). */
export const owedOn = (events: readonly CardEvent[], day: string): number => events.reduce((sum, e) => (e.day <= day ? sum + signed(e) : sum), 0);

export interface Statement extends Cycle {
  /** Owed at the previous statement. */
  previous: number;
  charges: number;
  refunds: number;
  payments: number;
  /** Owed at the statement day: the bank's "tagihan baru". */
  total: number;
  /** What is still to pay of `total` today: total − payments made since the statement (never below 0). */
  leftToPay: (today: string, events: readonly CardEvent[]) => number;
}

/** The statement printed on `closes` (a statement day). */
export function statement(terms: CardTerms, events: readonly CardEvent[], closes: string): Statement {
  const cycle = cycleFor(terms, closes);
  const inCycle = events.filter((e) => e.day >= cycle.opens && e.day <= cycle.closes);
  const sum = (kind: CardEvent['kind']) => inCycle.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0);
  const previous = owedOn(events, addDays(cycle.opens, -1));
  const total = owedOn(events, cycle.closes);
  return {
    ...cycle,
    previous,
    charges: sum('charge'),
    refunds: sum('refund'),
    payments: sum('payment'),
    total,
    leftToPay: (today, all) => {
      const paidSince = all.filter((e) => e.kind === 'payment' && e.day > cycle.closes && e.day <= today).reduce((s, e) => s + e.amount, 0);
      return Math.max(0, total - paidSince);
    },
  };
}

/**
 * A1: an installment's parts, month by month from the first one. Equal parts in whole rupiah; the remainder of the
 * division goes on the first part (an assumption: a statement's lines would say what the bank does).
 */
export function installmentParts(total: number, months: number, firstDay: string): { day: string; amount: number }[] {
  if (!Number.isInteger(total) || total <= 0 || !Number.isInteger(months) || months < 1) throw new Error('bad installment');
  const part = Math.floor(total / months);
  const [y, m, d] = splitDay(firstDay);
  return Array.from({ length: months }, (_, i) => {
    const mm = m + i;
    const yy = y + Math.floor(mm / 12);
    const mi = mm % 12;
    return { day: keyOf(yy, mi, Math.min(d, daysIn(yy, mi))), amount: i === 0 ? part + (total - part * months) : part };
  });
}

/** What is left of an installment after `day`: the parts not charged yet (shown on the card, not owed yet). */
export const installmentLeft = (parts: readonly { day: string; amount: number }[], day: string): number =>
  parts.filter((p) => p.day > day).reduce((s, p) => s + p.amount, 0);

export interface StatementMatch {
  /** printed − TangTu's total. */
  difference: number;
  /** Charges near the cut-off that explain the difference by timing: the bank has them on the next statement. */
  timing: CardEvent[];
  /** What is left once timing is taken out: money to record (> 0 an expense, < 0 money back). 0 = it matches. */
  money: number;
}

/**
 * B1: compare the printed total with TangTu's. A charge in the last `lagDays` days of the cycle that the bank
 * hasn't posted yet makes TangTu's total higher by exactly that charge; it is not money, so it is offered as
 * "on the next statement" instead of a transaction. The rest is money (exchange rate, a fee, interest).
 * Picks the subset of late charges that brings the difference nearest to 0 (there are only a few).
 */
export function matchStatement(terms: CardTerms, events: readonly CardEvent[], closes: string, printed: number, lagDays = 3): StatementMatch {
  const ours = statement(terms, events, closes).total;
  const difference = printed - ours;
  const late = events.filter((e) => e.kind === 'charge' && e.day <= closes && e.day > addDays(closes, -lagDays));
  let best: { pick: CardEvent[]; rest: number } = { pick: [], rest: difference };
  const n = Math.min(late.length, 10);
  for (let mask = 1; mask < 1 << n; mask++) {
    const pick = late.filter((_, i) => mask & (1 << i));
    const rest = difference + pick.reduce((s, e) => s + e.amount, 0);
    // A timing explanation must leave only a small money difference (a rate drift), never a bigger one.
    if (Math.abs(rest) < Math.abs(best.rest)) best = { pick, rest };
  }
  return { difference, timing: best.pick, money: best.rest };
}

// ---------------------------------------------------------------------------------------------------------
// The app's card: from its rows to what the screens show.

/** A card's terms; a wallet without them gets the 1st and 1 day (never shown: only cards are asked). */
export const cardTerms = (card: Pick<Wallet, 'statement_day' | 'due_after_days'>): CardTerms => ({
  statementDay: card.statement_day ?? 1,
  dueAfterDays: card.due_after_days ?? 1,
});

/** The latest statement day on or before `day`. */
export function closeOnOrBefore(terms: CardTerms, day: string): string {
  const [y, m] = splitDay(day);
  const here = statementIn(terms, y, m);
  return here <= day ? here : statementIn(terms, m === 0 ? y - 1 : y, (m + 11) % 12);
}

/** The statement day before `closes`. */
export const previousClose = (terms: CardTerms, closes: string): string => closeOnOrBefore(terms, addDays(cycleFor(terms, closes).opens, -1));

/** The statement day after `closes`. */
export const nextClose = (terms: CardTerms, closes: string): string => cycleFor(terms, addDays(closes, 1)).closes;

/**
 * The day the old debt counts from (owner 2026-12-15, "utang lama"): the latest statement day on or before the day
 * the card was added. What the owner types is what that statement left unpaid, so it is "to pay" until it is paid.
 */
export const openingDay = (card: Pick<Wallet, 'statement_day' | 'due_after_days' | 'created_at'>): string =>
  closeOnOrBefore(cardTerms(card), localDayKey(new Date(card.created_at)));

/** Everything the card's figures come from. */
export interface CardData {
  card: Wallet;
  /** Every transaction on the card. */
  transactions: readonly Pick<Transaction, 'kind' | 'amount' | 'occurred_at' | 'note' | 'refund'>[];
  /** Every move into the card (payments). */
  moves: readonly Pick<Move, 'amount' | 'occurred_at' | 'note' | 'to_wallet_id'>[];
  /** Expenses from other wallets that paid the card's old debt. */
  oldDebtPayments: readonly Pick<Transaction, 'amount' | 'occurred_at'>[];
  /** Matched statements, any order. */
  statements: readonly Pick<CardStatement, 'closes' | 'printed'>[];
  /** Bills paid with the card (recorded by themselves). */
  bills: readonly Bill[];
}

const dayOf = (isoAt: string) => localDayKey(new Date(isoAt));

/**
 * The card's rows as events: spending is a charge, a refund or income on the card is money back, a move into it or
 * an expense that paid its old debt is a payment, and the old debt is a charge on its statement day.
 */
export function cardEvents(data: Pick<CardData, 'card' | 'transactions' | 'moves' | 'oldDebtPayments'>): CardEvent[] {
  const events: CardEvent[] = [];
  if (data.card.opening_debt > 0)
    events.push({ kind: 'charge', day: openingDay(data.card), amount: data.card.opening_debt, label: '', opening: true });
  for (const t of data.transactions) {
    const kind = t.kind === 'EXPENSE' && !t.refund ? 'charge' : 'refund';
    events.push({ kind, day: dayOf(t.occurred_at), amount: t.amount, label: t.note });
  }
  for (const m of data.moves) {
    if (m.to_wallet_id === data.card.id) events.push({ kind: 'payment', day: dayOf(m.occurred_at), amount: m.amount, label: m.note });
  }
  for (const p of data.oldDebtPayments) events.push({ kind: 'payment', day: dayOf(p.occurred_at), amount: p.amount, label: '' });
  return events;
}

/** What is left of the old debt: what the card owed when it was added minus what paid it (never below 0). */
export const oldDebtLeft = (card: Pick<Wallet, 'opening_debt'>, oldDebtPayments: readonly Pick<Transaction, 'amount'>[]): number =>
  Math.max(0, card.opening_debt - oldDebtPayments.reduce((s, p) => s + p.amount, 0));

/**
 * What the card owes, from its balance (`wallet_balances`: spending minus refunds minus payments, below zero when it
 * owes) and its old debt not paid yet. > 0: "Utang Rp X"; < 0: the card holds money.
 */
export const owedFromBalance = (balance: number, oldDebt: number): number => oldDebt - balance;

/** A statement as the card screen and the calendar show it. */
export interface StatementView {
  closes: string;
  due: string;
  /** The bank's printed total when matched, else TangTu's. */
  total: number;
  /** TangTu's total, whatever was printed. */
  ours: number;
  /** The printed total, or null when it isn't matched. */
  printed: number | null;
  /** What is still to pay of it today (never below 0). */
  leftToPay: number;
}

/** The statement printed on `closes`, as of `today`. */
export function statementView(
  terms: CardTerms,
  events: readonly CardEvent[],
  statements: CardData['statements'],
  closes: string,
  today: string,
): StatementView {
  const ours = owedOn(events, closes);
  const printed = statements.find((s) => s.closes === closes)?.printed ?? null;
  const total = printed ?? ours;
  const paidSince = events.filter((e) => e.kind === 'payment' && e.day > closes && e.day <= today).reduce((s, e) => s + e.amount, 0);
  return { closes, due: addDays(closes, terms.dueAfterDays), total, ours, printed, leftToPay: Math.max(0, total - paidSince) };
}

/** An installment as the card screen shows it ("7 of 12", what is left, when it ends). */
export interface InstallmentView {
  bill: Bill;
  /** A month's part. */
  perMonth: number;
  /** Parts charged so far (on or before today). */
  done: number;
  months: number;
  /** What is still to come after today. */
  left: number;
  /** The last part's day. */
  ends: string;
}

export function installmentView(bill: Bill, today: string): InstallmentView | null {
  if (!bill.installment_total || !bill.installment_months) return null;
  const parts = installmentParts(bill.installment_total, bill.installment_months, bill.first_due);
  return {
    bill,
    perMonth: bill.amount,
    done: parts.filter((p) => p.day <= today).length,
    months: parts.length,
    left: installmentLeft(parts, today),
    ends: parts[parts.length - 1].day,
  };
}

/** Everything the card screen shows (option B, owner 2026-12-22). */
export interface CardView {
  /** What the card owes now (> 0), or what it holds (< 0). */
  owed: number;
  oldDebtLeft: number;
  /** The limit, or null. */
  limit: number | null;
  /** owed ÷ limit, 0–1 (more than 1 is shown full), or null without a limit. */
  limitShare: number | null;
  /** What is owed beyond the limit (0 when within it). */
  overLimit: number;
  /** The latest statement (on or before today; for a new card, the one its old debt is on). */
  statement: StatementView;
  /** The cycle running today: spent so far (charges minus refunds), card bills still to come in it, both together. */
  cycle: Cycle & { spent: number; billsToCome: number; estimate: number };
  installments: InstallmentView[];
}

export function cardView(data: CardData, today: string): CardView {
  const terms = cardTerms(data.card);
  const events = cardEvents(data);
  const owed = owedOn(events, today);
  const statement = statementView(terms, events, data.statements, closeOnOrBefore(terms, today), today);
  const cycle = cycleFor(terms, today);
  // The old debt isn't this cycle's spending.
  const spent = events
    .filter((e) => e.day >= cycle.opens && e.day <= today && e.kind !== 'payment' && !(e.kind === 'charge' && e.opening))
    .reduce((s, e) => s + (e.kind === 'charge' ? e.amount : -e.amount), 0);
  const tomorrow = addDays(today, 1);
  let billsToCome = 0;
  for (const bill of data.bills) {
    const from = bill.recorded_through && bill.recorded_through >= tomorrow ? addDays(bill.recorded_through, 1) : tomorrow;
    for (const day of dueDays(bill, from, cycle.closes)) billsToCome += dueAmount(bill, day);
  }
  const limit = data.card.card_limit;
  return {
    owed,
    oldDebtLeft: oldDebtLeft(data.card, data.oldDebtPayments),
    limit,
    limitShare: limit ? Math.max(0, owed) / limit : null,
    overLimit: limit ? Math.max(0, owed - limit) : 0,
    statement,
    cycle: { ...cycle, spent, billsToCome, estimate: spent + billsToCome },
    installments: data.bills.map((b) => installmentView(b, today)).filter((v): v is InstallmentView => v !== null),
  };
}

/** A card's statements due from `from` to `to` (day keys): "Pay the card" on the Tagihan calendar. */
export function cardDuesBetween(data: CardData, from: string, to: string, today: string): StatementView[] {
  const terms = cardTerms(data.card);
  const events = cardEvents(data);
  const first = openingDay(data.card);
  const out: StatementView[] = [];
  // Statements whose due day falls in the range: printed from `from − dueAfterDays` on.
  for (
    let closes = closeOnOrBefore(terms, addDays(from, -terms.dueAfterDays));
    addDays(closes, terms.dueAfterDays) <= to;
    closes = nextClose(terms, closes)
  ) {
    const due = addDays(closes, terms.dueAfterDays);
    if (due < from || closes < first || closes > today) continue;
    const view = statementView(terms, events, data.statements, closes, today);
    if (view.total > 0) out.push(view);
  }
  return out;
}

/**
 * Paying the card (owner 2026-12-15): the part that pays the old debt is spending (an expense from the paying wallet
 * that names the card), the rest a move. Pure.
 */
export function splitCardPayment(amount: number, oldDebt: number): { oldDebt: number; move: number } {
  const part = Math.min(Math.max(0, oldDebt), amount);
  return { oldDebt: part, move: amount - part };
}

/** Which statement a purchase on `day` goes on, and when it is due ("On the 20 Dec statement, due 5 Jan"). */
export const statementFor = (card: Pick<Wallet, 'statement_day' | 'due_after_days'>, day: string): Cycle => cycleFor(cardTerms(card), day);

/**
 * What the cards' statements still take from the paying wallet's "left" in a period (owner 2026-12-18): what is left
 * to pay of every statement due in it, late ones included. Only in that wallet's own view: in All wallets the card's
 * spending is already counted. A period that is over is history: nothing.
 */
export function cardsStillDue(cards: readonly CardData[], period: { from: string; to: string }, today: string): number {
  if (period.to < today) return 0;
  return cards.reduce((sum, data) => sum + cardDuesBetween(data, period.from, period.to, today).reduce((s, v) => s + v.leftToPay, 0), 0);
}
