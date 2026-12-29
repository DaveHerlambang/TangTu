/**
 * How a wallet's money reads (0.15.0, §4 "Kartu kredit"): a wallet shows its balance; a credit card what it owes
 * ("Owes Rp X", never "−Rp X"), what it holds when paid too much, or "No debt". Pure.
 */
import type { Translator } from '@/i18n/core';
import type { Wallet } from '@/types/models';

export function walletAmountText(
  w: Pick<Wallet, 'kind'>,
  /** The wallet's balance (a card's is below zero when it owes). */
  balance: number,
  /** What a card owes (its balance and the old debt left); ignored for a wallet. */
  owed: number,
  /** Formats (or masks) an amount. */
  money: (amount: number) => string,
  { t }: Pick<Translator, 't'>,
): string {
  if (w.kind !== 'card') return money(balance);
  if (owed > 0) return t('card.owes', { amount: money(owed) });
  if (owed < 0) return t('card.holds', { amount: money(-owed) });
  return t('card.noDebt');
}
