/**
 * All data access for `wallets` and `moves` (0.7.0, §3), over Supabase. Row level security keeps every call to the
 * signed-in account's rows; the schema refuses what the app never writes (supabase/migrations/…_wallets.sql).
 *
 * Rules enforced here (the schema checks them again):
 * - Every account has one main wallet (`ensureMainWallet`); it is never archived or deleted.
 * - Active wallet names are unique (any case); the main wallet's name may be NULL (named from the dictionary).
 * - A starting balance is a whole number of rupiah ≥ 0. A wallet with transactions or moves is archived, never
 *   deleted (it is in history), and can be restored.
 * - A move goes between two different wallets, for a whole amount above zero.
 * - A card (0.15.0) is a wallet of another kind, chosen once: never the main wallet, no starting balance, a statement
 *   day (1–31) and the days until due (1–60), an optional limit, the debt already on it ("utang lama"). A move never
 *   leaves a card (no cash advance).
 */
import { FALLBACK_ICON, isCategoryIcon, type CategoryIcon } from '@/constants/categories';
import type { Database } from '@/db/database.types';
import { fetchAll, iso, isId, isoOrNull, must, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { assertExactTotal } from '@/db/moneyRepository';
import { NOTE_MAX_LENGTH } from '@/db/transactionsRepository';
import { TINT_ORDER, type TintKey } from '@/theme/themes';
import type { Id, Move, Wallet, WalletKind } from '@/types/models';

type WalletRow = Database['public']['Tables']['wallets']['Row'];
type MoveRow = Database['public']['Tables']['moves']['Row'];

const isTint = (v: string): v is TintKey => (TINT_ORDER as readonly string[]).includes(v);

type WalletRead = Omit<WalletRow, 'user_id'>;
type MoveRead = Omit<MoveRow, 'user_id' | 'from_wallet_kind'>;

export const toWallet = (r: WalletRead): Wallet => ({
  id: r.id,
  name: r.name,
  is_main: r.is_main,
  icon: isCategoryIcon(r.icon) ? r.icon : FALLBACK_ICON,
  tint: isTint(r.tint) ? r.tint : 'sky',
  position: r.position,
  start_balance: Number(r.start_balance),
  balance_since: isoOrNull(r.balance_since),
  archived_at: isoOrNull(r.archived_at),
  created_at: iso(r.created_at),
  kind: r.kind === 'card' ? 'card' : 'wallet',
  statement_day: r.statement_day ?? null,
  due_after_days: r.due_after_days ?? null,
  card_limit: r.card_limit === null || r.card_limit === undefined ? null : Number(r.card_limit),
  opening_debt: Number(r.opening_debt ?? 0),
});

export const isCard = (w: Pick<Wallet, 'kind'> | null | undefined): boolean => w?.kind === 'card';

export const toMove = (r: MoveRead): Move => ({
  id: r.id,
  from_wallet_id: r.from_wallet_id,
  to_wallet_id: r.to_wallet_id,
  amount: Number(r.amount),
  note: r.note,
  occurred_at: iso(r.occurred_at),
  created_at: iso(r.created_at),
  updated_at: iso(r.updated_at),
});

export const WALLET_COLUMNS =
  'id, name, is_main, icon, tint, position, start_balance, balance_since, archived_at, created_at, kind, statement_day, due_after_days, card_limit, opening_debt';
export const MOVE_COLUMNS = 'id, from_wallet_id, to_wallet_id, amount, note, occurred_at, created_at, updated_at';

/** The main wallet first, then the user's order. */
export const sortWallets = (list: readonly Wallet[]): Wallet[] =>
  [...list].sort(
    (a, b) =>
      Number(b.is_main) - Number(a.is_main) || a.position - b.position || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );

/** The account's wallets: active only, or archived ones too (Manage wallets). Main first. */
export async function listWallets(db: Db, { includeArchived = false }: { includeArchived?: boolean } = {}): Promise<Wallet[]> {
  let q = db.from('wallets').select(WALLET_COLUMNS);
  if (!includeArchived) q = q.is('archived_at', null);
  const rows = must(await q.order('position').order('created_at').order('id'));
  return sortWallets((rows ?? []).map(toWallet));
}

/**
 * New order for the active wallets other than the main one (ids top to bottom, 0.10.0, §4). The main wallet always
 * stays first (it is sorted first whatever its position), so it is never in `ids` and never changed here.
 */
export async function reorderWallets(db: Db, ids: readonly Id[]): Promise<void> {
  for (const [index, id] of ids.entries()) {
    must(await db.from('wallets').update({ position: index + 1 }).eq('id', id).eq('is_main', false));
  }
}

/** The main wallet's id, made if the account has none yet (a new account, or one restored empty). */
export async function ensureMainWallet(db: Db): Promise<Id> {
  const id = must(await db.rpc('ensure_main_wallet'));
  if (typeof id !== 'string') throw new Error('ensure_main_wallet returned no id');
  return id;
}

export async function getWallet(db: Db, id: Id): Promise<Wallet | null> {
  if (!isId(id)) return null;
  const row = must(await db.from('wallets').select(WALLET_COLUMNS).eq('id', id).maybeSingle());
  return row ? toWallet(row) : null;
}

async function requireWallet(db: Db, id: Id): Promise<Wallet> {
  const w = await getWallet(db, id);
  if (!w) throw new DomainError('wallet.notFound');
  return w;
}

/** Every wallet's balance (`wallet_balances`, in the database: it needs every row since the wallet's start). */
export async function walletBalances(db: Db): Promise<Map<Id, number>> {
  const rows = must(await db.rpc('wallet_balances'));
  return new Map((rows ?? []).map((r) => [r.wallet_id, Number(r.balance)]));
}

export interface WalletInput {
  /** NULL only for the main wallet (named from the dictionary). */
  name: string | null;
  icon: CategoryIcon;
  tint: TintKey;
  /** 0 for a card. */
  startBalance: number;
  /** ISO UTC: 00:00 local of the day the balance counts from. */
  balanceSince: string;
  /** A card's terms (0.15.0); absent for a wallet. Only on create can it make a card; an edit keeps the kind. */
  card?: CardInput;
}

export interface CardInput {
  statementDay: number;
  dueAfterDays: number;
  /** Rupiah, or null: no limit. */
  limit: number | null;
  /** What the card owed when it was added. */
  openingDebt: number;
}

/** A card's terms as stored, or `wallet.cardTerms` (the schema checks them again). Pure. */
export function cleanCard(card: CardInput): { statement_day: number; due_after_days: number; card_limit: number | null; opening_debt: number } {
  const whole = (v: number, lo: number, hi: number) => Number.isSafeInteger(v) && v >= lo && v <= hi;
  if (!whole(card.statementDay, 1, 31) || !whole(card.dueAfterDays, 1, 60)) throw new DomainError('wallet.cardTerms');
  if (card.limit !== null && !whole(card.limit, 1, 999_999_999_999_999)) throw new DomainError('wallet.cardLimit');
  if (!whole(card.openingDebt, 0, 999_999_999_999_999)) throw new DomainError('wallet.openingDebt');
  return { statement_day: card.statementDay, due_after_days: card.dueAfterDays, card_limit: card.limit, opening_debt: card.openingDebt };
}

/**
 * The name as stored: trimmed, inner spaces collapsed; empty is refused, except for the main wallet, where it
 * means "use the dictionary's name". Pure.
 */
export function cleanWalletName(name: string | null, isMain: boolean): string | null {
  const v = (name ?? '').trim().replace(/\s+/g, ' ');
  if (!v) {
    if (isMain) return null;
    throw new DomainError('wallet.nameEmpty');
  }
  return v.slice(0, 40);
}

/** Another active wallet with the same typed name (any case), or null. Pure. */
export function findWalletClash(name: string | null, others: readonly Pick<Wallet, 'id' | 'name' | 'archived_at'>[], selfId?: Id) {
  if (name === null) return null;
  const key = name.toLocaleLowerCase();
  return others.find((w) => w.id !== selfId && !w.archived_at && w.name !== null && w.name.toLocaleLowerCase() === key) ?? null;
}

function cleanStart(v: number): number {
  if (!Number.isSafeInteger(v) || v < 0) throw new DomainError('wallet.startBalance');
  return v;
}

export async function createWallet(db: Db, input: WalletInput): Promise<Id> {
  const name = cleanWalletName(input.name, false);
  const card = input.card ? cleanCard(input.card) : null;
  const start = card ? 0 : cleanStart(input.startBalance);
  const all = await listWallets(db, { includeArchived: true });
  if (findWalletClash(name, all)) throw new DomainError('wallet.nameTaken', { name: name ?? '' });
  const position = all.reduce((max, w) => Math.max(max, w.position), 0) + 1;
  await assertExactTotal(db, start + (card?.opening_debt ?? 0));
  const kind: WalletKind = card ? 'card' : 'wallet';
  const row = must(
    await db
      .from('wallets')
      .insert({
        name,
        icon: input.icon,
        tint: input.tint,
        position,
        start_balance: start,
        // A card's balance counts everything on it (a purchase may be recorded with an earlier day).
        balance_since: card ? null : input.balanceSince,
        kind,
        ...card,
      })
      .select('id')
      .single(),
  );
  if (!row) throw new Error('insert returned no row');
  return row.id;
}

export async function updateWallet(db: Db, id: Id, input: WalletInput): Promise<void> {
  const current = await requireWallet(db, id);
  const name = cleanWalletName(input.name, current.is_main);
  // The kind never changes: a card keeps its terms (new ones if given), a wallet never gets any.
  const card = isCard(current) ? cleanCard(input.card ?? cardInputOf(current)) : null;
  const start = card ? 0 : cleanStart(input.startBalance);
  const all = await listWallets(db, { includeArchived: true });
  if (findWalletClash(name, all, id)) throw new DomainError('wallet.nameTaken', { name: name ?? '' });
  await assertExactTotal(db, start + (card?.opening_debt ?? 0), current.start_balance + current.opening_debt);
  must(
    await db
      .from('wallets')
      .update({ name, icon: input.icon, tint: input.tint, start_balance: start, balance_since: card ? null : input.balanceSince, ...card })
      .eq('id', id),
  );
}

/** A card's terms as the editor's input. */
export const cardInputOf = (w: Pick<Wallet, 'statement_day' | 'due_after_days' | 'card_limit' | 'opening_debt'>): CardInput => ({
  statementDay: w.statement_day ?? 1,
  dueAfterDays: w.due_after_days ?? 1,
  limit: w.card_limit,
  openingDebt: w.opening_debt,
});

/** Transactions plus moves (either side) that use the wallet, and expenses that paid its old debt (a card). */
export async function walletUsage(db: Db, id: Id): Promise<number> {
  if (!isId(id)) return 0;
  const counts = await Promise.all([
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('wallet_id', id),
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('old_debt_card_id', id),
    db.from('moves').select('id', { count: 'exact', head: true }).eq('from_wallet_id', id),
    db.from('moves').select('id', { count: 'exact', head: true }).eq('to_wallet_id', id),
  ]);
  return counts.reduce((sum, { count, error, status }) => {
    must({ data: null, error, status });
    return sum + (count ?? 0);
  }, 0);
}

export async function archiveWallet(db: Db, id: Id, now: Date = new Date()): Promise<Wallet> {
  const w = await requireWallet(db, id);
  if (w.is_main) throw new DomainError('wallet.main');
  must(await db.from('wallets').update({ archived_at: now.toISOString() }).eq('id', id));
  return w;
}

export async function restoreWallet(db: Db, id: Id): Promise<void> {
  const w = await requireWallet(db, id);
  const active = await listWallets(db);
  if (findWalletClash(w.name, active, id)) throw new DomainError('wallet.nameTaken', { name: w.name ?? '' });
  must(await db.from('wallets').update({ archived_at: null }).eq('id', id));
}

/** Only an unused wallet is deleted (§3: what is in history is archived instead). Returns it, for Undo. */
export async function deleteWallet(db: Db, id: Id): Promise<Wallet> {
  const w = await requireWallet(db, id);
  if (w.is_main) throw new DomainError('wallet.main');
  const uses = await walletUsage(db, id);
  if (uses > 0) throw new DomainError('wallet.inUse', { count: uses });
  must(await db.from('wallets').delete().eq('id', id));
  return w;
}

/** Writes a wallet back exactly as it was (same id and dates): Undo after an edit, archive or delete. */
export async function putWallet(db: Db, w: Wallet): Promise<void> {
  must(
    await db.from('wallets').upsert(
      {
        id: w.id,
        name: w.name,
        is_main: w.is_main,
        icon: w.icon,
        tint: w.tint,
        position: w.position,
        start_balance: w.start_balance,
        balance_since: w.balance_since,
        archived_at: w.archived_at,
        created_at: w.created_at,
        kind: w.kind,
        statement_day: w.statement_day,
        due_after_days: w.due_after_days,
        card_limit: w.card_limit,
        opening_debt: w.opening_debt,
      },
      { onConflict: 'id' },
    ),
  );
}

// ---------------------------------------------------------------------------------------------------------
// Moves

export interface MoveInput {
  fromWalletId: Id;
  toWalletId: Id;
  amount: number;
  note: string;
  /** ISO UTC. */
  occurredAt: string;
}

/** The rules checked before writing (the schema checks them again). Returns the cleaned note. Pure. */
export function cleanMove(input: MoveInput): { note: string } {
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new DomainError('move.amount');
  if (input.fromWalletId === input.toWalletId) throw new DomainError('move.sameWallet');
  return { note: input.note.trim().replace(/\s+/g, ' ').slice(0, NOTE_MAX_LENGTH) };
}

/** A move out of a card is refused by the schema (no cash advance, 0.15.0): `move.fromCard`. */
function moveResult<T>(result: { data: T; error: { message: string; code?: string } | null; status?: number }): T {
  if (result.error?.code === '23503' && /moves_from_kind_fkey/.test(result.error.message)) throw new DomainError('move.fromCard');
  return must(result);
}

export async function createMove(db: Db, input: MoveInput): Promise<Id> {
  const { note } = cleanMove(input);
  await assertExactTotal(db, input.amount);
  const now = new Date().toISOString();
  const row = moveResult(
    await db
      .from('moves')
      .insert({
        from_wallet_id: input.fromWalletId,
        to_wallet_id: input.toWalletId,
        amount: input.amount,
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

export async function getMove(db: Db, id: Id): Promise<Move | null> {
  if (!isId(id)) return null;
  const row = must(await db.from('moves').select(MOVE_COLUMNS).eq('id', id).maybeSingle());
  return row ? toMove(row) : null;
}

export async function updateMove(db: Db, id: Id, input: MoveInput): Promise<void> {
  const before = await getMove(db, id);
  if (!before) throw new DomainError('move.notFound');
  const { note } = cleanMove(input);
  await assertExactTotal(db, input.amount, before.amount);
  moveResult(
    await db
      .from('moves')
      .update({
        from_wallet_id: input.fromWalletId,
        to_wallet_id: input.toWalletId,
        amount: input.amount,
        note,
        occurred_at: input.occurredAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id),
  );
}

/** Deletes and returns the move, so the Undo toast can put it back with `putMove`. */
export async function deleteMove(db: Db, id: Id): Promise<Move> {
  const existing = await getMove(db, id);
  if (!existing) throw new DomainError('move.notFound');
  must(await db.from('moves').delete().eq('id', id));
  return existing;
}

/** Writes a move back exactly as it was: Undo after an edit or a delete. */
export async function putMove(db: Db, m: Move): Promise<void> {
  must(
    await db.from('moves').upsert(
      {
        id: m.id,
        from_wallet_id: m.from_wallet_id,
        to_wallet_id: m.to_wallet_id,
        amount: m.amount,
        note: m.note,
        occurred_at: m.occurred_at,
        created_at: m.created_at,
        updated_at: m.updated_at,
      },
      { onConflict: 'id' },
    ),
  );
}

/** Moves with `start <= occurred_at < end`, newest first; only those touching `walletId` (either side) if given. */
export async function listMoves(db: Db, range: { start: string; end: string; walletId?: Id }): Promise<Move[]> {
  if (range.walletId !== undefined && !isId(range.walletId)) return [];
  const rows = await fetchAll((from, to) => {
    let q = db.from('moves').select(MOVE_COLUMNS).gte('occurred_at', range.start).lt('occurred_at', range.end);
    if (range.walletId !== undefined) q = q.or(`from_wallet_id.eq.${range.walletId},to_wallet_id.eq.${range.walletId}`);
    return q.order('occurred_at', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to);
  });
  return rows.map(toMove);
}
