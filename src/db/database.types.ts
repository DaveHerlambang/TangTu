/**
 * The online schema's types (supabase/migrations), in the shape `supabase gen types typescript` writes.
 * Written by hand for 0.5.0 (wallets and moves added by hand in 0.7.0, shares in 0.11.0, backups in 0.13.0, bills in 0.14.0,
 * cards in 0.15.0); regenerate with the CLI against the development project when the schema changes
 * (`npx supabase gen types typescript --project-id <ref> --schema public`), and keep the two in step.
 */
type CategoryRow = {
  id: string;
  user_id: string;
  name: string | null;
  template_key: string | null;
  kind: string;
  icon: string;
  tint: string;
  position: number;
  archived_at: string | null;
  created_at: string;
};

type TransactionRow = {
  id: string;
  user_id: string;
  kind: string;
  amount: number;
  currency: string;
  category_id: string;
  wallet_id: string;
  note: string;
  occurred_at: string;
  created_at: string;
  updated_at: string;
  /** A payment for a shared subscription (0.11.0): the member it came from and how many months it settles. */
  share_member_id: string | null;
  share_months: number | null;
  /** A bill's payment (0.14.0): the bill and the due day ("YYYY-MM-DD") it pays. */
  bill_id: string | null;
  bill_due: string | null;
  /** Money back on a card or a wallet (0.15.0): an expense that counts as minus. */
  refund: boolean;
  /** An expense that pays a card's old debt (0.15.0): the card. */
  old_debt_card_id: string | null;
  old_debt_card_kind: string;
};

/** A bill (0.14.0). A shared subscription's bill (`share_id`) has no name, logo, amount or frequency of its own. */
type BillRow = {
  id: string;
  user_id: string;
  share_id: string | null;
  name: string | null;
  logo: string | null;
  amount: number | null;
  frequency: string | null;
  first_due: string;
  wallet_id: string | null;
  category_id: string | null;
  category_kind: string;
  ended_at: string | null;
  created_at: string;
  /** An installment (0.15.0): the price and the number of months. */
  installment_total: number | null;
  installment_months: number | null;
  /** A card bill's due days up to this day are recorded (0.15.0). */
  recorded_through: string | null;
};

type WalletRow = {
  id: string;
  user_id: string;
  name: string | null;
  is_main: boolean;
  icon: string;
  tint: string;
  position: number;
  start_balance: number;
  balance_since: string | null;
  archived_at: string | null;
  created_at: string;
  /** 'wallet' or 'card' (0.15.0); a card's fields are null / 0 for a wallet. */
  kind: string;
  statement_day: number | null;
  due_after_days: number | null;
  card_limit: number | null;
  opening_debt: number;
};

/** A card's statement as the bank printed it (0.15.0). */
type CardStatementRow = {
  id: string;
  user_id: string;
  wallet_id: string;
  wallet_kind: string;
  closes: string;
  printed: number;
  created_at: string;
};

type MoveRow = {
  id: string;
  user_id: string;
  from_wallet_id: string;
  to_wallet_id: string;
  amount: number;
  note: string;
  occurred_at: string;
  created_at: string;
  updated_at: string;
  from_wallet_kind: string;
};

type ShareRow = {
  id: string;
  user_id: string;
  name: string;
  logo: string | null;
  billing_day: number;
  price: number;
  slots: number;
  wallet_id: string | null;
  category_id: string | null;
  category_kind: string;
  ended_at: string | null;
  created_at: string;
};

type ShareMemberRow = {
  id: string;
  user_id: string;
  share_id: string;
  name: string;
  start_month: string;
  end_month: string | null;
  position: number;
  created_at: string;
};

type ShareAmountRow = {
  user_id: string;
  member_id: string;
  from_month: string;
  amount: number;
};

type ActivityRow = {
  id: string;
  user_id: string;
  kind: string;
  params: Json;
  ref_type: string | null;
  ref_id: string | null;
  dedupe_key: string | null;
  created_at: string;
};

type BackupRow = {
  id: string;
  user_id: string;
  kind: string;
  created_at: string;
  app_version: string;
  schema_version: number;
  summary: Json;
  size_bytes: number;
  data: Json;
};

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type Database = {
  public: {
    Tables: {
      categories: {
        Row: CategoryRow;
        Insert: Optional<CategoryRow, 'id' | 'user_id' | 'name' | 'template_key' | 'position' | 'archived_at' | 'created_at'>;
        Update: Partial<CategoryRow>;
        Relationships: [];
      };
      transactions: {
        Row: TransactionRow;
        Insert: Optional<
          TransactionRow,
          | 'id'
          | 'user_id'
          | 'currency'
          | 'note'
          | 'wallet_id'
          | 'created_at'
          | 'updated_at'
          | 'share_member_id'
          | 'share_months'
          | 'bill_id'
          | 'bill_due'
          | 'refund'
          | 'old_debt_card_id'
          | 'old_debt_card_kind'
        >;
        Update: Partial<TransactionRow>;
        Relationships: [
          {
            foreignKeyName: 'transactions_category_fkey';
            columns: ['category_id', 'user_id', 'kind'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id', 'user_id', 'kind'];
          },
          {
            foreignKeyName: 'transactions_wallet_fkey';
            columns: ['wallet_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'wallets';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      wallets: {
        Row: WalletRow;
        Insert: Optional<
          WalletRow,
          | 'id'
          | 'user_id'
          | 'name'
          | 'is_main'
          | 'icon'
          | 'tint'
          | 'position'
          | 'start_balance'
          | 'balance_since'
          | 'archived_at'
          | 'created_at'
          | 'kind'
          | 'statement_day'
          | 'due_after_days'
          | 'card_limit'
          | 'opening_debt'
        >;
        Update: Partial<WalletRow>;
        Relationships: [];
      };
      moves: {
        Row: MoveRow;
        Insert: Optional<MoveRow, 'id' | 'user_id' | 'note' | 'created_at' | 'updated_at' | 'from_wallet_kind'>;
        Update: Partial<MoveRow>;
        Relationships: [
          {
            foreignKeyName: 'moves_from_fkey';
            columns: ['from_wallet_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'wallets';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'moves_to_fkey';
            columns: ['to_wallet_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'wallets';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      shares: {
        Row: ShareRow;
        Insert: Optional<ShareRow, 'id' | 'user_id' | 'logo' | 'wallet_id' | 'category_id' | 'category_kind' | 'ended_at' | 'created_at'>;
        Update: Partial<ShareRow>;
        Relationships: [];
      };
      share_members: {
        Row: ShareMemberRow;
        Insert: Optional<ShareMemberRow, 'id' | 'user_id' | 'end_month' | 'position' | 'created_at'>;
        Update: Partial<ShareMemberRow>;
        Relationships: [];
      };
      share_amounts: {
        Row: ShareAmountRow;
        Insert: Optional<ShareAmountRow, 'user_id'>;
        Update: Partial<ShareAmountRow>;
        Relationships: [];
      };
      bills: {
        Row: BillRow;
        Insert: Optional<
          BillRow,
          | 'id'
          | 'user_id'
          | 'share_id'
          | 'name'
          | 'logo'
          | 'amount'
          | 'frequency'
          | 'wallet_id'
          | 'category_id'
          | 'category_kind'
          | 'ended_at'
          | 'created_at'
          | 'installment_total'
          | 'installment_months'
          | 'recorded_through'
        >;
        Update: Partial<BillRow>;
        Relationships: [
          {
            foreignKeyName: 'bills_share_fkey';
            columns: ['share_id', 'user_id'];
            isOneToOne: true;
            referencedRelation: 'shares';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      card_statements: {
        Row: CardStatementRow;
        Insert: Optional<CardStatementRow, 'id' | 'user_id' | 'wallet_kind' | 'created_at'>;
        Update: Partial<CardStatementRow>;
        Relationships: [];
      };
      backups: {
        Row: BackupRow;
        Insert: Optional<BackupRow, 'id' | 'user_id' | 'created_at'>;
        Update: Partial<BackupRow>;
        Relationships: [];
      };
      activity: {
        Row: ActivityRow;
        Insert: Optional<ActivityRow, 'id' | 'user_id' | 'params' | 'ref_type' | 'ref_id' | 'dedupe_key' | 'created_at'>;
        Update: Partial<ActivityRow>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      categories_by_use: {
        Args: { p_kind: string; p_since: string; p_until: string };
        Returns: CategoryRow[];
        SetofOptions: { from: '*'; to: 'categories'; isOneToOne: false; isSetofReturn: true };
      };
      used_categories: {
        Args: never;
        Returns: CategoryRow[];
        SetofOptions: { from: '*'; to: 'categories'; isOneToOne: false; isSetofReturn: true };
      };
      search_transactions: {
        Args: {
          p_text: string;
          p_name_ids: string[];
          p_category_ids: string[];
          p_start: string | null;
          p_end: string | null;
          p_limit: number;
        };
        Returns: TransactionRow[];
        SetofOptions: { from: '*'; to: 'transactions'; isOneToOne: false; isSetofReturn: true };
      };
      search_wallet_transactions: {
        Args: {
          p_text: string;
          p_name_ids: string[];
          p_category_ids: string[];
          p_start: string | null;
          p_end: string | null;
          p_limit: number;
          p_wallet: string | null;
        };
        Returns: TransactionRow[];
        SetofOptions: { from: '*'; to: 'transactions'; isOneToOne: false; isSetofReturn: true };
      };
      replace_all_data:
        | { Args: { p_categories: Json; p_transactions: Json }; Returns: undefined }
        | { Args: { p_categories: Json; p_transactions: Json; p_wallets: Json; p_moves: Json }; Returns: undefined }
        | {
            Args: {
              p_categories: Json;
              p_transactions: Json;
              p_wallets: Json;
              p_moves: Json;
              p_shares: Json;
              p_share_members: Json;
              p_share_amounts: Json;
            };
            Returns: undefined;
          }
        | {
            Args: {
              p_categories: Json;
              p_transactions: Json;
              p_wallets: Json;
              p_moves: Json;
              p_shares: Json;
              p_share_members: Json;
              p_share_amounts: Json;
              p_bills: Json;
            };
            Returns: undefined;
          }
        | {
            Args: {
              p_categories: Json;
              p_transactions: Json;
              p_wallets: Json;
              p_moves: Json;
              p_shares: Json;
              p_share_members: Json;
              p_share_amounts: Json;
              p_bills: Json;
              p_card_statements: Json;
            };
            Returns: undefined;
          };
      record_bill_dues: { Args: { p_bill: string; p_dues: Json; p_through: string }; Returns: string[] };
      match_card_statement: { Args: { p_wallet: string; p_closes: string; p_printed: number; p_money: Json }; Returns: string | null };
      put_share:
        | { Args: { p_share: Json; p_members: Json; p_amounts: Json }; Returns: string }
        | { Args: { p_share: Json; p_members: Json; p_amounts: Json; p_bill: Json }; Returns: string };
      save_backup: {
        Args: { p_kind: string; p_app_version: string; p_summary: Json; p_size_bytes: number; p_data: Json; p_keep_days: number };
        Returns: string;
      };
      ensure_main_wallet: { Args: never; Returns: string };
      account_money_total: { Args: never; Returns: string };
      wallet_balances: { Args: never; Returns: { wallet_id: string; balance: number }[] };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
