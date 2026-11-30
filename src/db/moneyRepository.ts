/**
 * The exact-total guard (0.8.0, §3): everything the account holds must stay within what JavaScript adds up exactly
 * (`MAX_EXACT_TOTAL`), so a save that would pass it is refused with `money.tooLarge` instead of every total quietly
 * going wrong. Restoring old rows (Undo) is not checked: they were within it before.
 */
import { must, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { fitsExactTotal } from '@/utils/money';

/**
 * Every transaction, move and starting balance of the signed-in account added up, exactly. null when the database
 * doesn't have the function yet (its migration not applied): the guard is skipped rather than blocking every save.
 */
export async function accountMoneyTotal(db: Db): Promise<bigint | null> {
  const result = await db.rpc('account_money_total');
  if (result.error?.code === 'PGRST202') return null;
  const text = must(result);
  return /^\d+$/.test(String(text ?? '0')) ? BigInt(String(text ?? '0')) : 0n;
}

/** Refuses (`money.tooLarge`) a save that adds `added` and takes away `removed` when the total would pass the limit. */
export async function assertExactTotal(db: Db, added: number, removed = 0): Promise<void> {
  if (added <= removed) return;
  const total = await accountMoneyTotal(db);
  if (total !== null && !fitsExactTotal(total, added, removed)) throw new DomainError('money.tooLarge');
}
