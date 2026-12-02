/**
 * The account's preferences (0.9.0, §11): kept in the signed-in user's metadata in the account's own Supabase
 * project, so they come back on any device after signing in. No table and no migration; only the user can change
 * their own metadata.
 */
import type { Db } from '@/db/db';
import { ACCOUNT_PREFS_KEY, readAccountPrefs, type AccountPrefs, type SyncedPrefs } from '@/utils/prefsSync';

/** The account's saved preferences, read fresh from the server (another device may have changed them). */
export async function fetchAccountPrefs(db: Db): Promise<AccountPrefs | null> {
  const { data, error } = await db.auth.getUser();
  if (error) throw error;
  return readAccountPrefs(data.user?.user_metadata);
}

/** Saves this device's preferences to the account, with the time they were changed. */
export async function saveAccountPrefs(db: Db, prefs: SyncedPrefs, updatedAt: string): Promise<void> {
  const { error } = await db.auth.updateUser({ data: { [ACCOUNT_PREFS_KEY]: { prefs, updatedAt } } });
  if (error) throw error;
}
