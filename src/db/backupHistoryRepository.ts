/**
 * Backups kept in the account's database (0.13.0, §11): table `backups`, function `save_backup`
 * (supabase/migrations). A saved backup holds the same JSON as a backup file, so it restores through the same
 * validation and `replace_all_data`. The list never reads `data`; restoring or saving one as a file does.
 */
import { validateBackup, type BackupFile } from '@/db/backupRepository';
import type { Json } from '@/db/database.types';
import { isConnectionFailure, isId, isSignedOutFailure, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { BACKUP_KEEP_DAYS, backupCounts, isBackupKind, readCounts, type BackupCounts, type BackupKind } from '@/utils/backupHistory';

export interface SavedBackup {
  id: string;
  kind: BackupKind;
  /** ISO UTC. */
  createdAt: string;
  appVersion: string;
  counts: BackupCounts;
  sizeBytes: number;
}

/** A deleted backup as it was, so Undo can put it back with its id and date. */
export interface DeletedBackup {
  id: string;
  kind: string;
  created_at: string;
  app_version: string;
  schema_version: number;
  summary: Json;
  size_bytes: number;
  data: Json;
}

const LIST_COLUMNS = 'id, kind, created_at, app_version, summary, size_bytes';

/**
 * A readable error. The table or function missing (PGRST205 / PGRST202, or Postgres' 42P01 / 42883) means the
 * database hasn't had the 0.13.0 migration yet: `backup.notReady`, not "something went wrong".
 */
function fail(error: { message: string; code?: string }, status?: number): Error {
  if (isConnectionFailure(error, status)) return new DomainError('connection');
  if (isSignedOutFailure(error, status)) return new DomainError('auth.signedOut');
  if (error.code && ['PGRST205', 'PGRST202', '42P01', '42883'].includes(error.code)) return new DomainError('backup.notReady');
  return Object.assign(new Error(error.message), { code: error.code });
}

const toSaved = (r: { id: string; kind: string; created_at: string; app_version: string; summary: Json; size_bytes: number }): SavedBackup => ({
  id: r.id,
  kind: isBackupKind(r.kind) ? r.kind : 'manual',
  createdAt: new Date(r.created_at).toISOString(),
  appVersion: r.app_version,
  counts: readCounts(r.summary),
  sizeBytes: r.size_bytes,
});

/** Every backup of the signed-in account, newest first. */
export async function listBackups(db: Db): Promise<SavedBackup[]> {
  const { data, error, status } = await db.from('backups').select(LIST_COLUMNS).order('created_at', { ascending: false }).order('id');
  if (error) throw fail(error, status);
  return (data ?? []).map(toSaved);
}

/** When the newest backup was made, or null when there is none. */
export async function newestBackupAt(db: Db): Promise<string | null> {
  const { data, error, status } = await db.from('backups').select('created_at').order('created_at', { ascending: false }).limit(1);
  if (error) throw fail(error, status);
  const at = data?.[0]?.created_at;
  return at ? new Date(at).toISOString() : null;
}

/**
 * Saves the backup and removes this account's backups older than `BACKUP_KEEP_DAYS`, in one database call.
 * Returns the new backup's id.
 */
export async function saveBackup(db: Db, backup: BackupFile, kind: BackupKind, appVersion: string, sizeBytes: number): Promise<string> {
  const { data, error, status } = await db.rpc('save_backup', {
    p_kind: kind,
    p_app_version: appVersion,
    p_summary: backupCounts(backup) as unknown as Json,
    p_size_bytes: sizeBytes,
    p_data: backup as unknown as Json,
    p_keep_days: BACKUP_KEEP_DAYS,
  });
  if (error) throw fail(error, status);
  if (typeof data !== 'string') throw new Error('save_backup returned no id');
  return data;
}

/** A saved backup's data, checked like a file (it is untrusted input too). */
export async function readSavedBackup(db: Db, id: string): Promise<BackupFile> {
  if (!isId(id)) throw new DomainError('backup.notFound');
  const { data, error, status } = await db.from('backups').select('data').eq('id', id).maybeSingle();
  if (error) throw fail(error, status);
  if (!data) throw new DomainError('backup.notFound');
  return validateBackup(data.data);
}

/** One saved backup's list entry, or `backup.notFound`. */
export async function getSavedBackup(db: Db, id: string): Promise<SavedBackup> {
  if (!isId(id)) throw new DomainError('backup.notFound');
  const { data, error, status } = await db.from('backups').select(LIST_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw fail(error, status);
  if (!data) throw new DomainError('backup.notFound');
  return toSaved(data);
}

/** Deletes a saved backup and returns it whole, for Undo. */
export async function deleteSavedBackup(db: Db, id: string): Promise<DeletedBackup> {
  if (!isId(id)) throw new DomainError('backup.notFound');
  const { data, error, status } = await db.from('backups').delete().eq('id', id).select('id, kind, created_at, app_version, schema_version, summary, size_bytes, data');
  if (error) throw fail(error, status);
  const row = data?.[0];
  if (!row) throw new DomainError('backup.notFound');
  return row;
}

/** Undo of a delete: the same backup back, with its id and date. */
export async function putBackSavedBackup(db: Db, row: DeletedBackup): Promise<void> {
  const { error, status } = await db.from('backups').insert(row);
  if (error) throw fail(error, status);
}

async function count(db: Db, table: 'transactions' | 'categories' | 'wallets' | 'moves' | 'shares' | 'bills', payments = false): Promise<number> {
  let q = db.from(table).select('id', { count: 'exact', head: true });
  if (payments) q = q.not('share_member_id', 'is', null);
  const { count: n, error, status } = await q;
  if (error) throw fail(error, status);
  return n ?? 0;
}

/** What the account holds right now, counted the way a backup's summary is. */
export async function currentCounts(db: Db): Promise<BackupCounts> {
  const [transactions, categories, wallets, moves, shares, payments, bills] = await Promise.all([
    count(db, 'transactions'),
    count(db, 'categories'),
    count(db, 'wallets'),
    count(db, 'moves'),
    count(db, 'shares'),
    count(db, 'transactions', true),
    // Before the bills migration (0.14.0) is applied the table is missing: no bills.
    count(db, 'bills').catch(() => 0),
  ]);
  return { transactions, categories, wallets, moves, shares, payments, bills };
}

/** Transactions recorded after `iso`: what a restore of a backup from then would take away. */
export async function transactionsSince(db: Db, iso: string): Promise<number> {
  const { count: n, error, status } = await db.from('transactions').select('id', { count: 'exact', head: true }).gt('created_at', iso);
  if (error) throw fail(error, status);
  return n ?? 0;
}
