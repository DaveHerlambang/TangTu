import Constants from 'expo-constants';

import { findRelease } from '@/constants/releaseNotes';
import { addActivity, buildRecap, buildTanggalTua, buildYearRecap, hasActivity, type RowsIn } from '@/db/activityRepository';
import { loadBillsBetween } from '@/db/billsRepository';
import type { Db } from '@/db/db';
import { listShares } from '@/db/sharesRepository';
import { hasAnyTransactions, listTransactions } from '@/db/transactionsRepository';
import { useAppStore } from '@/store/useAppStore';
import { billsStillDue, periodDays } from '@/utils/bills';
import { localDayKey, periodKey, shiftPeriodKey } from '@/utils/format';
import { recapDedupeKey, yearToRecap } from '@/utils/bellSchedule';
import { DEFAULT_CURRENCY } from '@/utils/money';
import { shareBell } from '@/utils/shares';

/**
 * Things the app tells you about in the bell (§8.7) — in-app only, never an OS notification. Each one
 * is written once. Checked at launch and when the app comes back to the foreground.
 */

/** The account's transactions in a range, for the recap builders. */
const rowsIn =
  (db: Db): RowsIn =>
  (range) =>
    listTransactions(db, range);

/** The version this build is. */
export const appVersion = (): string => Constants.expoConfig?.version ?? '';

/**
 * When a new period has started, writes the recap of the one that just ended — once. A period with
 * nothing logged (e.g. the app was only just installed) gets no recap.
 */
export async function logPeriodRecapIfDue(db: Db, now: Date = new Date()): Promise<boolean> {
  const store = useAppStore.getState();
  const previous = shiftPeriodKey(periodKey(now, store.periodStartDay), -1);
  if (store.lastRecapPeriod !== null && store.lastRecapPeriod >= previous) return false;
  // Marked handled only once it is done (0.6.6): a launch without a connection used to mark it first and lose the
  // recap for good. Running twice can't add it twice: the dedupe key does that.
  const recap = await buildRecap(rowsIn(db), previous, store.periodStartDay, DEFAULT_CURRENCY);
  const added = recap ? await addActivity(db, 'recap', recap, { dedupeKey: recapDedupeKey(store.periodStartDay, previous), now }) : false;
  store.setLastRecapPeriod(previous);
  return added;
}

/**
 * The first launch of a new version adds "What's new" to the bell. A fresh install (no version
 * recorded and no data) just remembers the version: nothing is new to someone who never saw the old one.
 */
export async function announceNewVersionIfNeeded(db: Db, version: string = appVersion()): Promise<boolean> {
  const store = useAppStore.getState();
  if (!version || store.lastAnnouncedVersion === version) return false;
  const fresh = store.lastAnnouncedVersion === null && !(await hasAnyTransactions(db));
  const added = fresh || !findRelease(version) ? false : await addActivity(db, 'whats_new', { version }, { dedupeKey: `whatsnew:${version}` });
  // After the write (0.6.6), so a failed one is tried again on the next launch.
  store.setLastAnnouncedVersion(version);
  return added;
}

/**
 * "Tanggal tua": once per period, in its last `TANGGAL_TUA_DAYS` days, when there is income and something
 * left (`buildTanggalTua` decides). Checked on every launch in those days until it applies.
 */
export async function logTanggalTuaIfDue(db: Db, now: Date = new Date()): Promise<boolean> {
  const { periodStartDay } = useAppStore.getState();
  const period = periodKey(now, periodStartDay);
  // With the start day in it: the same key means other dates under another start day (as for recaps).
  const dedupeKey = `tanggaltua:${periodStartDay}:${period}`;
  if (await hasActivity(db, dedupeKey)) return false;
  // Bills not paid yet come off "left", as on Home (0.14.0): every wallet's, like the bell's totals.
  const billsDue = async () => {
    const { from, to } = periodDays(period, periodStartDay);
    const { bills, payments } = await loadBillsBetween(db, from, to);
    return billsStillDue(bills, payments, { key: period, startDay: periodStartDay }, localDayKey(now));
  };
  const params = await buildTanggalTua(rowsIn(db), period, periodStartDay, DEFAULT_CURRENCY, now, billsDue);
  return params ? addActivity(db, 'tanggal_tua', params, { dedupeKey, now }) : false;
}

/**
 * The recap of last year's periods, once, early in the new year (`yearToRecap`); nothing for a year with no
 * data. "Once" is a device marker, not the bell's history, which is trimmed after 60 days (0.4.1, B2).
 */
export async function logYearRecapIfDue(db: Db, now: Date = new Date()): Promise<boolean> {
  const store = useAppStore.getState();
  const year = yearToRecap(periodKey(now, store.periodStartDay), store.lastYearRecap);
  if (year === null) return false;
  const params = await buildYearRecap(rowsIn(db), year, store.periodStartDay, DEFAULT_CURRENCY);
  if (!params) return false;
  const added = await addActivity(db, 'year_recap', params, { dedupeKey: `year:${year}`, now });
  store.setLastYearRecap(year);
  return added;
}

/**
 * Shared subscriptions (0.11.0): once a share's bill day has come and someone hasn't paid, one note per share
 * per billed month naming them (`shareBell`). Nothing when everyone paid; nothing for ended shares.
 */
export async function logSharesDueIfAny(db: Db, now: Date = new Date()): Promise<boolean> {
  let added = false;
  for (const share of await listShares(db)) {
    const note = shareBell(share, now);
    if (note && (await addActivity(db, 'share_due', note.params, { dedupeKey: note.dedupeKey, now }))) added = true;
  }
  return added;
}

/** Runs every "something is due" check. Resolves whether anything was added. */
export async function runActivityChecks(db: Db, now: Date = new Date()): Promise<boolean> {
  const results = [
    await announceNewVersionIfNeeded(db),
    await logYearRecapIfDue(db, now),
    await logPeriodRecapIfDue(db, now),
    await logTanggalTuaIfDue(db, now),
    await logSharesDueIfAny(db, now),
  ];
  return results.some(Boolean);
}
