import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useDb } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { runAutoBackup } from '@/services/backup';
import { useAppStore } from '@/store/useAppStore';
import { showToast } from '@/store/useToastStore';

/** How often, at most, the app looks whether a backup is due (on opening it and on coming back to it). */
const CHECK_GAP_MS = 60 * 60 * 1000;

/**
 * The automatic backup (0.13.0, §11; owner: every 2 weeks): on sign-in and whenever the app comes back, at most once
 * an hour, a backup is saved to the Database if the newest one is 14 days old or there is none. It doesn't ask
 * (nothing nags, §1); a calm toast says it was saved, and it is in the list as "Automatic". Offline, or a database
 * without the 0.13.0 migration: nothing happens, and a later open tries again. Runs only while someone is signed in.
 */
export function useAutoBackup() {
  const db = useDb();
  const { t } = useT();
  const say = useRef(t);
  useEffect(() => {
    say.current = t;
  }, [t]);

  useEffect(() => {
    let alive = true;
    let running = false;
    let lastCheck = 0;

    const check = async () => {
      if (running || Date.now() - lastCheck < CHECK_GAP_MS) return;
      running = true;
      lastCheck = Date.now();
      try {
        const made = await runAutoBackup(db);
        if (made && alive) {
          showToast({ message: say.current('toast.backup.auto') });
          useAppStore.getState().invalidateData();
        }
      } catch {
        // Offline, signed out on the way, or the database without the migration: the next check tries again.
      } finally {
        running = false;
      }
    };

    void check();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [db]);
}
