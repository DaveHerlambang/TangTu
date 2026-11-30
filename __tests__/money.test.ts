// Money formats and the number pad (§3, §4, §14.1).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  EMPTY_ENTRY,
  compactAmount,
  convertEntry,
  ENTRY_SIZES,
  entrySize,
  entryToMinor,
  fitsExactTotal,
  formatCompactNumber,
  formatEntry,
  formatMoney,
  formatQuickAmount,
  formatSignedMoney,
  MAX_EXACT_TOTAL,
  maskMoney,
  minorToEntry,
  pressKey,
  splitEntry,
  type AmountEntry,
  type Currency,
  type PadKey,
} from '@/utils/money';

const type = (keys: PadKey[], currency: Currency, from: AmountEntry = EMPTY_ENTRY) => keys.reduce((e, k) => pressKey(e, k, currency), from);

describe('formatMoney: each currency in its usual style', () => {
  test('rupiah (the spec format)', () => {
    assert.equal(formatMoney(1_250_000, 'IDR'), 'Rp 1.250.000');
    assert.equal(formatMoney(-15_000, 'IDR'), '-Rp 15.000');
    assert.equal(formatMoney(0, 'IDR'), 'Rp 0');
    assert.equal(formatMoney(999, 'IDR'), 'Rp 999');
  });
  test('cents currencies always show two decimals', () => {
    assert.equal(formatMoney(125_050, 'USD'), '$1,250.50');
    assert.equal(formatMoney(400, 'USD'), '$4.00');
    assert.equal(formatMoney(5, 'USD'), '$0.05');
    assert.equal(formatMoney(125_050, 'EUR'), '€1.250,50');
    assert.equal(formatMoney(125_050, 'SGD'), 'S$1,250.50');
    assert.equal(formatMoney(-1250, 'SGD'), '-S$12.50');
  });
  test('yen has no decimals', () => assert.equal(formatMoney(1250, 'JPY'), '¥1,250'));
  test('quick-amount chips: number only, no zero decimals', () => {
    assert.equal(formatQuickAmount(10_000, 'IDR'), '10.000');
    assert.equal(formatQuickAmount(100_000, 'IDR'), '100.000');
    assert.equal(formatQuickAmount(500, 'USD'), '5');
    assert.equal(formatQuickAmount(250, 'EUR'), '2,50');
  });
  test('signed and masked', () => {
    assert.equal(formatSignedMoney(25_000, 'IDR'), '+Rp 25.000');
    assert.equal(maskMoney(4_500_000, 'IDR'), 'Rp •.•••.•••');
    assert.equal(maskMoney(450, 'USD'), '$•.••');
  });
});

describe('number pad', () => {
  test('rupiah: digits, 000, backspace', () => {
    const e = type(['2', '5', '000'], 'IDR');
    assert.equal(formatEntry(e, 'IDR'), 'Rp 25.000');
    assert.equal(entryToMinor(e, 'IDR'), 25_000);
    assert.equal(entryToMinor(type(['back'], 'IDR', e), 'IDR'), 2_500);
    // No decimal separator in rupiah.
    assert.deepEqual(type(['decimal'], 'IDR', e), e);
  });
  test('leading zeros and 000 on nothing do nothing', () => {
    assert.deepEqual(type(['000'], 'IDR'), EMPTY_ENTRY);
    assert.equal(formatEntry(type(['0', '0', '7'], 'IDR'), 'IDR'), 'Rp 7');
    assert.deepEqual(type(['0', '000'], 'IDR'), { whole: '0', frac: null });
  });
  test('000 near the digit limit changes nothing, never multiplies by less than 1000 (0.6.6)', () => {
    // Rupiah takes 15 digits (0.8.0; 12 before): 12 digits + 000 fits, 13 digits + 000 would be 16.
    const twelve = type(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2'], 'IDR');
    assert.equal(entryToMinor(type(['000'], 'IDR', twelve), 'IDR'), 123_456_789_012_000);
    const thirteen = type(['3'], 'IDR', twelve);
    assert.deepEqual(type(['000'], 'IDR', thirteen), thirteen);
  });
  test('dollars: decimals as typed, at most two', () => {
    const e = type(['1', '2', 'decimal', '5'], 'USD');
    assert.equal(formatEntry(e, 'USD'), '$12.5');
    assert.equal(entryToMinor(e, 'USD'), 1250);
    const full = type(['9', '9', '9'], 'USD', e);
    assert.equal(formatEntry(full, 'USD'), '$12.59');
    assert.equal(entryToMinor(full, 'USD'), 1259);
    assert.equal(formatEntry(type(['decimal', '9', '9'], 'EUR'), 'EUR'), '€0,99');
    assert.deepEqual(type(['decimal', 'decimal'], 'USD'), { whole: '0', frac: '' });
    // Backspace removes the separator after the decimals.
    assert.equal(formatEntry(type(['back', 'back', 'back'], 'USD', full), 'USD'), '$12');
  });
  test('caps the number of digits', () => {
    const e = type(Array<PadKey>(20).fill('9'), 'IDR');
    assert.equal(e.whole.length, 15, 'rupiah: up to 999 trillion (0.8.0)');
    assert.equal(entryToMinor(e, 'IDR'), 999_999_999_999_999, 'still an exact number');
    assert.equal(type(Array<PadKey>(20).fill('9'), 'USD').whole.length, 9);
  });
  test('editing: amounts back into pad state', () => {
    assert.deepEqual(minorToEntry(450, 'USD'), { whole: '4', frac: '5' });
    assert.deepEqual(minorToEntry(405, 'USD'), { whole: '4', frac: '05' });
    assert.deepEqual(minorToEntry(400, 'USD'), { whole: '4', frac: null });
    assert.deepEqual(minorToEntry(25_000, 'IDR'), { whole: '25000', frac: null });
    for (const [minor, c] of [
      [450, 'USD'],
      [405, 'EUR'],
      [25_000, 'IDR'],
      [1, 'SGD'],
      [3000, 'JPY'],
    ] as const) {
      assert.equal(entryToMinor(minorToEntry(minor, c), c), minor);
    }
  });
  test('switching currency keeps the digits and drops decimals the new one lacks', () => {
    const e = type(['1', '2', 'decimal', '5'], 'USD');
    assert.deepEqual(convertEntry(e, 'IDR'), { whole: '12', frac: null });
    assert.deepEqual(convertEntry(e, 'EUR'), e);
  });
});

describe('a long amount steps down instead of being cut off (0.7.3)', () => {
  const typed = (digits: number) => type(['2', ...Array<PadKey>(digits - 1).fill('0')], 'IDR');
  const sizeFor = (digits: number, available: number) => {
    const { symbol, number } = splitEntry(typed(digits), 'IDR');
    return entrySize(symbol, number, available);
  };
  // What the amount button leaves for the text on a phone: its width less padding and the caret (screen 390 → 320,
  // 360 → 290, 320 → 250).
  const PHONE = { wide: 320, common: 290, narrow: 250 };

  test('the symbol and the number come apart and join back into the same text', () => {
    assert.deepEqual(splitEntry(typed(9), 'IDR'), { symbol: 'Rp', number: '200.000.000' });
    assert.deepEqual(splitEntry(type(['1', '2', 'decimal', '5'], 'USD'), 'USD'), { symbol: '$', number: '12.5' });
    for (const d of [1, 5, 9, 12]) assert.equal(formatEntry(typed(d), 'IDR'), 'Rp ' + splitEntry(typed(d), 'IDR').number);
  });

  test('a 390 px phone: full size up to 9 digits, then smaller steps to the 12-digit limit', () => {
    for (let d = 1; d <= 9; d++) assert.equal(sizeFor(d, PHONE.wide), 44, `${d} digits`);
    assert.equal(sizeFor(10, PHONE.wide), 36);
    assert.equal(sizeFor(12, PHONE.wide), 30);
  });

  test('a narrow phone steps down sooner, but every length still gets a size that fits', () => {
    assert.ok(sizeFor(8, PHONE.narrow) < 44);
    assert.ok(sizeFor(12, PHONE.narrow) >= 22);
    for (const avail of Object.values(PHONE)) {
      for (let d = 1; d <= 12; d++) assert.ok(ENTRY_SIZES.includes(sizeFor(d, avail) as (typeof ENTRY_SIZES)[number]));
    }
  });

  test('never grows again as digits are added, and never shrinks as the screen gets wider', () => {
    for (const avail of Object.values(PHONE)) {
      let last = 44;
      for (let d = 1; d <= 12; d++) {
        assert.ok(sizeFor(d, avail) <= last, `${d} digits in ${avail}`);
        last = sizeFor(d, avail);
      }
    }
    for (let d = 1; d <= 12; d++)
      assert.ok(sizeFor(d, PHONE.narrow) <= sizeFor(d, PHONE.common) && sizeFor(d, PHONE.common) <= sizeFor(d, PHONE.wide));
  });
});

describe('big amounts: words and number (0.8.0, option C)', () => {
  test('from a billion up; under it nothing changes', () => {
    assert.equal(compactAmount(999_999_999), null);
    assert.deepEqual(compactAmount(1_000_000_000), { value: 1, unit: 'billion' });
    assert.deepEqual(compactAmount(125_400_000_000), { value: 125.4, unit: 'billion' });
    assert.deepEqual(compactAmount(125_400_000_000_000), { value: 125.4, unit: 'trillion' });
  });
  test('floored, never more than was typed', () => {
    assert.deepEqual(compactAmount(999_999_999_999_999), { value: 999.9, unit: 'trillion' });
    assert.deepEqual(compactAmount(1_999_999_999), { value: 1.9, unit: 'billion' });
  });
  test('the number in each language: a point in English, a comma in Indonesian, no ".0"', () => {
    assert.equal(formatCompactNumber(125.4, 'en'), '125.4');
    assert.equal(formatCompactNumber(125.4, 'id'), '125,4');
    assert.equal(formatCompactNumber(3, 'id'), '3');
  });
  test('the largest amount still fits a narrow phone at a big size in words', () => {
    const words = '999,9 triliun';
    assert.ok(entrySize('Rp', words, 250) >= 30);
  });
});

describe('the exact-total guard (0.8.0)', () => {
  test('the limit is the largest exact JavaScript integer', () => {
    assert.equal(MAX_EXACT_TOTAL, 9_007_199_254_740_991);
  });
  test('a save fits until the account would pass it; an edit counts only the difference', () => {
    const total = BigInt(MAX_EXACT_TOTAL) - 1000n;
    assert.equal(fitsExactTotal(total, 1000), true);
    assert.equal(fitsExactTotal(total, 1001), false);
    assert.equal(fitsExactTotal(total, 999_999_999_999_999, 999_999_999_999_000), true, 'editing a big amount by a little');
    assert.equal(fitsExactTotal(0n, 999_999_999_999_999), true);
  });
});
