/**
 * Money (§3, §14.1): amounts are integers in the currency's smallest unit — rupiah and yen have
 * none, so 25000 IDR = Rp 25.000; dollars, euros and SGD have cents, so 450 USD = $4.50. Each
 * transaction stores its own currency; the default currency is a setting. Formatting is done by
 * hand (not Intl) so it is the same on every phone, in each currency's usual style.
 * Pure: no React Native imports (the tests run it under Node).
 */

export const CURRENCIES = ['IDR', 'USD', 'JPY', 'EUR', 'SGD'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const DEFAULT_CURRENCY: Currency = 'IDR';

export const isCurrency = (v: unknown): v is Currency => typeof v === 'string' && (CURRENCIES as readonly string[]).includes(v);

interface CurrencySpec {
  symbol: string;
  /** Digits after the decimal separator (0 = whole units only). */
  decimals: 0 | 2;
  group: '.' | ',';
  decimal: ',' | '.';
  /** A space between symbol and number ("Rp 25.000" vs "$4.50"). */
  space: boolean;
  /** Most digits before the decimal separator the number pad accepts. */
  maxWhole: number;
  /** Quick amount chips on the number pad, in the smallest unit. */
  quick: readonly number[];
}

const SPECS: Record<Currency, CurrencySpec> = {
  IDR: { symbol: 'Rp', decimals: 0, group: '.', decimal: ',', space: true, maxWhole: 15, quick: [10_000, 20_000, 50_000, 100_000] },
  USD: { symbol: '$', decimals: 2, group: ',', decimal: '.', space: false, maxWhole: 9, quick: [500, 1_000, 2_000, 5_000] },
  JPY: { symbol: '¥', decimals: 0, group: ',', decimal: '.', space: false, maxWhole: 10, quick: [500, 1_000, 2_000, 5_000] },
  EUR: { symbol: '€', decimals: 2, group: '.', decimal: ',', space: false, maxWhole: 9, quick: [500, 1_000, 2_000, 5_000] },
  SGD: { symbol: 'S$', decimals: 2, group: ',', decimal: '.', space: false, maxWhole: 9, quick: [500, 1_000, 2_000, 5_000] },
};

export const currencySymbol = (c: Currency) => SPECS[c].symbol;
export const currencyDecimals = (c: Currency) => SPECS[c].decimals;
export const decimalSeparator = (c: Currency) => SPECS[c].decimal;
export const quickAmounts = (c: Currency) => SPECS[c].quick;

const groupDigits = (digits: string, sep: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);

/** "Rp 1.250.000", "$1,250.50", "€1.250,50", "S$1,250.50", "¥1,250"; negatives "-Rp 15.000". */
export function formatMoney(minor: number, currency: Currency): string {
  const s = SPECS[currency];
  const abs = Math.abs(Math.round(minor));
  const factor = 10 ** s.decimals;
  let number = groupDigits(String(Math.floor(abs / factor)), s.group);
  if (s.decimals) number += s.decimal + String(abs % factor).padStart(s.decimals, '0');
  return `${minor < 0 ? '-' : ''}${s.symbol}${s.space ? ' ' : ''}${number}`;
}

/**
 * A quick-amount chip's label: the number only, no symbol (the amount above already shows it), no
 * zero decimals — "10.000", "100.000", "5" — so every chip reads at the same size.
 */
export function formatQuickAmount(minor: number, currency: Currency): string {
  const s = SPECS[currency];
  const factor = 10 ** s.decimals;
  const abs = Math.abs(Math.round(minor));
  const frac = abs % factor;
  const number = groupDigits(String(Math.floor(abs / factor)), s.group);
  return frac ? number + s.decimal + String(frac).padStart(s.decimals, '0') : number;
}

/** "+Rp 25.000" for income. */
export const formatSignedMoney = (minor: number, currency: Currency) =>
  minor > 0 ? `+${formatMoney(minor, currency)}` : formatMoney(minor, currency);

/** Same shape with every digit dotted out: "Rp •.•••.•••" (the eye, §8.6). */
export const maskMoney = (minor: number, currency: Currency) => formatMoney(minor, currency).replace(/\d/g, '•');

// ---------------------------------------------------------------------------
// Number pad (§4): what the user has typed, kept as text so "12." and "12.5" show as typed.

export interface AmountEntry {
  whole: string;
  /** null = no decimal separator typed yet. */
  frac: string | null;
}

export const EMPTY_ENTRY: AmountEntry = { whole: '', frac: null };

export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'decimal' | 'back' | 'clear';

/** The pad's state after a key press. Invalid presses (too many digits, a 2nd separator) change nothing. */
export function pressKey(entry: AmountEntry, key: PadKey, currency: Currency): AmountEntry {
  const s = SPECS[currency];
  switch (key) {
    case 'clear':
      return EMPTY_ENTRY;
    case 'back':
      if (entry.frac !== null) return { whole: entry.whole, frac: entry.frac.length ? entry.frac.slice(0, -1) : null };
      return { whole: entry.whole.slice(0, -1), frac: null };
    case 'decimal':
      if (!s.decimals || entry.frac !== null) return entry;
      return { whole: entry.whole || '0', frac: '' };
    case '000': {
      if (entry.frac !== null || !entry.whole || entry.whole === '0') return entry;
      // Too many digits change nothing (0.6.6: it used to cut the zeros off, multiplying by 100 or 10, not 1000).
      if (entry.whole.length + 3 > s.maxWhole) return entry;
      return { whole: entry.whole + '000', frac: null };
    }
    default: {
      if (entry.frac !== null) {
        return entry.frac.length < s.decimals ? { whole: entry.whole, frac: entry.frac + key } : entry;
      }
      if (entry.whole === '0') return { whole: key, frac: null };
      if (entry.whole.length >= s.maxWhole) return entry;
      return { whole: entry.whole + key, frac: null };
    }
  }
}

/** The typed amount in the smallest unit (0 when nothing is typed). */
export function entryToMinor(entry: AmountEntry, currency: Currency): number {
  const d = SPECS[currency].decimals;
  const whole = Number(entry.whole || '0');
  const frac = d ? Number((entry.frac ?? '').padEnd(d, '0')) : 0;
  return whole * 10 ** d + frac;
}

/** An amount back into pad state (editing a transaction): 450 USD → "4" "50"; 400 USD → "4". */
export function minorToEntry(minor: number, currency: Currency): AmountEntry {
  if (minor <= 0) return EMPTY_ENTRY;
  const d = SPECS[currency].decimals;
  const factor = 10 ** d;
  const frac = minor % factor;
  return { whole: String(Math.floor(minor / factor)), frac: d && frac ? String(frac).padStart(d, '0').replace(/0$/, '') : null };
}

/** The typed amount in two parts, so the form can draw the symbol smaller than the number (0.7.3). */
export function splitEntry(entry: AmountEntry, currency: Currency): { symbol: string; number: string } {
  const s = SPECS[currency];
  let number = groupDigits(entry.whole || '0', s.group);
  if (entry.frac !== null) number += s.decimal + entry.frac;
  return { symbol: s.symbol, number };
}

/** The amount as it is being typed: "Rp 25.000", "$12.", "$12.5", "€0,99". Empty shows "0". */
export function formatEntry(entry: AmountEntry, currency: Currency): string {
  const { symbol, number } = splitEntry(entry, currency);
  return `${symbol}${SPECS[currency].space ? ' ' : ''}${number}`;
}

/**
 * A big amount in words-and-number form (0.8.0): 125.400.000.000.000 → 125.4 trillion. From a billion (10 digits)
 * up, the add form shows this large and the exact number under it, so a missing or extra zero is easy to spot.
 * Floored to one decimal so it never says more than was typed (999.999.999.999.999 → 999.9 trillion). `whole` is
 * in whole currency units. null under a billion.
 */
export function compactAmount(whole: number): { value: number; unit: 'billion' | 'trillion' } | null {
  if (!(whole >= 1e9)) return null;
  const [scale, unit] = whole >= 1e12 ? [1e12, 'trillion' as const] : [1e9, 'billion' as const];
  return { value: Math.floor((whole / scale) * 10) / 10, unit };
}

/** The number of a compact amount in the app language: "125.4" (English), "125,4" (Indonesian); "3", not "3.0". */
export function formatCompactNumber(value: number, lang: 'en' | 'id'): string {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return lang === 'id' ? text.replace('.', ',') : text;
}

/**
 * The most money TangTu adds up exactly (0.8.0): JavaScript numbers are exact only up to 2^53 − 1, about 9,007
 * trillion rupiah. Every amount the account holds (transactions, moves, starting balances) together must stay at or
 * under it, so no total, balance or chart can be off by a rupiah; a save that would pass it is refused.
 */
export const MAX_EXACT_TOTAL = Number.MAX_SAFE_INTEGER;

/** True when adding `added` (and taking away `removed`, for an edit) to the account's `total` stays exact. */
export function fitsExactTotal(total: bigint, added: number, removed = 0): boolean {
  return total + BigInt(added) - BigInt(removed) <= BigInt(MAX_EXACT_TOTAL);
}

/** The sizes the typed amount steps through, largest first (0.7.3). */
export const ENTRY_SIZES = [44, 36, 30, 26, 22] as const;

/**
 * The font size for the typed amount (0.7.3): the largest step whose width fits in `available` px. A long number
 * steps down instead of being cut off with "…" ("Rp 200.000.0…" hid what the amount was; the web ignores
 * `adjustsFontSizeToFit`). The width is estimated from the characters of the number as typed (dots and decimals
 * included): about 0.57 em each in Nunito ExtraBold, the symbol drawn at 55% of the size, a 6 px gap. Measured in
 * Chrome at 390 px, the estimate for "Rp 200.000.000" at 44 px was within a few px of the page's 298, and it errs
 * on the long side for digits wider than a zero. On a 390 px phone 9 digits keep 44 px; 12 digits get 30 px.
 */
export function entrySize(symbol: string, number: string, available: number): number {
  const widthAt = (size: number) => size * (0.57 * number.length + 0.34 * symbol.length) + 6;
  return ENTRY_SIZES.find((size) => widthAt(size) <= available) ?? ENTRY_SIZES[ENTRY_SIZES.length - 1];
}

/** Switching currency while typing keeps the digits, dropping decimals the new currency doesn't have. */
export function convertEntry(entry: AmountEntry, to: Currency): AmountEntry {
  return SPECS[to].decimals ? entry : { whole: entry.whole, frac: null };
}
