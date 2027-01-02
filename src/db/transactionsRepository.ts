/**
 * All data access for `transactions` (§3), over Supabase since 0.5.0. Totals are not computed here but by
 * `summarize` (`@/utils/summary`), the one function every screen uses, over the rows these return.
 */
import { CATEGORY_COLUMNS, getCategory, toCategory, type CategoryRow } from '@/db/categoriesRepository';
import type { Database } from '@/db/database.types';
import { fetchAll, iso, isId, must, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { assertExactTotal } from '@/db/moneyRepository';
import type { Category, CategoryKind, Id, Transaction, TransactionWithCategory } from '@/types/models';
import { DEFAULT_CURRENCY, isCurrency, type Currency } from '@/utils/money';

export interface TransactionInput {
  kind: CategoryKind;
  amount: number;
  currency: Currency;
  categoryId: Id;
  /** The wallet (0.7.0). Absent: the database puts it in the main wallet. */
  walletId?: Id;
  note: string;
  /** ISO UTC. */
  occurredAt: string;
  /**
   * A shared-subscription payment (0.11.0, §4): the member who paid and how many of their months it settles.
   * Only on create; an edit keeps the link (or drops it when the transaction becomes an expense).
   */
  shareMemberId?: Id;
  shareMonths?: number;
  /** A bill's payment (0.14.0, §4): the bill and the due day ("YYYY-MM-DD") it pays. Only on create, like a share's. */
  billId?: Id;
  billDue?: string;
  /** Money back (0.15.0): an expense that counts as minus. Absent: false; an edit sets it again. */
  refund?: boolean;
  /** An expense that pays a card's old debt (0.15.0): the card. Only on create. */
  oldDebtCardId?: Id;
}

export const NOTE_MAX_LENGTH = 200;

type TransactionRow = Database['public']['Tables']['transactions']['Row'];
type TransactionRead = Omit<TransactionRow, 'user_id' | 'old_debt_card_kind'>;
type JoinedRow = TransactionRead & { category: Omit<CategoryRow, 'user_id'> | null };

export const toTransaction = (r: TransactionRead): Transaction => ({
  id: r.id,
  kind: r.kind === 'INCOME' ? 'INCOME' : 'EXPENSE',
  amount: Number(r.amount),
  // A currency this version doesn't know (e.g. from a newer backup) can't be formatted; show it as the default.
  currency: isCurrency(r.currency) ? r.currency : DEFAULT_CURRENCY,
  category_id: r.category_id,
  wallet_id: r.wallet_id,
  note: r.note,
  occurred_at: iso(r.occurred_at),
  created_at: iso(r.created_at),
  updated_at: iso(r.updated_at),
  share_member_id: r.share_member_id ?? null,
  share_months: r.share_months ?? null,
  bill_id: r.bill_id ?? null,
  bill_due: r.bill_due ?? null,
  refund: r.refund === true,
  old_debt_card_id: r.old_debt_card_id ?? null,
});

const toJoined = (r: JoinedRow): TransactionWithCategory | null => (r.category ? { ...toTransaction(r), category: toCategory(r.category) } : null);
const joined = (rows: readonly JoinedRow[]) => rows.map(toJoined).filter((r): r is TransactionWithCategory => r !== null);

export const T_COLUMNS =
  'id, kind, amount, currency, category_id, wallet_id, note, occurred_at, created_at, updated_at, share_member_id, share_months, bill_id, bill_due, refund, old_debt_card_id';
/** A transaction with its category embedded (through the one foreign key between them). */
const JOINED = `${T_COLUMNS}, category:categories!transactions_category_fkey(${CATEGORY_COLUMNS})`;

/**
 * The rules the app checks before writing (the schema checks them again): a whole amount above zero, a known
 * currency, a category of the same kind (the sign comes from `kind`). Returns the cleaned note.
 */
export function cleanTransaction(input: TransactionInput, category: Pick<Category, 'kind'> | null): { note: string } {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new DomainError('transaction.amount');
  if (!isCurrency(input.currency)) throw new DomainError('transaction.amount');
  if (!category || category.kind !== input.kind) throw new DomainError('transaction.category');
  return { note: input.note.trim().replace(/\s+/g, ' ').slice(0, NOTE_MAX_LENGTH) };
}

export async function createTransaction(db: Db, input: TransactionInput): Promise<Id> {
  const { note } = cleanTransaction(input, await getCategory(db, input.categoryId));
  const share = input.shareMemberId !== undefined;
  if (share && (input.kind !== 'INCOME' || !isId(input.shareMemberId) || !Number.isSafeInteger(input.shareMonths) || (input.shareMonths ?? 0) < 1)) {
    throw new DomainError('share.months');
  }
  const bill = input.billId !== undefined;
  if (bill && (input.kind !== 'EXPENSE' || !isId(input.billId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.billDue ?? ''))) {
    throw new DomainError('bill.notFound');
  }
  const refund = input.kind === 'EXPENSE' && input.refund === true;
  const oldDebt = input.oldDebtCardId !== undefined;
  if (oldDebt && (input.kind !== 'EXPENSE' || refund || bill || !isId(input.oldDebtCardId))) throw new DomainError('transaction.category');
  await assertExactTotal(db, input.amount);
  const now = new Date().toISOString();
  const row = must(
    await db
      .from('transactions')
      .insert({
        kind: input.kind,
        amount: input.amount,
        currency: input.currency,
        category_id: input.categoryId,
        ...(input.walletId ? { wallet_id: input.walletId } : null),
        ...(share ? { share_member_id: input.shareMemberId, share_months: input.shareMonths } : null),
        ...(bill ? { bill_id: input.billId, bill_due: input.billDue } : null),
        ...(refund ? { refund } : null),
        ...(oldDebt ? { old_debt_card_id: input.oldDebtCardId } : null),
        note,
        occurred_at: input.occurredAt,
        created_at: now,
        updated_at: now,
      })
      .select('id')
      .single(),
  );
  if (!row) throw new Error('insert returned no row');
  return row.id;
}

/**
 * What "Again" writes (§5): the same kind, amount, currency, category and wallet, now, without the note. Money back
 * stays money back. What the original paid (a share's months, a bill's day, a card's old debt) was paid once, so those
 * links are not copied. An archived wallet takes nothing new: the copy goes to the main wallet (no `walletId`).
 */
export function repeatInput(r: Transaction, walletArchived: boolean, now: Date = new Date()): TransactionInput {
  return {
    kind: r.kind,
    amount: r.amount,
    currency: r.currency,
    categoryId: r.category_id,
    ...(walletArchived ? null : { walletId: r.wallet_id }),
    note: '',
    occurredAt: now.toISOString(),
    refund: r.refund,
  };
}

export async function updateTransaction(db: Db, id: Id, input: TransactionInput): Promise<void> {
  const before = await getTransaction(db, id);
  if (!before) throw new DomainError('transaction.notFound');
  const { note } = cleanTransaction(input, await getCategory(db, input.categoryId));
  await assertExactTotal(db, input.amount, before.amount);
  must(
    await db
      .from('transactions')
      .update({
        kind: input.kind,
        amount: input.amount,
        currency: input.currency,
        category_id: input.categoryId,
        ...(input.walletId ? { wallet_id: input.walletId } : null),
        // Only income can pay a share: an expense isn't a payment any more, so its months open again.
        ...(input.kind === 'EXPENSE' ? { share_member_id: null, share_months: null } : null),
        // Only an expense can pay a bill (0.14.0): income doesn't, so its due day opens again.
        ...(input.kind === 'INCOME' ? { bill_id: null, bill_due: null, old_debt_card_id: null } : null),
        // Only an expense is a refund (0.15.0); one that pays a card's old debt never is.
        refund: input.kind === 'EXPENSE' && input.refund === true && !before.old_debt_card_id,
        note,
        occurred_at: input.occurredAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id),
  );
}

export async function getTransaction(db: Db, id: Id): Promise<TransactionWithCategory | null> {
  if (!isId(id)) return null;
  const row = must(await db.from('transactions').select(JOINED).eq('id', id).maybeSingle());
  return row ? toJoined(row as JoinedRow) : null;
}

/**
 * Transactions with `start <= occurred_at < end` (ISO UTC), newest first; only `categoryId`'s if given, only
 * `walletId`'s if given (0.7.0; absent = every wallet).
 */
export async function listTransactions(
  db: Db,
  range: { start: string; end: string; categoryId?: Id; walletId?: Id },
): Promise<TransactionWithCategory[]> {
  if (range.categoryId !== undefined && !isId(range.categoryId)) return [];
  if (range.walletId !== undefined && !isId(range.walletId)) return [];
  const rows = await fetchAll((from, to) => {
    let q = db.from('transactions').select(JOINED).gte('occurred_at', range.start).lt('occurred_at', range.end);
    if (range.categoryId !== undefined) q = q.eq('category_id', range.categoryId);
    if (range.walletId !== undefined) q = q.eq('wallet_id', range.walletId);
    return q.order('occurred_at', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to);
  });
  return joined(rows as JoinedRow[]);
}

/** When the oldest transaction happened (ISO UTC) — overall, in one category, in one wallet; null when there is none. Trends start there. */
export async function firstTransactionAt(db: Db, categoryId?: Id, walletId?: Id): Promise<string | null> {
  if (categoryId !== undefined && !isId(categoryId)) return null;
  if (walletId !== undefined && !isId(walletId)) return null;
  let q = db.from('transactions').select('occurred_at');
  if (categoryId !== undefined) q = q.eq('category_id', categoryId);
  if (walletId !== undefined) q = q.eq('wallet_id', walletId);
  const row = must(await q.order('occurred_at', { ascending: true }).limit(1).maybeSingle());
  return row ? iso(row.occurred_at) : null;
}

export const SEARCH_LIMIT = 200;

/**
 * Search (§4): transactions whose note contains `text` (taken literally, any case), or whose category is one
 * of `nameMatchIds` (categories whose *shown* name matches — worked out by the caller, since an untouched
 * template's name lives in the dictionary). `categoryIds` narrows to those categories (the filter chips).
 * Newest first, at most `limit`.
 */
export async function searchTransactions(
  db: Db,
  query: {
    text: string;
    nameMatchIds: readonly Id[];
    categoryIds: readonly Id[];
    /** [start, end) as ISO UTC strings (a period range, or picked days); absent = all time. */
    range?: { start: string; end: string };
    limit?: number;
    /** Only this wallet's (0.7.0); absent = every wallet. */
    walletId?: Id;
  },
): Promise<TransactionWithCategory[]> {
  const rows = must(
    await db
      .rpc('search_wallet_transactions', {
        p_text: query.text,
        p_name_ids: [...query.nameMatchIds],
        p_category_ids: [...query.categoryIds],
        p_start: query.range?.start ?? null,
        p_end: query.range?.end ?? null,
        p_limit: query.limit ?? SEARCH_LIMIT,
        p_wallet: query.walletId ?? null,
      })
      .select(JOINED),
  );
  return joined((rows ?? []) as JoinedRow[]);
}

/** Every category that has transactions (archived ones too — they're in history): the search filter chips. Expense first, then income, in the user's order. */
export async function listUsedCategories(db: Db): Promise<Category[]> {
  const rows = must(await db.rpc('used_categories').select(CATEGORY_COLUMNS));
  return (rows ?? []).map(toCategory);
}

/** Deletes and returns the row, so the Undo toast can put it back with `putTransaction`. */
export async function deleteTransaction(db: Db, id: Id): Promise<Transaction> {
  const existing = await getTransaction(db, id);
  if (!existing) throw new DomainError('transaction.notFound');
  must(await db.from('transactions').delete().eq('id', id));
  const { category: _category, ...row } = existing;
  return row;
}

/** Writes a transaction back exactly as it was (same id and dates) — Undo after an edit or a delete. */
export async function putTransaction(db: Db, t: Transaction): Promise<void> {
  must(
    await db.from('transactions').upsert(
      {
        id: t.id,
        kind: t.kind,
        amount: t.amount,
        currency: t.currency,
        category_id: t.category_id,
        wallet_id: t.wallet_id,
        note: t.note,
        occurred_at: t.occurred_at,
        created_at: t.created_at,
        updated_at: t.updated_at,
        share_member_id: t.share_member_id ?? null,
        share_months: t.share_months ?? null,
        bill_id: t.bill_id ?? null,
        bill_due: t.bill_due ?? null,
        refund: t.refund === true,
        old_debt_card_id: t.old_debt_card_id ?? null,
      },
      { onConflict: 'id' },
    ),
  );
}

/** Expenses that paid a card's old debt (0.15.0): every card's, or one card's. Few rows: a card's old debt is paid once or a few times. */
export async function listOldDebtPayments(db: Db, cardId?: Id): Promise<{ card_id: Id; amount: number; occurred_at: string }[]> {
  if (cardId !== undefined && !isId(cardId)) return [];
  const rows = await fetchAll((from, to) => {
    let q = db.from('transactions').select('id, old_debt_card_id, amount, occurred_at').not('old_debt_card_id', 'is', null);
    if (cardId !== undefined) q = q.eq('old_debt_card_id', cardId);
    return q.order('occurred_at').order('id').range(from, to);
  });
  return rows
    .filter((r): r is typeof r & { old_debt_card_id: string } => r.old_debt_card_id !== null)
    .map((r) => ({ card_id: r.old_debt_card_id, amount: Number(r.amount), occurred_at: iso(r.occurred_at) }));
}

/** Whether the account has logged anything at all. */
export async function hasAnyTransactions(db: Db): Promise<boolean> {
  const row = must(await db.from('transactions').select('id').limit(1).maybeSingle());
  return row !== null;
}
