import { useEffect } from 'react';
import { AppState } from 'react-native';

import { fetchAccountPrefs, saveAccountPrefs } from '@/db/prefsRepository';
import { useDb } from '@/hooks/useDbQuery';
import { useAppStore } from '@/store/useAppStore';
import { pickSynced, planPrefsSync } from '@/utils/prefsSync';

/** Changes within this time are sent together (a few taps through the themes is one save). */
const SAVE_DELAY_MS = 800;

/**
 * Keeps the preferences that follow the account in step with it (0.9.0, §11): on sign-in and whenever the app comes
 * back, the newer side wins (a fresh install takes the account's; an account without any takes this device's); a
 * change here is saved to the account shortly after. Offline, nothing breaks: the next open tries again, since this
 * device's change stays the newer one. Runs only while someone is signed in.
 */
export function usePrefsSync() {
  const db = useDb();

  useEffect(() => {
    let alive = true;
    // The account's copy as last seen or sent, so applying it doesn't send it straight back.
    let inStep: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const push = async () => {
      const state = useAppStore.getState();
      let at = state.prefsUpdatedAt;
      if (at === null) {
        at = new Date().toISOString();
        state.setPrefsUpdatedAt(at);
      }
      if (at === inStep) return;
      await saveAccountPrefs(db, pickSynced(useAppStore.getState()), at);
      inStep = at;
    };

    const sync = async () => {
      try {
        const remote = await fetchAccountPrefs(db);
        if (!alive) return;
        const plan = planPrefsSync(useAppStore.getState().prefsUpdatedAt, remote);
        if (plan.action === 'apply') {
          inStep = plan.updatedAt;
          useAppStore.getState().applyAccountPrefs(plan.prefs, plan.updatedAt);
        } else if (plan.action === 'push') {
          await push();
        } else if (remote) {
          inStep = remote.updatedAt;
        }
      } catch {
        // Offline or the session is ending: the next open (or return to the app) tries again.
      }
    };

    void sync();
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void sync();
    });
    const unsubscribe = useAppStore.subscribe((state, prev) => {
      const at = state.prefsUpdatedAt;
      if (at === prev.prefsUpdatedAt || at === null || at === inStep) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void push().catch(() => {}), SAVE_DELAY_MS);
    });
    return () => {
      alive = false;
      appState.remove();
      unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, [db]);
}
