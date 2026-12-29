// Credit cards in the app (0.15.0, docs/SPEC.md §4 "Kartu kredit"): from a card's rows to what the card screen, the
// Tagihan calendar and the paying wallet show; refunds in the totals; installments; a card's terms. The sample
// card prints on the 20th and is due 16 days later; every amount is invented.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { installmentFields } from '@/db/billsRepository';
import { DomainError } from '@/db/errors';
import { cleanCard } from '@/db/walletsRepository';
import type { Bill, Category, Move, Transaction, TransactionWithCategory, Wallet } from '@/types/models';
import { dueAmount, unrecordedDues } from '@/utils/bills';
import {
  cardDuesBetween,
  cardsStillDue,
  cardView,
  closeOnOrBefore,
  nextClose,
  oldDebtLeft,
  openingDay,
  owedFromBalance,
  previousClose,
  splitCardPayment,
  statementFor,
  type CardData,
} from '@/utils/creditCard';
import { summarize } from '@/utils/summary';

const BANK = { statementDay: 20, dueAfterDays: 16 };
const at = (day: string) => `${day}T05:00:00.000Z`;

const card = (over: Partial<Wallet> = {}): Wallet => ({
  id: 'card',
  name: 'Kartu kredit',
  is_main: false,
  icon: 'card',
  tint: 'rose',
  position: 1,
  start_balance: 0,
  balance_since: null,
  archived_at: null,
  created_at: at('2026-12-22'),
  kind: 'card',
  statement_day: 20,
  due_after_days: 16,
  card_limit: 10_000_000,
  opening_debt: 0,
  ...over,
});

const spend = (day: string, amount: number, over: Partial<Transaction> = {}) => ({
  kind: 'EXPENSE' as const,
  amount,
  occurred_at: at(day),
  note: '',
  refund: false,
  ...over,
});
const pay = (day: string, amount: number) =>
  ({ amount, occurred_at: at(day), note: '', to_wallet_id: 'card' }) satisfies Pick<Move, 'amount' | 'occurred_at' | 'note' | 'to_wallet_id'>;

const bill = (over: Partial<Bill> = {}): Bill => ({
  id: 'b1',
  share_id: null,
  name: 'Gym',
  logo: null,
  amount: 350_000,
  frequency: 'monthly',
  first_due: '2026-10-01',
  month_day: null,
  wallet_id: 'card',
  category_id: 'c1',
  ended_at: null,
  created_at: at('2026-10-01'),
  installment_total: null,
  installment_months: null,
  recorded_through: null,
  ...over,
});

const data = (over: Partial<CardData> = {}): CardData => ({
  card: card(),
  transactions: [],
  moves: [],
  oldDebtPayments: [],
  statements: [],
  bills: [],
  ...over,
});

describe('statement days', () => {
  test('the latest statement on or before a day, the one before and the one after', () => {
    assert.equal(closeOnOrBefore(BANK, '2026-12-22'), '2026-12-20');
    assert.equal(closeOnOrBefore(BANK, '2026-12-20'), '2026-12-20');
    assert.equal(closeOnOrBefore(BANK, '2026-12-19'), '2026-11-20');
    assert.equal(closeOnOrBefore(BANK, '2027-01-05'), '2026-12-20');
    assert.equal(previousClose(BANK, '2027-01-20'), '2026-12-20');
    assert.equal(nextClose(BANK, '2026-12-20'), '2027-01-20');
    const end = { statementDay: 31, dueAfterDays: 16 };
    assert.equal(closeOnOrBefore(end, '2027-03-15'), '2027-02-28');
    assert.equal(nextClose(end, '2027-02-28'), '2027-03-31');
  });
  test('the form says which statement a purchase goes on and when it is due', () => {
    assert.deepEqual(statementFor(card(), '2026-12-21'), { opens: '2026-12-21', closes: '2027-01-20', due: '2027-02-05' });
    assert.deepEqual(statementFor(card(), '2026-12-20'), { opens: '2026-11-21', closes: '2026-12-20', due: '2027-01-05' });
  });
});

describe('what the card owes', () => {
  test('the old debt counts from the latest statement before the card was added, and is "to pay" until paid', () => {
    const c = card({ opening_debt: 2_780_406, created_at: at('2026-11-25') });
    assert.equal(openingDay(c), '2026-11-20');
    const v = cardView(data({ card: c }), '2026-11-30');
    assert.equal(v.owed, 2_780_406);
    assert.equal(v.oldDebtLeft, 2_780_406);
    assert.deepEqual(
      [v.statement.closes, v.statement.due, v.statement.total, v.statement.leftToPay],
      ['2026-11-20', '2026-12-06', 2_780_406, 2_780_406],
    );
    // The old debt isn't this cycle's spending.
    assert.equal(v.cycle.spent, 0);
  });
  test('paying the old debt is spending, the rest a move; what the card owes follows', () => {
    assert.deepEqual(splitCardPayment(3_000_000, 2_780_406), { oldDebt: 2_780_406, move: 219_594 });
    assert.deepEqual(splitCardPayment(1_000_000, 2_780_406), { oldDebt: 1_000_000, move: 0 });
    assert.deepEqual(splitCardPayment(500_000, 0), { oldDebt: 0, move: 500_000 });
    const c = card({ opening_debt: 2_780_406, created_at: at('2026-11-25') });
    const paid = [{ amount: 2_780_406, occurred_at: at('2026-12-05') }];
    assert.equal(oldDebtLeft(c, paid), 0);
    const v = cardView(data({ card: c, oldDebtPayments: paid, transactions: [spend('2026-12-01', 350_000)] }), '2026-12-10');
    assert.equal(v.owed, 350_000);
    assert.equal(v.statement.leftToPay, 0);
    // From the database's balance: −350.000 on the card, nothing of the old debt left.
    assert.equal(owedFromBalance(-350_000, 0), 350_000);
    assert.equal(owedFromBalance(-350_000, 1_000), 351_000);
    assert.equal(owedFromBalance(50_000, 0), -50_000);
  });
  test('a statement: charges and refunds in the cycle; to pay = its total minus what was paid since', () => {
    const d = data({
      transactions: [
        spend('2026-12-01', 350_000),
        spend('2026-12-05', 330_000),
        spend('2026-12-08', 30_000, { refund: true }),
        spend('2026-12-21', 99_000),
      ],
      moves: [pay('2027-01-02', 400_000)],
    });
    const before = cardView(d, '2026-12-25');
    assert.deepEqual([before.statement.closes, before.statement.total, before.statement.leftToPay], ['2026-12-20', 650_000, 650_000]);
    assert.equal(before.owed, 749_000);
    assert.deepEqual([before.cycle.opens, before.cycle.closes, before.cycle.spent], ['2026-12-21', '2027-01-20', 99_000]);
    const after = cardView(d, '2027-01-03');
    assert.equal(after.statement.leftToPay, 250_000);
    assert.equal(after.owed, 349_000);
  });
  test('a matched statement uses the printed total (B1), so paying what the bank says leaves nothing to pay', () => {
    const d = data({
      transactions: [spend('2026-12-01', 1_280_000), spend('2026-12-19', 186_000)],
      statements: [{ closes: '2026-12-20', printed: 1_280_406 }],
      moves: [pay('2027-01-04', 1_280_406)],
    });
    const v = cardView(d, '2027-01-04');
    assert.deepEqual([v.statement.total, v.statement.ours, v.statement.printed, v.statement.leftToPay], [1_280_406, 1_466_000, 1_280_406, 0]);
  });
  test('the limit: a share for the bar and a calm "over" figure', () => {
    const v = cardView(data({ card: card({ card_limit: 1_000_000 }), transactions: [spend('2026-12-01', 1_120_000)] }), '2026-12-10');
    assert.equal(v.overLimit, 120_000);
    assert.ok(v.limitShare !== null && v.limitShare > 1);
    assert.equal(cardView(data({ card: card({ card_limit: null }) }), '2026-12-10').limitShare, null);
  });
});

describe('the running cycle and card bills', () => {
  test('card bills still to come in the cycle, after what is recorded', () => {
    const gym = bill({ recorded_through: '2026-12-22' });
    const icloud = bill({ id: 'b2', name: 'iCloud', amount: 137_000, first_due: '2026-10-15' });
    const v = cardView(data({ bills: [gym, icloud], transactions: [spend('2026-12-21', 950_000)] }), '2026-12-22');
    // Gym on 1 Jan and iCloud on 15 Jan are before the 20 Jan statement.
    assert.deepEqual([v.cycle.spent, v.cycle.billsToCome, v.cycle.estimate], [950_000, 487_000, 1_437_000]);
  });
  test('due days not recorded yet: after the recorded-through day, up to today', () => {
    assert.deepEqual(
      unrecordedDues(bill({ recorded_through: '2026-11-15' }), '2027-01-01').map((d) => d.day),
      ['2026-12-01', '2027-01-01'],
    );
    assert.deepEqual(
      unrecordedDues(bill(), '2026-11-30').map((d) => d.day),
      ['2026-10-01', '2026-11-01'],
    );
    assert.deepEqual(unrecordedDues(bill({ recorded_through: '2027-01-01' }), '2027-01-01'), []);
  });
});

describe('installments (A1)', () => {
  test('a month part; the remainder on the first; it ends on the last part', () => {
    const f = installmentFields({ total: 7_200_005, months: 12 }, '2026-06-10');
    assert.deepEqual(f, { amount: 600_000, installment_total: 7_200_005, installment_months: 12, lastDue: '2027-05-10' });
    const b = bill({ amount: f.amount, first_due: '2026-06-10', installment_total: 7_200_005, installment_months: 12 });
    assert.equal(dueAmount(b, '2026-06-10'), 600_005);
    assert.equal(dueAmount(b, '2026-07-10'), 600_000);
    assert.equal(dueAmount(bill(), '2026-10-01'), 350_000);
  });
  test('the card shows how far it is, what is left and when it ends', () => {
    const b = bill({ name: 'HP', amount: 600_000, first_due: '2026-06-10', installment_total: 7_200_000, installment_months: 12 });
    const [v] = cardView(data({ bills: [b] }), '2026-12-22').installments;
    assert.deepEqual([v.done, v.months, v.left, v.ends, v.perMonth], [7, 12, 3_000_000, '2027-05-10', 600_000]);
  });
  test('a price below the months, one month or more than 120 is refused', () => {
    for (const bad of [
      { total: 5, months: 12 },
      { total: 1_000_000, months: 1 },
      { total: 1_000_000, months: 121 },
    ]) {
      assert.throws(
        () => installmentFields(bad, '2026-06-10'),
        (e: unknown) => e instanceof DomainError && e.code === 'bill.installment',
      );
    }
  });
});

describe('"Pay the card" on the calendar', () => {
  test('each statement due in the range with what is left to pay (0 once paid); empty ones drop out', () => {
    const d = data({
      card: card({ created_at: at('2026-10-01') }),
      transactions: [spend('2026-10-05', 1_500_014), spend('2026-11-05', 1_500_041), spend('2026-12-05', 500_000)],
      moves: [pay('2026-11-05', 1_500_014)],
    });
    const dues = cardDuesBetween(d, '2026-11-01', '2027-01-31', '2026-12-22');
    assert.deepEqual(
      dues.map((s) => [s.closes, s.due, s.total, s.leftToPay]),
      [
        ['2026-10-20', '2026-11-05', 1_500_014, 0],
        ['2026-11-20', '2026-12-06', 1_500_041, 1_500_041],
        ['2026-12-20', '2027-01-05', 2_000_041, 2_000_041],
      ],
    );
  });
});

describe("what the paying wallet's left still holds back", () => {
  const d = data({
    card: card({ created_at: at('2026-10-01') }),
    transactions: [spend('2026-10-05', 1_500_014), spend('2026-11-05', 1_500_041)],
    moves: [pay('2026-11-05', 1_500_014)],
  });

  test("an unpaid statement due in the period counts, a paid one doesn't", () => {
    assert.equal(cardsStillDue([d], { from: '2026-12-01', to: '2026-12-31' }, '2026-12-22'), 1_500_041);
    assert.equal(cardsStillDue([d], { from: '2026-11-01', to: '2026-11-30' }, '2026-11-10'), 0);
  });

  test('a period that ended holds nothing back; several cards add up', () => {
    assert.equal(cardsStillDue([d], { from: '2026-12-01', to: '2026-12-31' }, '2027-01-02'), 0);
    const other = data({ card: card({ id: 'card2', created_at: at('2026-10-01') }), transactions: [spend('2026-11-10', 200_000)] });
    assert.equal(cardsStillDue([d, other], { from: '2026-12-01', to: '2026-12-31' }, '2026-12-22'), 1_700_041);
  });
});

describe('a refund lowers its category and the period (owner 2026-12-18)', () => {
  const food: Category = {
    id: 'c1',
    name: 'Makan',
    template_key: null,
    kind: 'EXPENSE',
    icon: 'restaurant',
    tint: 'rose',
    position: 0,
    archived_at: null,
    created_at: at('2026-01-01'),
  };
  const row = (amount: number, refund = false): TransactionWithCategory => ({
    id: `t${amount}`,
    kind: 'EXPENSE',
    amount,
    currency: 'IDR',
    category_id: 'c1',
    wallet_id: 'card',
    note: '',
    occurred_at: at('2026-12-10'),
    created_at: at('2026-12-10'),
    updated_at: at('2026-12-10'),
    refund,
    category: food,
  });
  test('Spent, the category and the daily average count it as minus; it is never income', () => {
    const s = summarize([row(100_000), row(30_000, true)], 'IDR', { key: '2026-12', startDay: 1, now: new Date(2026, 11, 31) });
    assert.equal(s.spent, 70_000);
    assert.equal(s.income, 0);
    assert.equal(s.byCategory[0].spent, 70_000);
    assert.equal(s.count, 2);
  });
});

describe("a card's terms", () => {
  test('a statement day 1–31, 1–60 days until due, a limit above zero, an old debt of 0 or more', () => {
    assert.deepEqual(cleanCard({ statementDay: 20, dueAfterDays: 16, limit: null, openingDebt: 0 }), {
      statement_day: 20,
      due_after_days: 16,
      card_limit: null,
      opening_debt: 0,
    });
    const bad: [Parameters<typeof cleanCard>[0], string][] = [
      [{ statementDay: 0, dueAfterDays: 16, limit: null, openingDebt: 0 }, 'wallet.cardTerms'],
      [{ statementDay: 32, dueAfterDays: 16, limit: null, openingDebt: 0 }, 'wallet.cardTerms'],
      [{ statementDay: 20, dueAfterDays: 61, limit: null, openingDebt: 0 }, 'wallet.cardTerms'],
      [{ statementDay: 20, dueAfterDays: 16, limit: 0, openingDebt: 0 }, 'wallet.cardLimit'],
      [{ statementDay: 20, dueAfterDays: 16, limit: null, openingDebt: -1 }, 'wallet.openingDebt'],
    ];
    for (const [input, code] of bad) {
      assert.throws(
        () => cleanCard(input),
        (e: unknown) => e instanceof DomainError && e.code === code,
      );
    }
  });
});
