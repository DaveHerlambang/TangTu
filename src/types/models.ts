import type { CategoryIcon, TemplateKey } from '@/constants/categories';
import type { TintKey } from '@/theme/themes';

import type { Currency } from '@/utils/money';

export type CategoryKind = 'EXPENSE' | 'INCOME';

/** A row's id: a UUID made by the database (since 0.5.0; whole numbers before, on the phone). */
export type Id = string;

/** A row of `Transactions` (§3). */
export interface Transaction {
  id: Id;
  kind: CategoryKind;
  /** > 0, in the smallest unit of `currency`; the sign comes from `kind`. */
  amount: number;
  currency: Currency;
  category_id: Id;
  /** The wallet it was paid from or came into (since 0.7.0). */
  wallet_id: Id;
  /** '' when there is none. */
  note: string;
  /** ISO UTC; "today", periods and display use device local time. */
  occurred_at: string;
  created_at: string;
  updated_at: string;
}

/**
 * A row of `wallets` (0.7.0, §3): where money is kept — a bank account, savings, cash. Every account has one main
 * wallet (`is_main`): the app opens on it and it is never archived; its `name` may be NULL (named from the
 * dictionary, so it follows the language until renamed).
 */
export interface Wallet {
  id: Id;
  name: string | null;
  is_main: boolean;
  icon: CategoryIcon;
  tint: TintKey;
  position: number;
  /** Rupiah, a whole number ≥ 0, as the user typed it. */
  start_balance: number;
  /** ISO UTC: the balance counts what happened from here on. NULL = not set yet (everything counts). */
  balance_since: string | null;
  archived_at: string | null;
  created_at: string;
}

/**
 * A row of `moves` (0.7.0): money taken from one wallet to another of the same account. It changes both balances
 * and is neither spending nor income, unless the `countMoves` preference says to count it.
 */
export interface Move {
  id: Id;
  from_wallet_id: Id;
  to_wallet_id: Id;
  /** Rupiah, > 0. */
  amount: number;
  note: string;
  occurred_at: string;
  created_at: string;
  updated_at: string;
}

/** A transaction with its category, as lists and summaries use it. */
export interface TransactionWithCategory extends Transaction {
  category: Category;
}
export const CATEGORY_KINDS: readonly CategoryKind[] = ['EXPENSE', 'INCOME'];

/** A row of `Categories` (§3). */
export interface Category {
  id: Id;
  /** What the user typed. NULL = an untouched template category, named from the dictionary (§6.5). */
  name: string | null;
  /** The §7.3 template it was made from; NULL for a category made from scratch. */
  template_key: TemplateKey | null;
  kind: CategoryKind;
  /** Base Ionicons name from §7.2 (drawn as `<icon>-outline`). */
  icon: CategoryIcon;
  tint: TintKey;
  position: number;
  /** NULL = active. Archived categories leave the pickers but stay themselves in history. */
  archived_at: string | null;
  created_at: string;
}
