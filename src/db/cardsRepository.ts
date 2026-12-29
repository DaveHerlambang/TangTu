/**
 * All data access for a credit card's matched statements (0.15.0, §4 "Kartu kredit"): `card_statements`, one per
 * card and statement day, with the total the bank printed. Row level security keeps every call to the signed-in
 * account's rows; the schema checks every rule here again (supabase/migrations/…_cards.sql).
 *
 * Matching saves the printed total and, in the same database call, the money difference as one expense on the card
 * (`match_card_statement`), so the two never part.
 */
import { listBills } from '@/db/billsRepository';
import { iso, isId, must, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { listOldDebtPayments, listTransactions } from '@/db/transactionsRepository';
import { listMoves } from '@/db/walletsRepository';
import type { Bill, CardStatement, Id, Wallet } from '@/types/models';
import type { CardData } from '@/utils/creditCard';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const COLUMNS = 'id, wallet_id, closes, printed, created_at';

const toStatement = (r: { id: string; wallet_id: string; closes: string; printed: number; created_at: string }): CardStatement => ({
  id: r.id,
  wallet_id: r.wallet_id,
  closes: r.closes,
  printed: Number(r.printed),
  created_at: iso(r.created_at),
});

/** A card's matched statements, newest first. */
export async function listCardStatements(db: Db, walletId: Id): Promise<CardStatement[]> {
  if (!isId(walletId)) return [];
  const rows = must(await db.from('card_statements').select(COLUMNS).eq('wallet_id', walletId).order('closes', { ascending: false }).limit(24));
  return (rows ?? []).map(toStatement);
}

/** The money difference to record when matching: an expense (or money back) on the card. */
export interface StatementMoney {
  amount: number;
  refund: boolean;
  categoryId: Id;
  /** ISO UTC: the statement day. */
  occurredAt: string;
  note: string;
}

export interface MatchInput {
  walletId: Id;
  /** The statement day, "YYYY-MM-DD". */
  closes: string;
  printed: number;
  /** null: nothing to record (it matched, or the difference is only timing). */
  money: StatementMoney | null;
}

/**
 * Marks a statement matched: keeps the printed total (replacing an earlier one for the same day) and records the
 * money difference. Returns what Undo needs: the transaction made (or null) and the row it replaced (or null).
 */
export async function matchCardStatement(db: Db, input: MatchInput): Promise<{ transactionId: Id | null; replaced: CardStatement | null }> {
  if (!isId(input.walletId) || !DAY.test(input.closes) || !Number.isSafeInteger(input.printed)) throw new DomainError('card.statement');
  if (input.money && (!Number.isSafeInteger(input.money.amount) || input.money.amount <= 0)) throw new DomainError('transaction.amount');
  const before = must(await db.from('card_statements').select(COLUMNS).eq('wallet_id', input.walletId).eq('closes', input.closes).maybeSingle());
  const id = must(
    await db.rpc('match_card_statement', {
      p_wallet: input.walletId,
      p_closes: input.closes,
      p_printed: input.printed,
      p_money: input.money
        ? {
            amount: input.money.amount,
            refund: input.money.refund,
            category_id: input.money.categoryId,
            occurred_at: input.money.occurredAt,
            note: input.money.note,
          }
        : null,
    }),
  );
  return { transactionId: typeof id === 'string' ? id : null, replaced: before ? toStatement(before) : null };
}

/** Undo of a match: the statement goes back to what it was (or unmatched); the caller deletes the transaction. */
export async function unmatchCardStatement(db: Db, walletId: Id, closes: string, replaced: CardStatement | null): Promise<void> {
  if (replaced) {
    must(await db.from('card_statements').update({ printed: replaced.printed }).eq('wallet_id', walletId).eq('closes', closes));
    return;
  }
  must(await db.from('card_statements').delete().eq('wallet_id', walletId).eq('closes', closes));
}

/** Far enough back and ahead to take in every row of a card (it was added in 0.15.0 or later). */
const ALL_TIME = { start: '2000-01-01T00:00:00.000Z', end: '2100-01-01T00:00:00.000Z' };

/**
 * Everything a card's figures come from (`@/utils/creditCard` `CardData`): its transactions, the moves into it, the
 * expenses that paid its old debt, its matched statements and the bills paid with it.
 */
export async function loadCardData(db: Db, card: Wallet, bills?: readonly Bill[]): Promise<CardData> {
  const [transactions, moves, oldDebtPayments, statements, allBills] = await Promise.all([
    listTransactions(db, { ...ALL_TIME, walletId: card.id }),
    listMoves(db, { ...ALL_TIME, walletId: card.id }),
    listOldDebtPayments(db, card.id),
    listCardStatements(db, card.id),
    bills ? Promise.resolve(bills) : listBills(db),
  ]);
  return {
    card,
    transactions,
    moves: moves.filter((m) => m.to_wallet_id === card.id),
    oldDebtPayments,
    statements,
    bills: allBills.filter((b) => b.wallet_id === card.id),
  };
}

/** Every card's data (the Tagihan calendar's "Pay the card", the paying wallet's "left"). */
export async function loadCardsData(db: Db, cards: readonly Wallet[], bills?: readonly Bill[]): Promise<CardData[]> {
  if (cards.length === 0) return [];
  const all = bills ?? (await listBills(db));
  return Promise.all(cards.map((c) => loadCardData(db, c, all)));
}
