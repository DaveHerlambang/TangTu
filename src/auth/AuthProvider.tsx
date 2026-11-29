import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { signInError } from '@/auth/signInError';
import { DomainError } from '@/db/errors';
import { supabase } from '@/db/supabase';
import { forgetSafetyCopy } from '@/services/backup';
import { useAppStore } from '@/store/useAppStore';
import { useDialogStore } from '@/store/useDialogStore';
import { useToastStore } from '@/store/useToastStore';

/**
 * Who is signed in (§4 `sign-in`, §5). `unconfigured`: the build has no Supabase settings. Accounts are made in
 * the project's dashboard (§0.4): there is no sign-up, and no password reset in the app (§14.13).
 */
export type AuthStatus = 'unconfigured' | 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: AuthStatus;
  email: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  /** Signs out and clears this device's account markers. The data stays in the project. */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/**
 * Everything on this device that belongs to the account that was signed in: the safety copy for "Undo restore",
 * the device markers, a pending toast's Undo and an open dialog. Runs on Sign out AND whenever the session ends by
 * itself (revoked in the dashboard, expired, signed out elsewhere) — 0.6.6: before, only Sign out cleared it, so
 * the next account on the device could be offered "Undo restore" with the previous account's data.
 */
async function forgetAccount() {
  useToastStore.setState({ toast: null });
  useDialogStore.setState({ dialog: null });
  await forgetSafetyCopy();
  useAppStore.getState().clearAccountMarkers();
  useAppStore.getState().invalidateData();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(supabase ? 'loading' : 'unconfigured');

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    const apply = (next: Session | null) => {
      if (!alive) return;
      setSession(next);
      setStatus(next ? 'signedIn' : 'signedOut');
    };
    // The saved session is read from the device; no network needed to open the app signed in.
    void client.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') void forgetAccount();
      apply(next);
    });
    // Tokens refresh only while the app is in front (as Supabase advises for React Native).
    const refresh = (state: string) => (state === 'active' ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh());
    refresh(AppState.currentState ?? 'active');
    const sub = AppState.addEventListener('change', refresh);
    return () => {
      alive = false;
      data.subscription.unsubscribe();
      sub.remove();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new DomainError('auth.invalid');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (!error) {
      useAppStore.getState().setLastEmail(email.trim());
      return;
    }
    throw signInError(error);
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    // Local scope: this device only; other devices stay signed in.
    await supabase.auth.signOut({ scope: 'local' });
    // The SIGNED_OUT event runs it too; awaited here so it is done before the sign-in screen shows.
    await forgetAccount();
  }, []);

  const value = useMemo<AuthValue>(() => ({ status, email: session?.user.email ?? null, signIn, signOut }), [status, session, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth outside AuthProvider');
  return value;
}
