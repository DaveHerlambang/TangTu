/**
 * Preferences that travel with the account (0.9.0, §6.5, §11). Before 0.9.0 they lived only on the device, so a
 * reinstalled app (on an iPhone: the Home Screen icon removed and added again) started over with Dark and day 1.
 * Now the theme, language, start day and "count moves" are saved in the account's user metadata in its own
 * Supabase project, with the time they were changed; the newer side wins. Pure (runs under the Node tests).
 */
import type { PersistedPrefs } from '@/store/useAppStore';
import { sanitizePrefs } from '@/utils/sanitizePrefs';

/** Which preferences follow the account. The dev tools' switch stays on the device. */
export const SYNCED_PREF_KEYS = ['defaultTheme', 'language', 'periodStartDay', 'countMoves'] as const;
export type SyncedPrefs = Pick<PersistedPrefs, (typeof SYNCED_PREF_KEYS)[number]>;

/** What the account holds: the preferences and when they were last changed (ISO). */
export interface AccountPrefs {
  prefs: Partial<SyncedPrefs>;
  updatedAt: string;
}

/** The key in the account's user metadata. */
export const ACCOUNT_PREFS_KEY = 'tangtu_prefs';

const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) && !Number.isNaN(Date.parse(v));

export function pickSynced(p: SyncedPrefs): SyncedPrefs {
  return { defaultTheme: p.defaultTheme, language: p.language, periodStartDay: p.periodStartDay, countMoves: p.countMoves };
}

/** The account's preferences from its user metadata, validated like a backup's; null when there are none (yet). */
export function readAccountPrefs(metadata: unknown): AccountPrefs | null {
  if (!metadata || typeof metadata !== 'object') return null;
  const raw = (metadata as Record<string, unknown>)[ACCOUNT_PREFS_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const { prefs, updatedAt } = raw as Record<string, unknown>;
  if (!isIso(updatedAt)) return null;
  const clean = sanitizePrefs(prefs);
  const synced: Partial<SyncedPrefs> = {};
  for (const key of SYNCED_PREF_KEYS) if (clean[key] !== undefined) (synced as Record<string, unknown>)[key] = clean[key];
  return { prefs: synced, updatedAt };
}

export type PrefsSyncPlan = { action: 'apply'; prefs: Partial<SyncedPrefs>; updatedAt: string } | { action: 'push' } | { action: 'none' };

/**
 * What to do when the app meets the account: take the account's preferences (this device never changed its own, or
 * the account's are newer), send this device's (the account has none, or this device's are newer), or nothing.
 */
export function planPrefsSync(localUpdatedAt: string | null, remote: AccountPrefs | null): PrefsSyncPlan {
  if (!remote) return { action: 'push' };
  if (localUpdatedAt === null || Date.parse(remote.updatedAt) > Date.parse(localUpdatedAt)) {
    return { action: 'apply', prefs: remote.prefs, updatedAt: remote.updatedAt };
  }
  if (Date.parse(localUpdatedAt) > Date.parse(remote.updatedAt)) return { action: 'push' };
  return { action: 'none' };
}
