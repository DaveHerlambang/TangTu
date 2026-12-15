/**
 * Backups kept in the account's database (0.13.0, §11): the rules, pure and tested. The data access is in
 * `@/db/backupHistoryRepository`, the flows in `@/services/backup`.
 */
import type { BackupFile } from '@/db/backupRepository';
import type { Translator } from '@/i18n/core';
import { formatDayMonthYear, formatTime } from '@/i18n/dates';

/** How long a backup stays in the list: older ones are removed when a new one is saved (owner, 2026-12-13). */
export const BACKUP_KEEP_DAYS = 60;
/** An automatic backup is made when the newest one is this old, or there is none (owner, 2026-12-13). */
export const AUTO_BACKUP_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** manual: the user asked; auto: every 14 days; before_restore: the data just before a restore replaced it. */
export const BACKUP_KINDS = ['manual', 'auto', 'before_restore'] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];
export const isBackupKind = (v: unknown): v is BackupKind => typeof v === 'string' && (BACKUP_KINDS as readonly string[]).includes(v);

/** What a backup holds, by kind of row. Payments are the transactions that pay a shared subscription. Bills: 0.14.0. */
export interface BackupCounts {
  transactions: number;
  categories: number;
  wallets: number;
  moves: number;
  shares: number;
  payments: number;
  bills: number;
}
export const COUNT_KEYS = ['transactions', 'categories', 'wallets', 'moves', 'shares', 'payments', 'bills'] as const satisfies readonly (keyof BackupCounts)[];

export const backupCounts = (backup: BackupFile): BackupCounts => {
  const transactions = backup.tables.Transactions ?? [];
  return {
    transactions: transactions.length,
    categories: backup.tables.Categories?.length ?? 0,
    wallets: backup.tables.Wallets?.length ?? 0,
    moves: backup.tables.Moves?.length ?? 0,
    shares: backup.tables.Shares?.length ?? 0,
    payments: transactions.filter((r) => typeof r.share_member_id === 'string' && r.share_member_id !== '').length,
    bills: backup.tables.Bills?.length ?? 0,
  };
};

/** Counts read back from the database: anything that isn't a whole number from 0 up reads as 0. */
export function readCounts(v: unknown): BackupCounts {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const n = (x: unknown) => (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : 0);
  return {
    transactions: n(o.transactions),
    categories: n(o.categories),
    wallets: n(o.wallets),
    moves: n(o.moves),
    shares: n(o.shares),
    payments: n(o.payments),
    bills: n(o.bills),
  };
}

/** Whether there is anything worth a backup (the main wallet alone isn't). */
export const hasContent = (c: BackupCounts) => c.transactions + c.categories + c.moves + c.shares + c.bills > 0;

/** Whether an automatic backup is due: there is none yet, or the newest is at least `AUTO_BACKUP_DAYS` old. */
export function autoBackupDue(newestAt: string | null, now: Date): boolean {
  if (newestAt === null) return true;
  const at = Date.parse(newestAt);
  if (Number.isNaN(at)) return true;
  return now.getTime() - at >= AUTO_BACKUP_DAYS * DAY_MS;
}

/** The last day a backup is kept (it goes with the first save after that). */
export const keptUntil = (createdAt: Date): Date => new Date(createdAt.getTime() + BACKUP_KEEP_DAYS * DAY_MS);

/** The review before a restore (§11): each kind of row now and after, the ones that change first. */
export interface RestoreDiffRow {
  key: 'transactions' | 'categories' | 'wallets' | 'shares' | 'payments' | 'bills';
  now: number;
  after: number;
}
export function restoreDiff(now: BackupCounts, after: BackupCounts): RestoreDiffRow[] {
  return (['transactions', 'categories', 'wallets', 'shares', 'payments', 'bills'] as const).map((key) => ({ key, now: now[key], after: after[key] }));
}

/** "11 Dec 2026, 20:15": when a backup was made, in the phone's time. */
export const backupWhen = (iso: string, { t, lang }: Translator): string => {
  const d = new Date(iso);
  return t('backups.when', { date: formatDayMonthYear(d, lang), time: formatTime(d) });
};

/** A backup file's name: `TangTu-backup-2026-12-11.json`, by the day it was made (UTC, as before 0.13.0). */
export const backupFileName = (brand: string, exportedAt: string) => `${brand}-backup-${exportedAt.slice(0, 10)}.json`;
