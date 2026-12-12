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
  /** A payment for a shared subscription (0.11.0): the member it came from… (absent or null: an ordinary one). */
  share_member_id?: Id | null;
  /** …and how many of their months it settles, oldest first. */
  share_months?: number | null;
}

/**
 * A row of `shares` (0.11.0, §4): a subscription the owner pays, whose members pay their part back every month.
 * Its own charge is not recorded here (it is logged as usual, e.g. on the credit card).
 */
export interface Share {
  id: Id;
  name: string;
  /** A key of `src/brands/logos.ts`, or null: the name's first letter. */
  logo: string | null;
  /** 1–31; in a shorter month the bill falls on its last day. */
  billing_day: number;
  /** Rupiah a month, > 0. */
  price: number;
  slots: number;
  /** Where a payment goes; null when that wallet or category was deleted (the main wallet, or ask). */
  wallet_id: Id | null;
  category_id: Id | null;
  /** Set when it ended: no new months are owed after it. */
  ended_at: string | null;
  created_at: string;
}

/** From the bill of `from_month` ("YYYY-MM") on, the member pays `amount` (until a later row). */
export interface ShareAmount {
  from_month: string;
  amount: number;
}

/** A row of `share_members` (0.11.0): a name, not an account. */
export interface ShareMember {
  id: Id;
  share_id: Id;
  name: string;
  /** "YYYY-MM": the first month billed. */
  start_month: string;
  /** "YYYY-MM": the last month billed; null while they're still in. */
  end_month: string | null;
  position: number;
  created_at: string;
  /** Oldest first; never empty for a saved member. */
  amounts: ShareAmount[];
  /** Months settled by payments (the sum of their transactions' `share_months`). */
  paid_months: number;
}

export interface ShareWithMembers extends Share {
  members: ShareMember[];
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
