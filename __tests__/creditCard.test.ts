// Credit cards (0.15.0, docs/SPEC.md §4 "Kartu kredit"): the experiments behind the design, replayed on three sample
// statements. Every amount is INVENTED, so these tests prove the arithmetic and the cycle rules, not a bank's posting
// dates.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Category, TransactionWithCategory } from '@/types/models';
import {
  addDays,
  cycleFor,
  installmentLeft,
  installmentParts,
  matchStatement,
  owedOn,
  statement,
  statementIn,
  type CardEvent,
  type CardTerms,
} from '@/utils/creditCard';
import { summarize, withBills } from '@/utils/summary';

const BANK: CardTerms = { statementDay: 20, dueAfterDays: 16 };

// Three sample statements, printed on the 20th and due 16 days later.
const PRINTED = [
  { closes: '2026-09-20', due: '2026-10-06', total: 1_500_014 },
  { closes: '2026-10-20', due: '2026-11-05', total: 1_500_041 },
  { closes: '2026-11-20', due: '2026-12-06', total: 2_780_406 },
];

// Invented lines. Rupiah bills, an installment, two USD subscriptions whose rupiah amount drifts with the rate, and
// one one-off purchase in November. Paid in full on each due date.
const charge = (day: string, amount: number, label: string): CardEvent => ({ kind: 'charge', day, amount, label });
const payment = (day: string, amount: number): CardEvent => ({ kind: 'payment', day, amount, label: 'Bayar kartu' });
const monthOfCharges = (y: number, m: string, netflix: number, icloud: number): CardEvent[] => [
  charge(`${y}-${m}-01`, 350_000, 'Gym'),
  charge(`${y}-${m}-05`, 227_000, 'Internet'),
  charge(`${y}-${m}-10`, 600_000, 'Cicilan'),
  charge(`${y}-${m}-12`, netflix, 'Netflix (USD)'),
  charge(`${y}-${m}-15`, icloud, 'iCloud (USD)'),
];
const REPLAY: CardEvent[] = [
  ...monthOfCharges(2026, '09', 186_014, 137_000),
  payment('2026-10-06', 1_500_014),
  ...monthOfCharges(2026, '10', 186_041, 137_000),
  payment('2026-11-05', 1_500_041),
  ...monthOfCharges(2026, '11', 186_300, 137_106),
  charge('2026-11-18', 1_280_000, 'Belanja sekali'),
];

describe('E1: the due date is days after the statement, not a day of the month', () => {
  test('the statement day + 16 gives the printed due dates', () => {
    for (const p of PRINTED) assert.equal(cycleFor(BANK, p.closes).due, p.due);
  });

  test('a fixed "due on the 6th" is a day late for the 20 Oct statement (October has 31 days)', () => {
    const fixed = (closes: string) => `${closes.slice(0, 5)}${String(Number(closes.slice(5, 7)) + 1).padStart(2, '0')}-06`;
    const misses = PRINTED.filter((p) => fixed(p.closes) !== p.due);
    assert.deepEqual(
      misses.map((p) => p.closes),
      ['2026-10-20'],
    );
  });

  test('over a year, "+16 days" lands on the 5th after a 31-day month and the 6th after a 30-day one', () => {
    const dues = Array.from({ length: 12 }, (_, m) => cycleFor(BANK, statementIn(BANK, 2027, m)).due.slice(8));
    // Jan has 31 → 5 Feb; Feb 2027 has 28 → 8 Mar; …
    assert.deepEqual(dues, ['05', '08', '05', '06', '05', '06', '05', '05', '06', '05', '06', '05']);
  });

  test('a statement on the 31st falls on the last day of shorter months, and cycles join with no gap', () => {
    const terms: CardTerms = { statementDay: 31, dueAfterDays: 15 };
    assert.equal(statementIn(terms, 2027, 1), '2027-02-28');
    const feb = cycleFor(terms, '2027-02-10');
    assert.deepEqual(feb, { opens: '2027-02-01', closes: '2027-02-28', due: '2027-03-15' });
    assert.equal(cycleFor(terms, '2027-03-01').opens, addDays(feb.closes, 1));
  });

  test('a charge on the statement day is on that statement; the next day starts the next one', () => {
    assert.equal(cycleFor(BANK, '2026-11-20').closes, '2026-11-20');
    assert.equal(cycleFor(BANK, '2026-11-21').closes, '2026-12-20');
  });
});

describe('Replay: three sample statements', () => {
  test('each statement total equals the printed one (with the invented lines)', () => {
    for (const p of PRINTED) assert.equal(statement(BANK, REPLAY, p.closes).total, p.total);
  });

  test('paid in full on the due date, nothing is carried over', () => {
    // The bank's way: the new statement = the previous one − the payment + the cycle's charges.
    const oct = statement(BANK, REPLAY, '2026-10-20');
    assert.deepEqual(
      { previous: oct.previous, payments: oct.payments, charges: oct.charges, total: oct.total },
      { previous: 1_500_014, payments: 1_500_014, charges: 1_500_041, total: 1_500_041 },
    );
    // After paying October's statement on 5 Nov, only November's first two bills are on the card.
    assert.equal(owedOn(REPLAY, '2026-11-05'), 350_000 + 227_000);
    const nov = statement(BANK, REPLAY, '2026-11-20');
    assert.equal(nov.leftToPay('2026-12-03', REPLAY), 2_780_406, 'not paid yet on 3 Dec');
    const paid = [...REPLAY, payment('2026-12-06', 2_780_406)];
    assert.equal(nov.leftToPay('2026-12-06', paid), 0);
  });

  test('a part payment leaves the rest on the card; the next statement starts from it', () => {
    const part = [...REPLAY, payment('2026-12-06', 2_000_000)];
    assert.equal(statement(BANK, part, '2026-11-20').leftToPay('2026-12-10', part), 780_406);
    const dec = statement(BANK, part, '2026-12-20');
    assert.equal(dec.previous - dec.payments, 780_406, 'carried into December');
  });

  test('paying more than owed leaves money on the card (owed < 0), used by the next charges', () => {
    const over = [...REPLAY, payment('2026-12-06', 3_000_000)];
    assert.equal(owedOn(over, '2026-12-06'), -219_594);
  });

  test('a refund lowers what is owed and shows on its statement', () => {
    const refunded = [...REPLAY, { kind: 'refund', day: '2026-11-19', amount: 80_000, label: 'Refund' } satisfies CardEvent];
    const s = statement(BANK, refunded, '2026-11-20');
    assert.equal(s.refunds, 80_000);
    assert.equal(s.total, 2_780_406 - 80_000);
  });
});

describe('A1: an installment counts month by month', () => {
  test('equal parts in whole rupiah; the remainder on the first part; the sum is the price', () => {
    const parts = installmentParts(1_000_000, 3, '2026-11-10');
    assert.deepEqual(
      parts.map((p) => p.amount),
      [333_334, 333_333, 333_333],
    );
    assert.equal(
      parts.reduce((s, p) => s + p.amount, 0),
      1_000_000,
    );
  });

  test('a part on the 31st falls on the last day of shorter months', () => {
    assert.deepEqual(
      installmentParts(600_000, 3, '2026-12-31').map((p) => p.day),
      ['2026-12-31', '2027-01-31', '2027-02-28'],
    );
  });

  test('only the parts due so far are owed (as the bank bills it); the rest is "left of the installment"', () => {
    const parts = installmentParts(6_000_000, 12, '2026-11-10');
    const events: CardEvent[] = parts.map((p) => charge(p.day, p.amount, 'HP'));
    assert.equal(statement(BANK, events, '2026-11-20').charges, 500_000);
    assert.equal(owedOn(events, '2026-12-20'), 1_000_000);
    assert.equal(installmentLeft(parts, '2026-12-20'), 5_000_000);
  });
});

describe('B1: matching the printed statement', () => {
  // TangTu records the USD bills at the amount the owner set (an estimate); the bank charges the day's rate.
  const estimated: CardEvent[] = REPLAY.map((e) =>
    e.label === 'Netflix (USD)' ? { ...e, amount: 186_000 } : e.label === 'iCloud (USD)' ? { ...e, amount: 137_000 } : e,
  );

  /** Matches every statement in turn, recording each money difference as a charge on the statement day. */
  const matchEach = (events: CardEvent[], printed: typeof PRINTED) => {
    const out = [...events];
    const money: number[] = [];
    for (const p of printed) {
      const m = matchStatement(BANK, out, p.closes, p.total);
      money.push(m.money);
      if (m.money !== 0) out.push(charge(p.closes, m.money, 'Selisih kurs'));
    }
    return { events: out, money };
  };

  test('unmatched, the rate drift piles up from statement to statement', () => {
    const m = matchStatement(BANK, estimated, '2026-11-20', 2_780_406);
    assert.equal(m.difference, 14 + 41 + 406);
  });

  test('matched every month, each statement has its own small money difference, recorded as one expense', () => {
    const { events, money } = matchEach(estimated, PRINTED);
    assert.deepEqual(money, [14, 41, 406]);
    for (const p of PRINTED) assert.equal(statement(BANK, events, p.closes).total, p.total);
  });

  test('a charge the bank posts after the cut-off is timing, not money: nothing to record', () => {
    // The one-off bought on 19 Nov at night; the bank posted it on 22 Nov, so it is on the December statement.
    const late = estimated.map((e) => (e.label === 'Belanja sekali' ? { ...e, day: '2026-11-19' } : e));
    const before = matchEach(late, PRINTED.slice(0, 2)).events;
    const printedWithoutIt = 2_780_406 - 1_280_000;
    const m = matchStatement(BANK, before, '2026-11-20', printedWithoutIt);
    assert.equal(m.difference, -1_279_594, 'a naive "record the difference" would book Rp 1.279.594 of money back');
    assert.deepEqual(
      m.timing.map((e) => e.label),
      ['Belanja sekali'],
    );
    assert.equal(m.money, 406, 'what is left is the rate drift');
  });

  test('a matching statement needs nothing', () => {
    const m = matchStatement(BANK, REPLAY, '2026-10-20', 1_500_041);
    assert.deepEqual({ difference: m.difference, money: m.money, timing: m.timing.length }, { difference: 0, money: 0, timing: 0 });
  });
});

describe('"Left" with a card: counting the card payment as a bill', () => {
  // December, period starts on the 1st. Main wallet gets the salary; the card pays the bills; the 20 Nov statement
  // (Rp 2.780.406: October–November spending, counted in those periods) is paid from main on 6 Dec. Today 3 Dec.
  const cat = { id: 'c', name: 'x', kind: 'EXPENSE', icon: 'cart', tint: 'rose', position: 0 } as unknown as Category;
  const row = (kind: 'EXPENSE' | 'INCOME', amount: number, wallet: string, day: string): TransactionWithCategory =>
    ({
      id: `${wallet}-${day}-${amount}`,
      kind,
      amount,
      currency: 'IDR',
      category_id: 'c',
      category: cat,
      wallet_id: wallet,
      note: '',
      occurred_at: `${day}T05:00:00.000Z`,
    }) as unknown as TransactionWithCategory;
  const rows = [
    row('INCOME', 10_000_000, 'main', '2026-12-01'),
    row('EXPENSE', 350_000, 'card', '2026-12-01'),
    row('EXPENSE', 200_000, 'main', '2026-12-02'),
  ];
  const period = { key: '2026-12', startDay: 1, now: new Date(2026, 11, 3) };
  const cardBillsStillDue = 330_000 + 600_000 + 186_000 + 137_000; // December's card bills not recorded yet
  const cardPayment = 2_780_406;

  test('All wallets: the card payment must not count, or November spending is taken twice', () => {
    const all = summarize(rows, 'IDR', period);
    const right = withBills(all, cardBillsStillDue);
    const doubled = withBills(all, cardBillsStillDue + cardPayment);
    assert.equal(right.left, 10_000_000 - 550_000 - 1_253_000);
    assert.equal(right.left - doubled.left, cardPayment);
  });

  test("The main wallet alone: its card payment IS money leaving it this period (it doesn't see the card's spending)", () => {
    const main = summarize(
      rows.filter((r) => r.wallet_id === 'main'),
      'IDR',
      period,
    );
    const withPayment = withBills(main, cardPayment);
    assert.equal(withPayment.left, 10_000_000 - 200_000 - cardPayment);
  });
});
