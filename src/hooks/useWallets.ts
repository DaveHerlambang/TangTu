import { useCallback, useMemo } from 'react';

import type { Db } from '@/db/db';
import { ensureMainWallet, listWallets, walletBalances } from '@/db/walletsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import type { Id, Wallet } from '@/types/models';
import { walletName } from '@/utils/walletNames';

async function loadWallets(db: Db): Promise<{ list: Wallet[]; balances: Map<Id, number> }> {
  let list = await listWallets(db);
  // A new account (or one restored empty) has no main wallet yet: make it, so there is always one to open on.
  if (!list.some((w) => w.is_main)) {
    await ensureMainWallet(db);
    list = await listWallets(db);
  }
  return { list, balances: await walletBalances(db) };
}

/**
 * The account's active wallets with their balances, and the one Home and Charts show (0.7.0, §4): the main wallet
 * unless another (or "All wallets") was picked since launch. `walletId` is what a read filters on: a wallet's id,
 * or `undefined` for every wallet. `ready` is false until the wallets are read (reads wait for it, so Home never
 * shows "all" for a moment before the main wallet is known).
 */
export function useWallets() {
  const query = useDbQuery(loadWallets);
  const translator = useT();
  const picked = useAppStore((s) => s.selectedWallet);
  const select = useAppStore((s) => s.setSelectedWallet);
  const list = useMemo(() => query.data?.list ?? [], [query.data]);
  const balances = useMemo(() => query.data?.balances ?? new Map<Id, number>(), [query.data]);
  const main = list.find((w) => w.is_main) ?? null;
  const isAll = picked === 'all';
  const current = isAll ? null : (list.find((w) => w.id === picked) ?? main);
  const name = useCallback((w: Pick<Wallet, 'name'>) => walletName(w, translator), [translator]);
  return {
    ...query,
    wallets: list,
    balances,
    main,
    /** The shown wallet; null for "All wallets" (or before they're read). */
    current,
    isAll,
    ready: query.data !== undefined,
    walletId: isAll ? undefined : (current?.id ?? undefined),
    /** Pick a wallet (`'all'` for every wallet); the main wallet is stored as `null`, the default. */
    select: useCallback((id: Id | 'all') => select(id !== 'all' && id === main?.id ? null : id), [select, main]),
    name,
    /** Σ of every active wallet's balance. */
    total: list.reduce((sum, w) => sum + (balances.get(w.id) ?? 0), 0),
  };
}

export type WalletsState = ReturnType<typeof useWallets>;
