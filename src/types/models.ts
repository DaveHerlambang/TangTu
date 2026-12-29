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
  /** A bill's payment (0.14.0): the bill… (absent or null: an ordinary one). */
  bill_id?: Id | null;
  /** …and the due day it pays, "YYYY-MM-DD". */
  bill_due?: string | null;
  /** Money back (0.15.0): an expense that counts as minus in spending and plus in the balance. Absent: false. */
  refund?: boolean;
  /** An expense that pays a card's old debt (0.15.0, "utang lama"): the card. Absent or null: an ordinary one. */
  old_debt_card_id?: Id | null;
}

export type BillFrequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

/**
 * A bill (0.14.0, §4 "Tagihan"): money paid again and again. A shared subscription shown as a bill (`share_id`)
 * takes its name, logo, price, billing day and end from the share; the repository fills them in.
 */
export interface Bill {
  id: Id;
  /** The shared subscription it shows, or null for a bill of its own. */
  share_id: Id | null;
  name: string;
  /** A key of `src/brands/logos.ts`, or null: the name's first letter. */
  logo: string | null;
  /** Rupiah, > 0. */
  amount: number;
  frequency: BillFrequency;
  /** "YYYY-MM-DD": the first day it is due; every later one is worked out from it. */
  first_due: string;
  /** A monthly bill's day (1–31) when it isn't the first due day's: a share's billing day. */
  month_day: number | null;
  /** Where a payment comes from; null: not chosen yet, the app asks. */
  wallet_id: Id | null;
  category_id: Id | null;
  /** Set when it ended: nothing is due after that day. */
  ended_at: string | null;
  created_at: string;
  /**
   * An installment (0.15.0, cicilan): the price and the number of months; `amount` is a month's part. Null for an
   * ordinary bill. It ends after the last part.
   */
  installment_total?: number | null;
  installment_months?: number | null;
  /** A card bill (0.15.0): its due days up to this day ("YYYY-MM-DD") are recorded, never again. */
  recorded_through?: string | null;
}

/** A transaction that pays a bill's due day. */
export interface BillPayment {
  id: Id;
  bill_id: Id;
  /** "YYYY-MM-DD". */
  bill_due: string;
  amount: number;
  occurred_at: string;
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
  /**
   * Shown as a bill (0.14.0, "Show in Bills"): its bill's own columns; null when it isn't one; absent when the
   * database couldn't say (before the 0.14.0 migration), and then saving leaves it as it is.
   */
  bill?: ShareBill | null;
}

/** A share's bill row (0.14.0): the rest (name, logo, price, day, end) comes from the share. */
export interface ShareBill {
  id: Id;
  /** "YYYY-MM-DD". */
  first_due: string;
  wallet_id: Id | null;
  category_id: Id | null;
  created_at: string;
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
  /** 'card' (0.15.0): a credit card, whose balance goes below zero (what it owes). Chosen once. */
  kind: WalletKind;
  /** A card's statement day, 1–31 (a shorter month's last day); null for a wallet. */
  statement_day: number | null;
  /** A card's days from the statement to the due date (1–60); null for a wallet. */
  due_after_days: number | null;
  /** A card's limit, rupiah; null: none. */
  card_limit: number | null;
  /** What a card owed when it was added ("utang lama"); 0 for a wallet. */
  opening_debt: number;
}

export type WalletKind = 'wallet' | 'card';

/** A card's statement as the bank printed it (0.15.0, "match the statement"). */
export interface CardStatement {
  id: Id;
  wallet_id: Id;
  /** The statement day, "YYYY-MM-DD". */
  closes: string;
  /** The total the bank printed (below zero when the card held money). */
  printed: number;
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
