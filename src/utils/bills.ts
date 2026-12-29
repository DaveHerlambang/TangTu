/**
 * Bills (0.14.0, docs/SPEC.md §4 "Tagihan"): when each bill is due, which due days are paid, and what is still to pay
 * in a period (the part of "left" that bills take, §3). Pure (no React Native imports) so the tests run it under Node.
 *
 * Due days are calendar days in the user's own time ("YYYY-MM-DD"), worked out from the first one:
 * - weekly / every two weeks: every 7 / 14 days from it;
 * - monthly: on its day of the month; in a shorter month on the month's last day (owner, 2026-12-15);
 * - yearly: on its day and month; 29 February falls on the 28th in other years.
 * Nothing is due before the first day or after the day the bill ended.
 */
import type { Bill, BillFrequency, BillPayment, Id } from '@/types/models';
import { localDayKey, periodLastDay, periodStart } from '@/utils/format';

export const BILL_NAME_MAX = 60;
export const BILL_FREQUENCIES: readonly BillFrequency[] = ['weekly', 'biweekly', 'monthly', 'yearly'];
export const isBillFrequency = (v: unknown): v is BillFrequency => typeof v === 'string' && (BILL_FREQUENCIES as readonly string[]).includes(v);

const DAY_MS = 86_400_000;
const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** [year, monthIndex, day] of a day key. */
export function splitDay(key: string): [number, number, number] {
  const m = DAY_KEY.exec(key);
  if (!m) throw new Error(`not a day: ${key}`);
  return [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
}

/** Whole days from `a` to `b` (day keys), without daylight-saving surprises. */
const dayNumber = (key: string) => {
  const [y, m, d] = splitDay(key);
  return Math.round(Date.UTC(y, m, d) / DAY_MS);
};
const fromDayNumber = (n: number) => {
  const d = new Date(n * DAY_MS);
  return keyOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

/** 00:00 local on a day key. */
export const dayDate = (key: string): Date => {
  const [y, m, d] = splitDay(key);
  return new Date(y, m, d);
};

/** The last day anything is due: the day it ended, or null while it runs. */
export const lastDueDay = (bill: Pick<Bill, 'ended_at'>): string | null => (bill.ended_at ? localDayKey(new Date(bill.ended_at)) : null);

/** Every day `bill` is due from `from` to `to` (day keys, both included), oldest first. */
export function dueDays(bill: Pick<Bill, 'frequency' | 'first_due' | 'month_day' | 'ended_at'>, from: string, to: string): string[] {
  const end = lastDueDay(bill);
  const lo = from > bill.first_due ? from : bill.first_due;
  const hi = end !== null && end < to ? end : to;
  if (lo > hi) return [];
  const out: string[] = [];
  const [fy, fm, fd] = splitDay(bill.first_due);
  if (bill.frequency === 'weekly' || bill.frequency === 'biweekly') {
    const step = bill.frequency === 'weekly' ? 7 : 14;
    const first = dayNumber(bill.first_due);
    const start = dayNumber(lo);
    let n = first + Math.ceil((start - first) / step) * step;
    for (const last = dayNumber(hi); n <= last; n += step) out.push(fromDayNumber(n));
    return out;
  }
  const [ly, lm] = splitDay(lo);
  const [hy, hm] = splitDay(hi);
  if (bill.frequency === 'monthly') {
    const day = bill.month_day ?? fd;
    const months = (hy - ly) * 12 + (hm - lm);
    for (let i = 0; i <= months; i++) {
      const y = ly + Math.floor((lm + i) / 12);
      const m = (lm + i) % 12;
      const key = keyOf(y, m, Math.min(day, daysIn(y, m)));
      if (key >= lo && key <= hi) out.push(key);
    }
    return out;
  }
  for (let y = ly; y <= hy; y++) {
    const key = keyOf(y, fm, Math.min(fd, daysIn(y, fm)));
    if (key >= lo && key <= hi && y >= fy) out.push(key);
  }
  return out;
}

/** The first day on or after `from` that `bill` is due, or null when nothing is due any more. */
export function nextDueDay(bill: Pick<Bill, 'frequency' | 'first_due' | 'month_day' | 'ended_at'>, from: string): string | null {
  const [y] = splitDay(from);
  // A yearly bill is due within the next year and a day; every other kind sooner.
  return dueDays(bill, from, keyOf(y + 1, 11, 31))[0] ?? null;
}

/** The first due day on or after `today` for a monthly bill on `day`: when a share starts showing as a bill. */
export function firstMonthlyDue(day: number, today: string): string {
  const [y, m, d] = splitDay(today);
  if (d <= Math.min(day, daysIn(y, m))) return keyOf(y, m, Math.min(day, daysIn(y, m)));
  const [ny, nm] = m === 11 ? [y + 1, 0] : [y, m + 1];
  return keyOf(ny, nm, Math.min(day, daysIn(ny, nm)));
}

export type DueState = 'paid' | 'late' | 'today' | 'tomorrow' | 'later';

/** One due day of one bill, with its payment if there is one. */
export interface Due {
  bill: Bill;
  /** "YYYY-MM-DD". */
  day: string;
  payment: BillPayment | null;
  state: DueState;
}

const stateOf = (day: string, paid: boolean, today: string): DueState => {
  if (paid) return 'paid';
  if (day < today) return 'late';
  if (day === today) return 'today';
  return dayNumber(day) - dayNumber(today) === 1 ? 'tomorrow' : 'later';
};

/** "billId|day" → its payment (the newest when a day was paid twice). */
export function paymentIndex(payments: readonly BillPayment[]): Map<string, BillPayment> {
  const map = new Map<string, BillPayment>();
  for (const p of payments) {
    const key = `${p.bill_id}|${p.bill_due}`;
    const had = map.get(key);
    if (!had || had.occurred_at < p.occurred_at) map.set(key, p);
  }
  return map;
}

/**
 * Every due day of `bills` from `from` to `to`, by day then unpaid first, then by name. The calendar and the day
 * list both read it.
 */
export function duesBetween(bills: readonly Bill[], payments: readonly BillPayment[], from: string, to: string, today: string): Due[] {
  const paid = paymentIndex(payments);
  const out: Due[] = [];
  for (const bill of bills) {
    for (const day of dueDays(bill, from, to)) {
      const payment = paid.get(`${bill.id}|${day}`) ?? null;
      out.push({ bill, day, payment, state: stateOf(day, payment !== null, today) });
    }
  }
  return out.sort(
    (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0) || Number(a.payment !== null) - Number(b.payment !== null) || a.bill.name.localeCompare(b.bill.name),
  );
}

/** The first and last day of a period as day keys. */
export const periodDays = (key: string, startDay: number): { from: string; to: string } => ({
  from: localDayKey(periodStart(key, startDay)),
  to: localDayKey(periodLastDay(key, startDay)),
});

/** What a period's bills come to: everything due in it, what's paid, and what's still to pay. */
export interface BillTotals {
  total: number;
  paid: number;
  unpaid: number;
  /** Due days still unpaid (late ones included). */
  open: number;
}

/**
 * What one due day costs: the bill's amount, except an installment's first part, which also takes the remainder of
 * the division (0.15.0, `installmentParts` in `@/utils/creditCard`).
 */
export function dueAmount(bill: Pick<Bill, 'amount' | 'first_due' | 'installment_total' | 'installment_months'>, day: string): number {
  const total = bill.installment_total ?? null;
  const months = bill.installment_months ?? null;
  if (total === null || months === null || day !== bill.first_due) return bill.amount;
  return total - Math.floor(total / months) * (months - 1);
}

export function billTotals(dues: readonly Due[]): BillTotals {
  const t: BillTotals = { total: 0, paid: 0, unpaid: 0, open: 0 };
  for (const d of dues) {
    const amount = dueAmount(d.bill, d.day);
    t.total += amount;
    if (d.payment) t.paid += amount;
    else {
      t.unpaid += amount;
      t.open += 1;
    }
  }
  return t;
}

/**
 * A card bill's due days not recorded yet, up to `today` (0.15.0): after its recorded-through day (or from its first
 * day), oldest first, each with what it costs. The database skips any of them recorded meanwhile.
 */
export function unrecordedDues(bill: Bill, today: string): { day: string; amount: number }[] {
  const from = bill.recorded_through ? nextDay(bill.recorded_through) : bill.first_due;
  return dueDays(bill, from, today).map((day) => ({ day, amount: dueAmount(bill, day) }));
}

/** The day after a day key. */
export const nextDay = (key: string): string => fromDayNumber(dayNumber(key) + 1);

/**
 * What the bills still take from "left" in period `key` (owner, 2026-12-15: unpaid bills lower "left"): every unpaid
 * due day in the period, late ones included. A period that is over is history, so nothing (its "left" is what
 * happened). With `walletId`, only bills paid from that wallet (a bill without one counts for the main wallet).
 */
export function billsStillDue(
  bills: readonly Bill[],
  payments: readonly BillPayment[],
  period: { key: string; startDay: number },
  today: string,
  wallet: { walletId: Id | null; mainId: Id | null } = { walletId: null, mainId: null },
): number {
  const { from, to } = periodDays(period.key, period.startDay);
  if (to < today) return 0;
  const shown =
    wallet.walletId === null ? bills : bills.filter((b) => (b.wallet_id ?? wallet.mainId) === wallet.walletId);
  return billTotals(duesBetween(shown, payments, from, to, today)).unpaid;
}

/** The note a payment gets: the bill's name. */
export const billPaymentNote = (bill: Pick<Bill, 'name'>): string => bill.name;
