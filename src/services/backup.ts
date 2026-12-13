import Constants from 'expo-constants';

import { BRAND } from '@/constants/brand';
import { addActivity } from '@/db/activityRepository';
import { newestBackupAt, readSavedBackup, saveBackup } from '@/db/backupHistoryRepository';
import {
  BACKUP_APP,
  backupSummary,
  createBackup,
  hasAnyData,
  replaceAllData,
  validateBackup,
  type BackupFile,
  type BackupSummary,
} from '@/db/backupRepository';
import type { Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { pickBackupText, safetyCopy, shareBackupFile } from '@/platform/backupFiles';
import { useAppStore, type PersistedPrefs } from '@/store/useAppStore';
import { autoBackupDue, backupCounts, backupFileName, hasContent, type BackupCounts, type BackupKind } from '@/utils/backupHistory';
import { sanitizePrefs } from '@/utils/sanitizePrefs';

/**
 * Backup, restore and "Undo restore" (§11) — TracKar's design. The format and the data access are in
 * `@/db/backupRepository`; this file adds the safety copy (on the device, of the account's online data) and
 * preferences. Since 0.13.0 backups are kept in the account's database too (`@/db/backupHistoryRepository`): made by
 * hand, every 14 days by themselves, and just before every restore. Files, the share sheet and where the safety copy is kept differ between the phone and the web
 * (`@/platform/backupFiles`, 0.6.0).
 * Errors are `DomainError`s with `backup.*` codes, shown by the screen in the current language.
 */

/** The preferences a backup carries. Device markers (last backup, bell seen, recap) never travel. */
function currentPrefs(): Partial<PersistedPrefs> {
  const { defaultTheme, language, periodStartDay, devToolsHidden, countMoves } = useAppStore.getState();
  return { defaultTheme, language, periodStartDay, devToolsHidden, countMoves };
}

/**
 * Writes everything to a JSON file and shares it (the share sheet; on the web, the browser's share or a
 * download). Android can't tell "saved" from "cancelled", so the caller asks afterwards and records "Last
 * backup" only on a yes.
 */
export async function exportBackup(db: Db, dialogTitle: string): Promise<void> {
  const backup = await createBackup(db, currentPrefs());
  await shareBackupFile(backupFileName(BRAND.name, backup.exportedAt), JSON.stringify(backup), dialogTitle);
}

// ---------------------------------------------------------------------------
// Backups in the database (0.13.0)

const appVersion = () => Constants.expoConfig?.version ?? '0';

/** The JSON's size in bytes (UTF-8), as shown in the list. */
function sizeOf(json: string): number {
  try {
    return new TextEncoder().encode(json).length;
  } catch {
    return json.length;
  }
}

/** Reads everything for a backup and counts it, for the question before saving it (§11: always ask first). */
export async function prepareBackup(db: Db): Promise<{ backup: BackupFile; counts: BackupCounts }> {
  const backup = await createBackup(db, currentPrefs());
  return { backup, counts: backupCounts(backup) };
}

/** Saves a backup in the database; backups older than 60 days go in the same call. */
export async function saveToDatabase(db: Db, backup: BackupFile, kind: BackupKind): Promise<string> {
  return saveBackup(db, backup, kind, appVersion(), sizeOf(JSON.stringify(backup)));
}

/** Shares one saved backup as a JSON file, exactly as it was saved. */
export async function exportSavedBackup(db: Db, id: string, dialogTitle: string): Promise<void> {
  const backup = await readSavedBackup(db, id);
  await shareBackupFile(backupFileName(BRAND.name, backup.exportedAt), JSON.stringify(backup), dialogTitle);
}

/**
 * The automatic backup (owner, 2026-12-13: every 14 days): when the newest backup is that old, or there is none, and
 * the account holds something, one is saved. Returns whether it made one. Errors (offline, the database without
 * the 0.13.0 migration) go to the caller, which tries again later.
 */
export async function runAutoBackup(db: Db, now: Date = new Date()): Promise<boolean> {
  if (!autoBackupDue(await newestBackupAt(db), now)) return false;
  const { backup, counts } = await prepareBackup(db);
  if (!hasContent(counts)) return false;
  await saveToDatabase(db, backup, 'auto');
  return true;
}

/**
 * A picked file waiting on the review screen (`backup/restore`): too big for a route parameter, so it waits here,
 * in memory only, until it is restored or left. Signing out drops it.
 */
let pendingFile: BackupFile | null = null;
export const setPendingRestoreFile = (backup: BackupFile | null) => {
  pendingFile = backup;
};
export const pendingRestoreFile = () => pendingFile;

/** Lets the user pick a backup file and validates it. Null if they cancel. */
export async function pickBackup(): Promise<{ backup: BackupFile; summary: BackupSummary } | null> {
  const text = await pickBackupText();
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new DomainError('backup.notApp');
  }
  const backup = validateBackup(parsed);
  return { backup, summary: backupSummary(backup) };
}

/** Replaces the data, then applies only known, valid preferences, and makes every screen re-read. */
async function applyBackup(db: Db, backup: BackupFile): Promise<void> {
  await replaceAllData(db, backup);
  useAppStore.getState().applyPrefs(sanitizePrefs(backup.prefs));
  useAppStore.getState().setSelectedPeriod(null);
  useAppStore.getState().invalidateData();
}

// ---------------------------------------------------------------------------
// Safety copy + "Undo restore"

/** How long the safety copy stays available after a restore. */
export const RESTORE_UNDO_DAYS = 7;
const RESTORE_UNDO_MS = RESTORE_UNDO_DAYS * 24 * 60 * 60 * 1000;

/**
 * Signing out (§5): the safety copy is the signed-out account's data, so it goes — "Undo restore" must never put
 * one account's data into the next one signed in on this device.
 */
export const forgetSafetyCopy = () => {
  pendingFile = null;
  return safetyCopy.remove();
};

/**
 * Saves the current data before a restore replaces it and checks it reads back; if that fails the
 * restore must not go ahead. With nothing to protect (a fresh install) there's no copy — and an older
 * one is dropped, since "undo" would otherwise wipe the restored data. Returns what it saved, or null.
 */
async function saveSafetyCopy(db: Db): Promise<BackupFile | null> {
  if (!(await hasAnyData(db))) {
    await safetyCopy.remove();
    return null;
  }
  const current = await createBackup(db, currentPrefs());
  try {
    await safetyCopy.write(JSON.stringify(current));
    const text = await safetyCopy.read();
    const back = (text === null ? null : JSON.parse(text)) as Partial<BackupFile> | null;
    if (back?.app !== BACKUP_APP) throw new Error('unreadable');
  } catch {
    await safetyCopy.remove();
    throw new DomainError('backup.safetyCopy');
  }
  return current;
}

/**
 * Replaces everything with the backup — after keeping a safety copy so it can be undone, and (0.13.0) a backup of
 * the current data in the database, kind `before_restore`, so it is in the list too — and says so in the bell (whose
 * history the restore has just cleared). If either copy can't be saved, nothing is replaced.
 */
export async function restoreBackup(db: Db, backup: BackupFile, options: { announce?: boolean } = {}): Promise<void> {
  const current = await saveSafetyCopy(db);
  const kept = current !== null;
  if (current) {
    try {
      await saveToDatabase(db, current, 'before_restore');
    } catch (e) {
      await safetyCopy.remove();
      throw e;
    }
  }
  try {
    await applyBackup(db, backup);
  } catch (e) {
    // Refused (a bad row, the account's rules): nothing was replaced (the restore is atomic), so nothing to undo.
    // Lost on the way back (no connection): the database may have finished it, so the copy stays for Undo
    // restore (0.6.6) — undoing a restore that didn't happen only puts the same data back.
    if (!(e instanceof DomainError && e.code === 'connection')) await safetyCopy.remove();
    throw e;
  }
  if (options.announce === false) {
    useAppStore.getState().invalidateData();
    return;
  }
  const { exportedAt, categories, transactions } = backupSummary(backup);
  await addActivity(db, 'restore', {
    exportedAt: exportedAt.toISOString(),
    categories,
    transactions,
    undoUntil: kept ? new Date(Date.now() + RESTORE_UNDO_MS).toISOString() : null,
  }).catch(() => false);
  useAppStore.getState().invalidateData();
}

export interface RestoreUndo {
  /** When the data that would come back was saved (just before the restore). */
  savedAt: Date;
  /** The last moment "Undo restore" is offered. */
  until: Date;
  categories: number;
  transactions: number;
}

async function readSafetyCopy(): Promise<BackupFile | null> {
  try {
    const text = await safetyCopy.read();
    if (text === null) return null;
    const backup = validateBackup(JSON.parse(text));
    if (Date.now() - new Date(backup.exportedAt).getTime() > RESTORE_UNDO_MS) {
      await safetyCopy.remove();
      return null;
    }
    return backup;
  } catch {
    // Damaged or unreadable: it isn't offered.
    await safetyCopy.remove();
    return null;
  }
}

/** What "Undo restore" would bring back, or null when there's nothing to undo (or it expired). */
export async function getRestoreUndo(): Promise<RestoreUndo | null> {
  const backup = await readSafetyCopy();
  if (!backup) return null;
  const { exportedAt, categories, transactions } = backupSummary(backup);
  return { savedAt: exportedAt, until: new Date(exportedAt.getTime() + RESTORE_UNDO_MS), categories, transactions };
}

/** Puts back the data from before the last restore. One step: afterwards there's nothing left to undo. */
export async function undoRestore(db: Db): Promise<void> {
  const backup = await readSafetyCopy();
  if (!backup) throw new DomainError('backup.nothingToUndo');
  await applyBackup(db, backup);
  await safetyCopy.remove();
  await addActivity(db, 'restore_undone', {}).catch(() => false);
  useAppStore.getState().invalidateData();
}
