/**
 * The backup file format and its data access (§11). Files, the share sheet, the safety copy and preferences
 * live in `@/services/backup`.
 *
 * A backup is JSON with the tables' rows by column name, the same `format: 1` since 0.1.0: a backup from the
 * offline version restores into an account, and one account's backup into another. `user_id` is never in a
 * file; a restore gives every row a new id and keeps the references (`replace_all_data`, supabase/migrations).
 */
import type { Json } from '@/db/database.types';
import { fetchAll, isConnectionFailure, isSignedOutFailure, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { MOVE_COLUMNS, WALLET_COLUMNS } from '@/db/walletsRepository';
import type { PersistedPrefs } from '@/store/useAppStore';
import { MAX_EXACT_TOTAL } from '@/utils/money';

/**
 * The file's marker. A fixed string, not `BRAND.name`: renaming the app must not orphan old backups.
 */
export const BACKUP_APP = 'TangTu';
export const BACKUP_FORMAT = 1;
/**
 * The shape of the rows this version writes. 3 was the offline schema's `PRAGMA user_version`; 4 (0.5.0) has
 * the same columns with UUID ids, which the offline version could not store, so it refuses such a file as
 * "from a newer version" instead of failing halfway. 5 (0.7.0) adds `Wallets` and `Moves` and a transaction's
 * `wallet_id`: 0.5.x–0.6.x refuse it as newer (they would lose the wallets). 6 (0.11.0) adds `Shares`,
 * `ShareMembers` and `ShareAmounts` and a transaction's `share_member_id` / `share_months` (a member's payment):
 * 0.7.x–0.10.x refuse it as newer (they would lose the shares). 7 (0.14.0) adds `Bills` and a transaction's
 * `bill_id` / `bill_due` (a bill's payment): 0.11.x–0.13.x refuse it as newer (they would lose the bills). 8 (0.15.0)
 * adds credit cards: a wallet's `kind`, `statement_day`, `due_after_days`, `card_limit`, `opening_debt`; a
 * transaction's `refund` and `old_debt_card_id`; a bill's `installment_total`, `installment_months`,
 * `recorded_through`; and `CardStatements`: 0.14.x and older refuse it as newer (they would lose the cards). This
 * version reads 1-8; a file without wallets restores into one main wallet, one without shares, bills or cards
 * restores none. It goes up when the rows change.
 */
export const BACKUP_SCHEMA_VERSION = 8;

/** Insert order (parents before children). The bell is never backed up. */
export const BACKUP_TABLES = ['Wallets', 'Categories', 'Shares', 'ShareMembers', 'ShareAmounts', 'Bills', 'Transactions', 'Moves', 'CardStatements'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];
export type BackupRow = Record<string, string | number | null>;

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  /** The rows' shape (`BACKUP_SCHEMA_VERSION`; before 0.5.0 the database's `PRAGMA user_version`). */
  schemaVersion: number;
  /** ISO UTC. */
  exportedAt: string;
  /** Untrusted on the way in: always passed through `sanitizePrefs`. Device markers never travel. */
  prefs: Partial<PersistedPrefs>;
  tables: Partial<Record<BackupTable, BackupRow[]>>;
}

export interface BackupSummary {
  exportedAt: Date;
  categories: number;
  transactions: number;
}

export const backupSummary = (backup: BackupFile): BackupSummary => ({
  exportedAt: new Date(backup.exportedAt),
  categories: backup.tables.Categories?.length ?? 0,
  transactions: backup.tables.Transactions?.length ?? 0,
});

const CATEGORY_COLUMNS = 'id, name, template_key, kind, icon, tint, position, archived_at, created_at';
const TRANSACTION_COLUMNS =
  'id, kind, amount, currency, category_id, wallet_id, note, occurred_at, created_at, updated_at, share_member_id, share_months, bill_id, bill_due, refund, old_debt_card_id';
const SHARE_COLUMNS = 'id, name, logo, billing_day, price, slots, wallet_id, category_id, ended_at, created_at';
const SHARE_MEMBER_COLUMNS = 'id, share_id, name, start_month, end_month, position, created_at';
const SHARE_AMOUNT_COLUMNS = 'member_id, from_month, amount';
// Due days (`first_due`, a payment's `bill_due`) are calendar days, "YYYY-MM-DD", and stay as they are.
const BILL_COLUMNS =
  'id, share_id, name, logo, amount, frequency, first_due, wallet_id, category_id, ended_at, created_at, installment_total, installment_months, recorded_through';
// A card's matched statements (0.15.0): `closes` is a calendar day.
const CARD_STATEMENT_COLUMNS = 'wallet_id, closes, printed, created_at';
const isoDate = (v: unknown) => (typeof v === 'string' ? new Date(v).toISOString() : v);
const DATE_COLUMNS = new Set(['archived_at', 'created_at', 'occurred_at', 'updated_at', 'balance_since', 'ended_at']);

/** Dates in `toISOString()` form, as the offline version wrote them. */
function asFileRow(row: Record<string, unknown>): BackupRow {
  const out: BackupRow = {};
  // A flag (the main wallet) is kept as 1/0: every cell is a string, a number or null (`isRow`).
  for (const [k, v] of Object.entries(row)) out[k] = (DATE_COLUMNS.has(k) ? isoDate(v) : typeof v === 'boolean' ? Number(v) : v) as BackupRow[string];
  return out;
}

/** A file from rows already read (the offline database, or the account). Pure. */
export function makeBackup(tables: BackupFile['tables'], prefs: Partial<PersistedPrefs>, now: Date = new Date()): BackupFile {
  return { app: BACKUP_APP, format: BACKUP_FORMAT, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: now.toISOString(), prefs, tables };
}

/** All of the signed-in account's wallets, categories, shares, bills, transactions and moves, plus the given preferences. */
export async function createBackup(db: Db, prefs: Partial<PersistedPrefs>, now: Date = new Date()): Promise<BackupFile> {
  const wallets = await fetchAll((from, to) => db.from('wallets').select(WALLET_COLUMNS).order('created_at').order('id').range(from, to));
  const categories = await fetchAll((from, to) => db.from('categories').select(CATEGORY_COLUMNS).order('created_at').order('id').range(from, to));
  const transactions = await fetchAll((from, to) =>
    db.from('transactions').select(TRANSACTION_COLUMNS).order('created_at').order('id').range(from, to),
  );
  const moves = await fetchAll((from, to) => db.from('moves').select(MOVE_COLUMNS).order('created_at').order('id').range(from, to));
  const shares = await fetchAll((from, to) => db.from('shares').select(SHARE_COLUMNS).order('created_at').order('id').range(from, to));
  const members = await fetchAll((from, to) =>
    db.from('share_members').select(SHARE_MEMBER_COLUMNS).order('created_at').order('id').range(from, to),
  );
  const amounts = await fetchAll((from, to) =>
    db.from('share_amounts').select(SHARE_AMOUNT_COLUMNS).order('member_id').order('from_month').range(from, to),
  );
  const bills = await fetchAll((from, to) => db.from('bills').select(BILL_COLUMNS).order('created_at').order('id').range(from, to));
  const statements = await fetchAll((from, to) =>
    db.from('card_statements').select(CARD_STATEMENT_COLUMNS).order('wallet_id').order('closes').range(from, to),
  );
  return makeBackup(
    {
      Wallets: wallets.map(asFileRow),
      Categories: categories.map(asFileRow),
      Shares: shares.map(asFileRow),
      ShareMembers: members.map(asFileRow),
      ShareAmounts: amounts.map(asFileRow),
      Bills: bills.map(asFileRow),
      Transactions: transactions.map(asFileRow),
      Moves: moves.map(asFileRow),
      CardStatements: statements.map(asFileRow),
    },
    prefs,
    now,
  );
}

const isCell = (v: unknown) => v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
const isRow = (r: unknown): r is BackupRow => !!r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every(isCell);
/** Money is a positive whole number in the smallest unit (§3). */
const isAmount = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
/** Dates are ISO UTC strings, as `toISOString()` writes them (§3). */
const isIsoDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) && !Number.isNaN(Date.parse(v));
/** A calendar day, "YYYY-MM-DD" (a bill's due days, 0.14.0). */
const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * Backup files are untrusted input: refuse anything that isn't a sound, non-empty TangTu backup this
 * version can read. Throws `DomainError` (`backup.*`).
 */
export function validateBackup(parsed: unknown, currentSchemaVersion: number = BACKUP_SCHEMA_VERSION): BackupFile {
  const b = parsed as Partial<BackupFile> | null;
  if (!b || typeof b !== 'object' || b.app !== BACKUP_APP || !b.tables || typeof b.tables !== 'object' || Array.isArray(b.tables)) {
    throw new DomainError('backup.notApp');
  }
  if (typeof b.format !== 'number' || typeof b.schemaVersion !== 'number' || typeof b.exportedAt !== 'string') {
    throw new DomainError('backup.damaged');
  }
  if (b.format > BACKUP_FORMAT || b.schemaVersion > currentSchemaVersion) throw new DomainError('backup.newer');
  if (Number.isNaN(new Date(b.exportedAt).getTime())) throw new DomainError('backup.damaged');
  // Every table present must be a list of flat rows; anything else means the file is damaged.
  for (const table of BACKUP_TABLES) {
    const rows: unknown = b.tables[table];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || !rows.every(isRow)) throw new DomainError('backup.damaged');
  }
  // The app always writes whole amounts and ISO dates; a hand-edited file might not. Such a row would break
  // the totals or land outside every period, so the file is refused (0.4.1). Only what is surely broken:
  // a currency other than rupiah from 0.1.x is fine.
  for (const row of [...(b.tables.Transactions ?? []), ...(b.tables.Moves ?? [])]) {
    if (!isAmount(row.amount) || !isIsoDate(row.occurred_at)) throw new DomainError('backup.damaged');
  }
  const wholeOrNone = (v: unknown, min: number) => v === undefined || v === null || (typeof v === 'number' && Number.isSafeInteger(v) && v >= min);
  for (const row of b.tables.Wallets ?? []) {
    const start = row.start_balance ?? 0;
    if (typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0) throw new DomainError('backup.damaged');
    if (row.balance_since !== undefined && row.balance_since !== null && !isIsoDate(row.balance_since)) throw new DomainError('backup.damaged');
    // A card (0.15.0): its terms in range, a limit above zero, an old debt of 0 or more.
    if (!wholeOrNone(row.opening_debt, 0) || !wholeOrNone(row.card_limit, 1)) throw new DomainError('backup.damaged');
    if (row.kind === 'card' && (!wholeOrNone(row.statement_day, 1) || !wholeOrNone(row.due_after_days, 1) || row.statement_day == null || row.due_after_days == null))
      throw new DomainError('backup.damaged');
  }
  for (const row of b.tables.CardStatements ?? []) {
    if (typeof row.printed !== 'number' || !Number.isSafeInteger(row.printed) || !isDay(row.closes)) throw new DomainError('backup.damaged');
  }
  // Shares (0.11.0): a price and every amount a whole number above zero. They're promises, not money that moved,
  // so they're not in the total below.
  for (const row of b.tables.Shares ?? []) if (!isAmount(row.price)) throw new DomainError('backup.damaged');
  for (const row of b.tables.ShareAmounts ?? []) if (!isAmount(row.amount)) throw new DomainError('backup.damaged');
  // Bills (0.14.0): a bill of its own has an amount above zero; every bill a first due day; a payment its due day.
  for (const row of b.tables.Bills ?? []) {
    if ((row.share_id === undefined || row.share_id === null) && !isAmount(row.amount)) throw new DomainError('backup.damaged');
    if (!isDay(row.first_due)) throw new DomainError('backup.damaged');
    if (row.recorded_through !== undefined && row.recorded_through !== null && !isDay(row.recorded_through)) throw new DomainError('backup.damaged');
  }
  for (const row of b.tables.Transactions ?? []) {
    if (row.bill_id !== undefined && row.bill_id !== null && !isDay(row.bill_due)) throw new DomainError('backup.damaged');
  }
  // Everything together must stay within what the app adds up exactly (0.8.0, §3), like every save.
  let total = 0n;
  for (const row of [...(b.tables.Transactions ?? []), ...(b.tables.Moves ?? [])]) total += BigInt(row.amount as number);
  for (const row of b.tables.Wallets ?? []) total += BigInt((row.start_balance ?? 0) as number) + BigInt((row.opening_debt ?? 0) as number);
  if (total > BigInt(MAX_EXACT_TOTAL)) throw new DomainError('backup.tooLarge');
  // Restoring replaces everything, so an empty file would silently wipe the account. Wallets alone don't count:
  // every account has its main wallet.
  if ((['Categories', 'Transactions', 'Moves', 'Shares', 'Bills'] as const).every((table) => (b.tables![table]?.length ?? 0) === 0))
    throw new DomainError('backup.empty');
  return { ...b, prefs: b.prefs && typeof b.prefs === 'object' ? b.prefs : {} } as BackupFile;
}

/** Whether the signed-in account has any categories or transactions. */
export async function hasAnyData(db: Db): Promise<boolean> {
  for (const table of ['categories', 'transactions'] as const) {
    const { count, error, status } = await db.from(table).select('id', { count: 'exact', head: true });
    if (error) throw restoreError(error, status);
    if ((count ?? 0) > 0) return true;
  }
  return false;
}

function restoreError(error: { message: string; code?: string }, status?: number): Error {
  if (isConnectionFailure(error, status)) return new DomainError('connection');
  if (isSignedOutFailure(error, status)) return new DomainError('auth.signedOut');
  // Only a row the database refused (a bad value 22…, a broken rule 23…) means the file is damaged. A timeout, a
  // missing function (the migration not applied) or a permission problem is not the file's fault (0.6.6: they
  // all read "damaged", which could make someone throw a good backup away): those are unexpected failures.
  if (error.code && /^2[23]/.test(error.code)) return new DomainError('backup.damaged');
  return Object.assign(new Error(error.message), { code: error.code });
}

/**
 * Replaces all of the signed-in account's data with the backup's rows, in one database call: if any row is
 * refused (a check, a transaction pointing at a missing category, a kind that doesn't match its category),
 * nothing changes and `backup.damaged` is thrown. The bell is cleared (§3). Unknown columns are ignored.
 */
export async function replaceAllData(db: Db, backup: BackupFile): Promise<void> {
  // A file without wallets (schemaVersion ≤ 4) gives NULL: everything lands in a new main wallet. One without
  // shares (≤ 5), bills (≤ 6) or matched statements (≤ 7) gives NULL: none.
  const { error, status } = await db.rpc('replace_all_data', {
    p_categories: (backup.tables.Categories ?? []) as unknown as Json,
    p_transactions: (backup.tables.Transactions ?? []) as unknown as Json,
    p_wallets: (backup.tables.Wallets ?? null) as unknown as Json,
    p_moves: (backup.tables.Moves ?? null) as unknown as Json,
    p_shares: (backup.tables.Shares ?? null) as unknown as Json,
    p_share_members: (backup.tables.ShareMembers ?? null) as unknown as Json,
    p_share_amounts: (backup.tables.ShareAmounts ?? null) as unknown as Json,
    p_bills: (backup.tables.Bills ?? null) as unknown as Json,
    p_card_statements: (backup.tables.CardStatements ?? null) as unknown as Json,
  });
  if (error) throw restoreError(error, status);
}

/** DEV ONLY (the dev gear's "Nuke", §12): empties the signed-in account — every category, transaction, share, bill and bell message. */
export async function deleteAllData(db: Db): Promise<void> {
  const { error, status } = await db.rpc('replace_all_data', {
    p_categories: [],
    p_transactions: [],
    p_wallets: null,
    p_moves: null,
    p_shares: null,
    p_share_members: null,
    p_share_amounts: null,
    p_bills: null,
    p_card_statements: null,
  });
  if (error) throw restoreError(error, status);
}
