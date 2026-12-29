/**
 * Business-rule violations that are safe to show to the user. They carry a code (and params), not a
 * sentence: the screen turns `error.<code>` into text in the current language (§6.5).
 */
export type DomainErrorCode =
  | 'category.nameEmpty'
  | 'category.nameTaken'
  | 'category.notFound'
  | 'category.inUse'
  | 'transaction.amount'
  | 'transaction.category'
  | 'transaction.notFound'
  | 'backup.notApp'
  | 'backup.newer'
  | 'backup.damaged'
  | 'backup.empty'
  | 'backup.tooLarge'
  | 'money.tooLarge'
  | 'backup.noSharing'
  | 'backup.safetyCopy'
  | 'backup.nothingToUndo'
  // Backups in the database (0.13.0): one that is gone; the database without this version's migration.
  | 'backup.notFound'
  | 'backup.notReady'
  // Since 0.5.0 (online, §5): the data couldn't be reached; the session is gone; sign-in refused.
  | 'connection'
  | 'auth.signedOut'
  | 'auth.invalid'
  // Since 0.6.6: why a sign-in was refused, when Supabase says.
  | 'auth.notConfirmed'
  | 'auth.tooMany'
  // Wallets and moves (0.7.0).
  | 'wallet.nameEmpty'
  | 'wallet.nameTaken'
  | 'wallet.notFound'
  | 'wallet.inUse'
  | 'wallet.main'
  | 'wallet.startBalance'
  | 'move.amount'
  | 'move.sameWallet'
  | 'move.notFound'
  // Shared subscriptions (0.11.0).
  | 'share.nameEmpty'
  | 'share.price'
  | 'share.memberName'
  | 'share.amount'
  | 'share.months'
  | 'share.notFound'
  // The bill as a picture (0.12.0).
  | 'share.picture'
  | 'share.noSharing'
  // Bills (0.14.0): a name and an amount are needed; one that is gone; the database without this version's migration.
  | 'bill.nameEmpty'
  | 'bill.amount'
  | 'bill.notFound'
  | 'bill.notReady'
  // Credit cards (0.15.0): a card's terms, limit or old debt out of range; a move out of a card; an installment's
  // price or months; a card bill without a category; a statement day that isn't one.
  | 'wallet.cardTerms'
  | 'wallet.cardLimit'
  | 'wallet.openingDebt'
  | 'move.fromCard'
  | 'bill.installment'
  | 'bill.cardCategory'
  | 'card.statement';

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly params: Record<string, string | number>;

  constructor(code: DomainErrorCode, params: Record<string, string | number> = {}) {
    super(code);
    this.name = 'DomainError';
    this.code = code;
    this.params = params;
  }
}

/**
 * For an Undo that removes what was just added: the row being gone already is fine (nothing to undo), anything
 * else — no connection above all — must reach the user, since an Undo that fails says so (§5; 0.6.6).
 * `await deleteTransaction(db, id).catch(unlessGone('transaction.notFound'))`.
 */
export const unlessGone =
  (code: DomainErrorCode) =>
  (e: unknown): void => {
    if (!(e instanceof DomainError && e.code === code)) throw e;
  };
