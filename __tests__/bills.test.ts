// Bills — Tagihan (0.14.0, docs/SPEC.md §3, §4): when a bill is due, which days are paid, and what the bills still
// take from "left". The schema's rules are in bills.schema.test.ts.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Bill, BillPayment } from '@/types/models';
import { billTotals, billsStillDue, dueDays, duesBetween, firstMonthlyDue, nextDueDay, periodDays } from '@/utils/bills';
import { summarize, withBills, withMoves } from '@/utils/summary';

const bill = (over: Partial<Bill> = {}): Bill => ({
  id: 'b1',
  share_id: null,
  name: 'Kos',
  logo: null,
  amount: 1_000_000,
  frequency: 'monthly',
  first_due: '2026-01-31',
  month_day: null,
  wallet_id: null,
  category_id: null,
  ended_at: null,
  created_at: '2026-01-01T00:00:00.000Z',
  ...over,
});
const pay = (bill_id: string, bill_due: string, occurred_at = `${bill_due}T05:00:00.000Z`): BillPayment => ({
  id: `t-${bill_id}-${bill_due}`,
  bill_id,
  bill_due,
  amount: 1_000_000,
  occurred_at,
});

describe('due days', () => {
  test('monthly on the 31st: on the last day of shorter months (owner, 2026-12-15)', () => {
    assert.deepEqual(dueDays(bill(), '2026-01-01', '2026-06-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']);
    assert.deepEqual(dueDays(bill({ first_due: '2027-12-29' }), '2028-01-01', '2028-03-31'), ['2028-01-29', '2028-02-29', '2028-03-29']);
  });
  test('monthly: nothing before the first due day; across a year end', () => {
    assert.deepEqual(dueDays(bill({ first_due: '2026-11-15' }), '2026-10-01', '2027-01-31'), ['2026-11-15', '2026-12-15', '2027-01-15']);
  });
  test("a share's bill is due on the share's billing day, whatever the first day's date", () => {
    assert.deepEqual(dueDays(bill({ first_due: '2026-12-12', month_day: 30 }), '2026-12-01', '2027-03-31'), [
      '2026-12-30',
      '2027-01-30',
      '2027-02-28',
      '2027-03-30',
    ]);
  });
  test('weekly and every two weeks count from the first day', () => {
    const weekly = bill({ frequency: 'weekly', first_due: '2026-12-03' });
    assert.deepEqual(dueDays(weekly, '2026-12-01', '2026-12-31'), ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
    const biweekly = bill({ frequency: 'biweekly', first_due: '2026-11-26' });
    assert.deepEqual(dueDays(biweekly, '2026-12-01', '2027-01-15'), ['2026-12-10', '2026-12-24', '2027-01-07']);
    // Across the March daylight-saving change elsewhere: day numbers, not hours.
    assert.deepEqual(dueDays(bill({ frequency: 'weekly', first_due: '2027-03-22' }), '2027-03-25', '2027-04-06'), ['2027-03-29', '2027-04-05']);
  });
  test('yearly: same day and month; 29 February falls on the 28th in other years', () => {
    assert.deepEqual(dueDays(bill({ frequency: 'yearly', first_due: '2028-02-29' }), '2028-01-01', '2031-12-31'), [
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
    ]);
    assert.deepEqual(dueDays(bill({ frequency: 'yearly', first_due: '2026-07-10' }), '2026-08-01', '2027-07-09'), []);
  });
  test('nothing after the day it ended', () => {
    const ended = bill({ first_due: '2026-10-05', ended_at: new Date(2026, 11, 20, 9).toISOString() });
    assert.deepEqual(dueDays(ended, '2026-10-01', '2027-02-28'), ['2026-10-05', '2026-11-05', '2026-12-05']);
    assert.equal(nextDueDay(ended, '2026-12-21'), null);
  });
  test('the next due day', () => {
    assert.equal(nextDueDay(bill(), '2026-02-01'), '2026-02-28');
    assert.equal(nextDueDay(bill({ frequency: 'yearly', first_due: '2026-03-01' }), '2026-03-02'), '2027-03-01');
  });
  test('a share shown as a bill: first due on the next billing day from today', () => {
    assert.equal(firstMonthlyDue(15, '2026-12-15'), '2026-12-15');
    assert.equal(firstMonthlyDue(12, '2026-12-15'), '2027-01-12');
    assert.equal(firstMonthlyDue(31, '2027-02-10'), '2027-02-28');
    assert.equal(firstMonthlyDue(31, '2027-01-31'), '2027-01-31');
  });
});

describe('a period of bills', () => {
  const rent = bill({ id: 'rent', name: 'Kos', first_due: '2026-12-01' });
  const net = bill({ id: 'net', name: 'Netflix', logo: 'netflix', amount: 186_000, first_due: '2026-12-15' });
  const gym = bill({ id: 'gym', name: 'Gym', amount: 50_000, frequency: 'weekly', first_due: '2026-12-15', wallet_id: 'w2' });

  test('every due day, by day, unpaid first, with how it stands', () => {
    const dues = duesBetween([rent, net, gym], [pay('net', '2026-12-15')], '2026-12-01', '2026-12-31', '2026-12-15');
    assert.deepEqual(
      dues.map((d) => `${d.day} ${d.bill.id} ${d.state}`),
      [
        '2026-12-01 rent late',
        '2026-12-15 gym today',
        '2026-12-15 net paid',
        '2026-12-22 gym later',
        '2026-12-29 gym later',
      ],
    );
    const totals = billTotals(dues);
    assert.deepEqual(totals, { total: 1_000_000 + 186_000 + 150_000, paid: 186_000, unpaid: 1_150_000, open: 4 });
  });
  test('tomorrow is its own state', () => {
    const dues = duesBetween([net], [], '2026-12-01', '2026-12-31', '2026-12-14');
    assert.equal(dues[0].state, 'tomorrow');
  });
  test('a period runs from its start day and is keyed by the month it ends in', () => {
    assert.deepEqual(periodDays('2026-12', 25), { from: '2026-11-25', to: '2026-12-24' });
    assert.deepEqual(periodDays('2026-12', 1), { from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('"left" counts the bills not paid yet (owner, 2026-12-15)', () => {
  const rent = bill({ id: 'rent', first_due: '2026-12-01', amount: 1_000_000 });
  const gym = bill({ id: 'gym', amount: 50_000, frequency: 'weekly', first_due: '2026-12-15', wallet_id: 'w2' });
  const period = { key: '2026-12', startDay: 1 };

  test('late ones included, paid ones not', () => {
    assert.equal(billsStillDue([rent, gym], [], period, '2026-12-15'), 1_000_000 + 150_000);
    assert.equal(billsStillDue([rent, gym], [pay('rent', '2026-12-01')], period, '2026-12-15'), 150_000);
  });
  test('a period that is over is history: nothing', () => {
    assert.equal(billsStillDue([rent], [], period, '2027-01-01'), 0);
  });
  test('a future period counts what will be due in it', () => {
    assert.equal(billsStillDue([rent], [], { key: '2027-01', startDay: 1 }, '2026-12-15'), 1_000_000);
  });
  test("one wallet: that wallet's bills; a bill without one belongs to the main wallet", () => {
    const main = { walletId: 'w1', mainId: 'w1' };
    assert.equal(billsStillDue([rent, gym], [], period, '2026-12-15', main), 1_000_000);
    assert.equal(billsStillDue([rent, gym], [], period, '2026-12-15', { walletId: 'w2', mainId: 'w1' }), 150_000);
  });
  test('withBills takes them from "left", and moves keep them', () => {
    const s = summarize([], 'IDR', { key: '2026-12', startDay: 1 });
    const income = { ...s, income: 5_000_000, left: 5_000_000 };
    const billed = withBills(income, 1_150_000);
    assert.equal(billed.left, 3_850_000);
    assert.equal(billed.billsDue, 1_150_000);
    assert.equal(withBills(income, 0), income);
    assert.equal(withMoves(billed, { in: 100_000, out: 0, between: 0 }).left, 3_950_000);
  });
});
