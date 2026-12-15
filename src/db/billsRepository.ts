/**
 * All data access for bills — Tagihan (0.14.0, §3, §4): `bills` and their payments (expense transactions linked to
 * a bill and a due day). Row level security keeps every call to the signed-in account's rows; the schema checks
 * every rule here again (supabase/migrations/…_bills.sql).
 *
 * When a bill is due is not stored: `@/utils/bills` works it out from the first due day and the frequency. A shared
 * subscription shown as a bill takes its name, logo, price, billing day and end from the share (read here).
 */
import type { Database } from '@/db/database.types';
import { fetchAll, iso, isConnectionFailure, isId, isoOrNull, isSignedOutFailure, must, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { createTransaction } from '@/db/transactionsRepository';
import type { Bill, BillFrequency, BillPayment, Id } from '@/types/models';
import { BILL_NAME_MAX, isBillFrequency } from '@/utils/bills';
import { cleanName } from '@/utils/shares';

type BillRow = Database['public']['Tables']['bills']['Row'];
type ShareBits = { name: string; logo: string | null; price: number; billing_day: number; ended_at: string | null };
type ReadRow = Omit<BillRow, 'user_id' | 'category_kind'> & { share: ShareBits | null };

/** The largest amount the schema takes (15 digits). */
export const BILL_AMOUNT_MAX = 999_999_999_999_999;

const BILL_COLUMNS = 'id, share_id, name, logo, amount, frequency, first_due, wallet_id, category_id, ended_at, created_at';
const READ_COLUMNS = `${BILL_COLUMNS}, share:shares!bills_share_fkey(name, logo, price, billing_day, ended_at)`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A readable error. The table or column missing (PGRST205 / PGRST204 / PGRST202, or Postgres' 42P01 / 42703 /
 * 42883) means the database hasn't had the 0.14.0 migration yet: `bill.notReady`.
 */
function fail(error: { message: string; code?: string }, status?: number): Error {
  if (isConnectionFailure(error, status)) return new DomainError('connection');
  if (isSignedOutFailure(error, status)) return new DomainError('auth.signedOut');
  if (error.code && ['PGRST205', 'PGRST204', 'PGRST202', 'PGRST200', '42P01', '42703', '42883'].includes(error.code)) return new DomainError('bill.notReady');
  return Object.assign(new Error(error.message), { code: error.code });
}

function ok<T>(result: { data: T; error: { message: string; code?: string } | null; status?: number }): T {
  if (result.error) throw fail(result.error, result.status);
  return result.data;
}

/** A row as the app uses it; a share's bill takes the share's name, logo, price, billing day and end. */
function toBill(r: ReadRow): Bill | null {
  if (r.share_id) {
    if (!r.share) return null;
    return {
      id: r.id,
      share_id: r.share_id,
      name: r.share.name,
      logo: r.share.logo,
      amount: Number(r.share.price),
      frequency: 'monthly',
      first_due: r.first_due,
      month_day: r.share.billing_day,
      wallet_id: r.wallet_id,
      category_id: r.category_id,
      ended_at: isoOrNull(r.share.ended_at),
      created_at: iso(r.created_at),
    };
  }
  if (r.name === null || r.amount === null || !isBillFrequency(r.frequency)) return null;
  return {
    id: r.id,
    share_id: null,
    name: r.name,
    logo: r.logo,
    amount: Number(r.amount),
    frequency: r.frequency,
    first_due: r.first_due,
    month_day: null,
    wallet_id: r.wallet_id,
    category_id: r.category_id,
    ended_at: isoOrNull(r.ended_at),
    created_at: iso(r.created_at),
  };
}

/** Every bill, oldest first. */
export async function listBills(db: Db): Promise<Bill[]> {
  const rows: ReadRow[] = [];
  for (let from = 0; ; from += 1000) {
    const page = ok(await db.from('bills').select(READ_COLUMNS).order('created_at').order('id').range(from, from + 999)) as unknown as ReadRow[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows.map(toBill).filter((b): b is Bill => b !== null);
}

export async function getBill(db: Db, id: Id): Promise<Bill | null> {
  if (!isId(id)) return null;
  const row = ok(await db.from('bills').select(READ_COLUMNS).eq('id', id).maybeSingle()) as unknown as ReadRow | null;
  return row ? toBill(row) : null;
}

/** The payments of every bill due from `from` to `to` (day keys, both included). */
export async function listBillPayments(db: Db, from: string, to: string): Promise<BillPayment[]> {
  const rows = await fetchAll((a, b) =>
    db
      .from('transactions')
      .select('id, bill_id, bill_due, amount, occurred_at')
      .not('bill_id', 'is', null)
      .gte('bill_due', from)
      .lte('bill_due', to)
      .order('bill_due')
      .order('id')
      .range(a, b),
  ).catch((e: unknown) => {
    const code = (e as { code?: string }).code;
    throw code ? fail({ message: (e as Error).message, code }) : e;
  });
  return rows
    .filter((r): r is typeof r & { bill_id: string; bill_due: string } => r.bill_id !== null && r.bill_due !== null)
    .map((r) => ({ id: r.id, bill_id: r.bill_id, bill_due: r.bill_due, amount: Number(r.amount), occurred_at: iso(r.occurred_at) }));
}

/** Whether a bill has any payment (then it is ended rather than deleted, so they keep pointing at it). */
export async function billHasPayments(db: Db, id: Id): Promise<boolean> {
  const row = must(await db.from('transactions').select('id').eq('bill_id', id).limit(1).maybeSingle());
  return row !== null;
}

export interface BillInput {
  name: string;
  /** A logo key (`@/brands/logos`), or null for the first letter. */
  logo: string | null;
  amount: number;
  frequency: BillFrequency;
  /** "YYYY-MM-DD". */
  firstDue: string;
  walletId: Id | null;
  categoryId: Id | null;
}

/** The rules the app checks before saving (the schema checks them again). Returns the cleaned name. */
export function cleanBill(input: BillInput): { name: string } {
  const name = cleanName(input.name, BILL_NAME_MAX);
  if (!name) throw new DomainError('bill.nameEmpty');
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > BILL_AMOUNT_MAX) throw new DomainError('bill.amount');
  if (!isBillFrequency(input.frequency)) throw new Error('bill frequency unknown');
  if (!DAY.test(input.firstDue)) throw new Error('bill first due day is not a day');
  return { name };
}

/** Saves a new bill (`id` null) or an edit of one of its own (a share's bill is changed from the share). */
export async function saveBill(db: Db, id: Id | null, input: BillInput): Promise<Id> {
  const { name } = cleanBill(input);
  const fields = {
    name,
    logo: input.logo,
    amount: input.amount,
    frequency: input.frequency,
    first_due: input.firstDue,
    wallet_id: input.walletId,
    category_id: input.categoryId,
  };
  if (id) {
    if (!isId(id)) throw new DomainError('bill.notFound');
    const row = ok(await db.from('bills').update(fields).eq('id', id).is('share_id', null).select('id').maybeSingle());
    if (!row) throw new DomainError('bill.notFound');
    return id;
  }
  const row = ok(await db.from('bills').insert(fields).select('id').single());
  if (!row) throw new Error('insert returned no row');
  return row.id;
}

/** A bill's own row, for Undo after a delete. */
export type BillSnapshot = Omit<BillRow, 'user_id' | 'category_kind'>;

/** Deletes a bill of its own and returns its row for Undo. (One with payments is ended instead.) */
export async function deleteBill(db: Db, id: Id): Promise<BillSnapshot> {
  if (!isId(id)) throw new DomainError('bill.notFound');
  const row = ok(await db.from('bills').delete().eq('id', id).is('share_id', null).select(BILL_COLUMNS).maybeSingle());
  if (!row) throw new DomainError('bill.notFound');
  return row;
}

/** Puts a deleted bill back exactly as it was (same id and date). */
export async function putBackBill(db: Db, row: BillSnapshot): Promise<void> {
  ok(await db.from('bills').insert(row));
}

/** Ends a bill of its own (`at`, ISO UTC) or starts it again (null): nothing is due after the day it ended. */
export async function setBillEnded(db: Db, id: Id, at: string | null): Promise<void> {
  if (!isId(id)) throw new DomainError('bill.notFound');
  ok(await db.from('bills').update({ ended_at: at }).eq('id', id).is('share_id', null));
}

export interface BillPaymentInput {
  bill: Pick<Bill, 'id'>;
  /** The due day it pays, "YYYY-MM-DD". */
  due: string;
  amount: number;
  walletId?: Id;
  categoryId: Id;
  note: string;
  /** ISO UTC. */
  occurredAt: string;
}

/**
 * Records a payment: one expense transaction linked to the bill and the due day. The wallet and category become
 * the bill's defaults for next time. Returns the transaction's id (Undo deletes it, and the day is open again).
 */
export async function recordBillPayment(db: Db, p: BillPaymentInput): Promise<Id> {
  if (!DAY.test(p.due)) throw new Error('bill due day is not a day');
  const id = await createTransaction(db, {
    kind: 'EXPENSE',
    amount: p.amount,
    currency: 'IDR',
    categoryId: p.categoryId,
    ...(p.walletId ? { walletId: p.walletId } : null),
    note: p.note,
    occurredAt: p.occurredAt,
    billId: p.bill.id,
    billDue: p.due,
  });
  // Remembering the choice is a convenience: the payment is saved either way.
  await db
    .from('bills')
    .update({ category_id: p.categoryId, ...(p.walletId ? { wallet_id: p.walletId } : null) })
    .eq('id', p.bill.id)
    .then(
      () => undefined,
      () => undefined,
    );
  return id;
}

/**
 * Every bill and the payments of the days due from `from` to `to`, for a screen that shows bills next to other
 * things (Home's "left"): a database without the 0.14.0 migration gives none rather than an error.
 */
export async function loadBillsBetween(db: Db, from: string, to: string): Promise<{ bills: Bill[]; payments: BillPayment[] }> {
  try {
    const [bills, payments] = await Promise.all([listBills(db), listBillPayments(db, from, to)]);
    return { bills, payments };
  } catch (e) {
    if (e instanceof DomainError && e.code === 'bill.notReady') return { bills: [], payments: [] };
    throw e;
  }
}

/** Whether the database has bills (the 0.14.0 migration): the share editor offers "Show in Bills" only then. */
export async function billsReady(db: Db): Promise<boolean> {
  const { error, status } = await db.from('bills').select('id').limit(1);
  if (!error) return true;
  const e = fail(error, status);
  if (e instanceof DomainError && e.code === 'bill.notReady') return false;
  throw e;
}
