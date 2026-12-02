import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { kvStorage } from '@/platform/kvStorage';
import { sanitizePrefs } from '@/utils/sanitizePrefs';
import type { LanguagePref } from '@/i18n/core';
import type { ThemeName } from '@/theme/themes';
import { recapHandledThrough } from '@/utils/bellSchedule';
import { DEFAULT_PERIOD_START_DAY } from '@/utils/format';

/** Preferences that travel with a backup file (validated by `sanitizePrefs` on the way in). */
export interface PersistedPrefs {
  /** The app's theme (Settings is the only place it's chosen). */
  defaultTheme: ThemeName;
  /** `system` follows the phone's first language (§6.5). */
  language: LanguagePref;
  /** Day of the month a period starts on, 1–31 (§3). 29–31 clamp to short months' last day. */
  periodStartDay: number;
  devToolsHidden: boolean;
  /**
   * Moves between wallets count as spending (from) and income (to) in one wallet's totals (0.7.0, §5). Off by
   * default: a move is still your money, and counting it makes the month's figures say more went than did.
   */
  countMoves: boolean;
}

/**
 * Markers that belong to this phone only and never travel with a backup: what the bell has
 * already shown, which version / period announcements were already made.
 */
export interface DeviceMarkers {
  /** ISO time the bell was last opened; history newer than this shows the red dot. */
  notificationsSeenAt: string | null;
  /** Last app version whose "What's new" was announced in the bell. */
  lastAnnouncedVersion: string | null;
  /** Last period (key) whose recap was written to the bell. */
  lastRecapPeriod: string | null;
  /** Last year (of periods) whose recap was written to the bell (0.4.1; was the bell's history, which is trimmed). */
  lastYearRecap: number | null;
  /** ISO time the user confirmed a backup was saved (shown in Settings; never a reminder). */
  lastBackupAt: string | null;
  /** The offline version's data on this phone was moved to an account (0.5.0, §11): it is never offered again. */
  legacyMoved: boolean;
  /** "Not now" on Home's offer to move it; Settings still offers it. */
  legacyOfferDismissed: boolean;
  /**
   * The email of the last successful sign-in (0.5.0, owner: "remember me" = remember the email): the sign-in
   * screen starts with it. Kept on sign-out (that's when it's needed); never the password, never in a backup.
   */
  lastEmail: string | null;
  /**
   * When this device last changed a preference that follows the account (0.9.0, ISO): compared with the account's
   * copy to see which is newer. null = never changed here (a fresh install takes the account's).
   */
  prefsUpdatedAt: string | null;
}

type PersistedState = PersistedPrefs & DeviceMarkers;

export const DEFAULT_PREFS: PersistedPrefs = {
  // Dark since 0.6.7 (owner; Cherry Blossom before). A saved choice is kept: this is only for a first start.
  defaultTheme: 'dark',
  language: 'system',
  periodStartDay: DEFAULT_PERIOD_START_DAY,
  devToolsHidden: false,
  countMoves: false,
};

interface AppState extends PersistedState {
  /**
   * Bumped after data changes (writes, a database reset, an Undo) so every mounted `useDbQuery`
   * re-reads. Not persisted.
   */
  dataVersion: number;
  /** The eye: the Home summary is dotted out unless this is true. Never persisted, so it starts hidden. */
  amountsVisible: boolean;
  /** The period Home and Charts show (§8.5); `null` = the current one. Not persisted: each launch starts on now. */
  selectedPeriod: string | null;
  setSelectedPeriod: (key: string | null) => void;
  /**
   * The wallet Home and Charts show (0.7.0): a wallet's id, `'all'`, or `null` = the main wallet. Not persisted:
   * each launch opens on the main wallet (owner).
   */
  selectedWallet: string | null;
  setSelectedWallet: (wallet: string | null) => void;
  setCountMoves: (count: boolean) => void;
  /**
   * A category just made from the add-transaction form's "+ New" tile; the form selects it when it
   * regains focus, then clears this. Not persisted.
   */
  pickedCategoryId: string | null;
  setPickedCategoryId: (id: string | null) => void;
  setAmountsVisible: (visible: boolean) => void;
  setDefaultTheme: (name: ThemeName) => void;
  setLanguage: (language: LanguagePref) => void;
  setPeriodStartDay: (day: number) => void;
  setDevToolsHidden: (hidden: boolean) => void;
  /** Applies preferences from a restored backup (already sanitized); a change made here, so it goes to the account. */
  applyPrefs: (prefs: Partial<PersistedPrefs>) => void;
  /** Applies the account's preferences (0.9.0), keeping the account's time so they aren't sent straight back. */
  applyAccountPrefs: (prefs: Partial<PersistedPrefs>, updatedAt: string) => void;
  /** This device's preferences were saved to the account without a change here (a first sync). */
  setPrefsUpdatedAt: (iso: string) => void;
  /** The bell was opened: everything in the history counts as seen. */
  markNotificationsSeen: () => void;
  setLastAnnouncedVersion: (version: string) => void;
  setLastRecapPeriod: (period: string) => void;
  setLastYearRecap: (year: number) => void;
  setLastBackupAt: (iso: string) => void;
  setLegacyMoved: () => void;
  setLastEmail: (email: string) => void;
  dismissLegacyOffer: () => void;
  /**
   * Signing out (§5): the account's markers on this device go, so the next account starts clean. What isn't the
   * account's stays: the preferences, the last announced version, the offline data's state.
   */
  clearAccountMarkers: () => void;
  invalidateData: () => void;
}

/** Preferences applied over the state; a new start day moves the recap marker to the new rule (§8.7). */
function withPrefs(s: PersistedPrefs, prefs: Partial<PersistedPrefs>): Partial<PersistedState> {
  return prefs.periodStartDay !== undefined && prefs.periodStartDay !== s.periodStartDay
    ? { ...prefs, lastRecapPeriod: recapHandledThrough(prefs.periodStartDay) }
    : prefs;
}

/**
 * UI preferences and device markers only. Domain data (categories, transactions, the bell) lives in the
 * account's Supabase project (since 0.5.0) and is read through hooks, so there is a single source of truth.
 */
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      notificationsSeenAt: null,
      lastAnnouncedVersion: null,
      lastRecapPeriod: null,
      lastYearRecap: null,
      lastBackupAt: null,
      legacyMoved: false,
      legacyOfferDismissed: false,
      lastEmail: null,
      prefsUpdatedAt: null,
      dataVersion: 0,
      amountsVisible: false,
      selectedPeriod: null,
      setSelectedPeriod: (selectedPeriod) => set({ selectedPeriod }),
      selectedWallet: null,
      setSelectedWallet: (selectedWallet) => set({ selectedWallet }),
      // Preferences that follow the account note when they changed here (0.9.0), so the newer side wins.
      setCountMoves: (countMoves) => set({ countMoves, prefsUpdatedAt: new Date().toISOString() }),
      pickedCategoryId: null,
      setPickedCategoryId: (pickedCategoryId) => set({ pickedCategoryId }),
      setAmountsVisible: (amountsVisible) => set({ amountsVisible }),
      setDefaultTheme: (defaultTheme) => set({ defaultTheme, prefsUpdatedAt: new Date().toISOString() }),
      setLanguage: (language) => set({ language, prefsUpdatedAt: new Date().toISOString() }),
      // Period keys mean other dates under another start day: the recap marker moves to the new rule (§8.7).
      setPeriodStartDay: (periodStartDay) =>
        set((s) =>
          s.periodStartDay === periodStartDay
            ? {}
            : { periodStartDay, lastRecapPeriod: recapHandledThrough(periodStartDay), prefsUpdatedAt: new Date().toISOString() },
        ),
      setDevToolsHidden: (devToolsHidden) => set({ devToolsHidden }),
      applyPrefs: (prefs) => set((s) => ({ ...withPrefs(s, prefs), prefsUpdatedAt: new Date().toISOString() })),
      applyAccountPrefs: (prefs, updatedAt) => set((s) => ({ ...withPrefs(s, prefs), prefsUpdatedAt: updatedAt })),
      setPrefsUpdatedAt: (prefsUpdatedAt) => set({ prefsUpdatedAt }),
      markNotificationsSeen: () => set({ notificationsSeenAt: new Date().toISOString() }),
      setLastAnnouncedVersion: (lastAnnouncedVersion) => set({ lastAnnouncedVersion }),
      setLastRecapPeriod: (lastRecapPeriod) => set({ lastRecapPeriod }),
      setLastYearRecap: (lastYearRecap) => set({ lastYearRecap }),
      setLastBackupAt: (lastBackupAt) => set({ lastBackupAt }),
      setLegacyMoved: () => set({ legacyMoved: true }),
      setLastEmail: (lastEmail) => set({ lastEmail }),
      dismissLegacyOffer: () => set({ legacyOfferDismissed: true }),
      clearAccountMarkers: () =>
        set({
          // The next account's own preferences win when it signs in (0.9.0); one without any takes this device's.
          prefsUpdatedAt: null,
          notificationsSeenAt: null,
          lastRecapPeriod: null,
          lastYearRecap: null,
          lastBackupAt: null,
          selectedPeriod: null,
          selectedWallet: null,
          amountsVisible: false,
        }),
      invalidateData: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
    }),
    {
      name: 'tangtu-ui',
      // Synchronous on both platforms (expo-sqlite's key-value store; localStorage on the web), so zustand
      // hydrates before the first render and the saved theme shows immediately instead of flashing the default.
      storage: createJSONStorage(() => kvStorage),
      // Bump `version` and handle the old shape in `migrate` whenever a persisted key is renamed
      // or its meaning changes. New keys need no bump: missing keys take their defaults.
      version: 1,
      migrate: (persisted) => (persisted ?? {}) as PersistedState,
      // Saved preferences go through the same validation as a backup file, so an unknown theme or
      // language falls back to the default instead of breaking the app.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PersistedState>;
        const markers: Partial<DeviceMarkers> = {
          notificationsSeenAt: saved.notificationsSeenAt ?? null,
          lastAnnouncedVersion: saved.lastAnnouncedVersion ?? null,
          lastRecapPeriod: saved.lastRecapPeriod ?? null,
          lastYearRecap: typeof saved.lastYearRecap === 'number' ? saved.lastYearRecap : null,
          lastBackupAt: saved.lastBackupAt ?? null,
          legacyMoved: saved.legacyMoved === true,
          legacyOfferDismissed: saved.legacyOfferDismissed === true,
          lastEmail: typeof saved.lastEmail === 'string' && saved.lastEmail.length <= 320 ? saved.lastEmail : null,
          prefsUpdatedAt: typeof saved.prefsUpdatedAt === 'string' && !Number.isNaN(Date.parse(saved.prefsUpdatedAt)) ? saved.prefsUpdatedAt : null,
        };
        return { ...current, ...markers, ...sanitizePrefs(saved) };
      },
      partialize: ({
        defaultTheme,
        language,
        periodStartDay,
        devToolsHidden,
        countMoves,
        notificationsSeenAt,
        lastAnnouncedVersion,
        lastRecapPeriod,
        lastYearRecap,
        lastBackupAt,
        legacyMoved,
        legacyOfferDismissed,
        lastEmail,
        prefsUpdatedAt,
      }): PersistedState => ({
        defaultTheme,
        language,
        periodStartDay,
        devToolsHidden,
        countMoves,
        notificationsSeenAt,
        lastAnnouncedVersion,
        lastRecapPeriod,
        lastYearRecap,
        lastBackupAt,
        legacyMoved,
        legacyOfferDismissed,
        lastEmail,
        prefsUpdatedAt,
      }),
    },
  ),
);
