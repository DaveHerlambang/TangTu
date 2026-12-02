import { useEffect } from 'react';
import { AppState } from 'react-native';

import { fetchAccountPrefs, saveAccountPrefs } from '@/db/prefsRepository';
import { useDb } from '@/hooks/useDbQuery';
import { useAppStore } from '@/store/useAppStore';
import { pickSynced, planPrefsSync } from '@/utils/prefsSync';

/**
 * Keeps the preferences that follow the account in step with it (0.9.0, §11): on sign-in and whenever the app comes
 * back, the newer side wins (a fresh install takes the account's; an account without any takes this device's); a
 * change here is saved to the account at once (0.9.1: it waited 0.8 s, and an iPhone app closed right after picking
 * a theme never sent it), again when the app goes to the background if one is still pending, and changes made while
 * a save is on its way follow right after it. Offline, nothing breaks: the next open tries again, since this
 * device's change stays the newer one. Runs only while someone is signed in.
 */
export function usePrefsSync() {
  const db = useDb();

  useEffect(() => {
    let alive = true;
    // The account's copy as last seen or sent, so applying it doesn't send it straight back.
    let inStep: string | null = null;
    // One save at a time; a change made meanwhile is sent as soon as it finishes (always the latest values).
    let saving: Promise<void> | null = null;
    let again = false;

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

    const save = () => {
      if (saving) {
        again = true;
        return;
      }
      saving = push()
        .catch(() => {
          // Offline: this device's change stays the newer one and goes up on the next open.
        })
        .finally(() => {
          saving = null;
          if (again && alive) {
            again = false;
            save();
          }
        });
    };
    const pending = () => {
      const at = useAppStore.getState().prefsUpdatedAt;
      return at !== null && at !== inStep;
    };

    void sync();
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') void sync();
      // Leaving the app: send what hasn't gone yet (an iPhone may stop the page any moment now).
      else if (pending()) save();
    });
    const unsubscribe = useAppStore.subscribe((state, prev) => {
      const at = state.prefsUpdatedAt;
      if (at === prev.prefsUpdatedAt || at === null || at === inStep) return;
      save();
    });
    return () => {
      alive = false;
      appState.remove();
      unsubscribe();
    };
  }, [db]);
}
