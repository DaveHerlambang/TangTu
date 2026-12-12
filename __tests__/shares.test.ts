// Shared subscriptions — Patungan (0.11.0, §4): bill dates, dues, payments oldest first, amount changes, the
// payment note, logo matching and the bell's note. All pure; dates are local, so the tests build them locally.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Share, ShareAmount, ShareMember } from '@/types/models';
import {
  billDate,
  brandSuggestions,
  formatMonthSpan,
  lastBilledMonth,
  leavingMonth,
  matchBrand,
  memberDues,
  monogram,
  monthsBetween,
  nameHash,
  nextAmountMonth,
  paymentNote,
  rateAt,
  settle,
  shareBell,
  shareTotals,
  shiftMonth,
  suggestAmount,
  withAmount,
} from '@/utils/shares';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10);
const share = (over: Partial<Share> = {}): Share => ({
  id: 's1',
  name: 'Spotify Premium Family',
  logo: 'spotify',
  billing_day: 12,
  price: 105000,
  slots: 6,
  wallet_id: null,
  category_id: null,
  ended_at: null,
  created_at: '2026-09-01T00:00:00.000Z',
  ...over,
});
const member = (over: Partial<ShareMember> = {}): ShareMember => ({
  id: 'm1',
  share_id: 's1',
  name: 'Budi',
  start_month: '2026-10',
  end_month: null,
  position: 0,
  created_at: '2026-09-01T00:00:00.000Z',
  amounts: [{ from_month: '2026-10', amount: 17500 }],
  paid_months: 0,
  ...over,
});

describe('months and bill dates', () => {
  test('month keys shift across years', () => {
    assert.equal(shiftMonth('2026-12', 1), '2027-01');
    assert.equal(shiftMonth('2026-01', -1), '2025-12');
    assert.equal(monthsBetween('2026-10', '2027-02'), 4);
    assert.equal(monthsBetween('2026-10', '2026-09'), -1);
  });

  test('day 29–31 falls on the last day of a shorter month', () => {
    assert.equal(billDate('2027-02', 31).getDate(), 28);
    assert.equal(billDate('2028-02', 30).getDate(), 29);
    assert.equal(billDate('2026-04', 31).getDate(), 30);
    assert.equal(billDate('2026-12', 12).getDate(), 12);
  });

  test('the bill day itself counts as billed', () => {
    assert.equal(lastBilledMonth(day(2026, 12, 12), 12), '2026-12');
    assert.equal(lastBilledMonth(day(2026, 12, 11), 12), '2026-11');
    assert.equal(lastBilledMonth(day(2027, 2, 28), 31), '2027-02');
    assert.equal(lastBilledMonth(day(2027, 1, 5), 12), '2026-12');
  });
});

describe('dues', () => {
  test('every billed month from the start month is owed until paid', () => {
    const d = memberDues(share(), member(), day(2026, 12, 13));
    assert.deepEqual(d.due, ['2026-10', '2026-11', '2026-12']);
    assert.deepEqual(d.owed, ['2026-10', '2026-11', '2026-12']);
    assert.equal(d.owedAmount, 52500);
    assert.equal(d.unpaidSince?.getTime(), day(2026, 10, 12).setHours(0));
    assert.equal(d.nextBill?.getTime(), new Date(2027, 0, 12).getTime());
    assert.equal(d.rate, 17500);
    assert.equal(d.paidThrough, null);
  });

  test('payments settle the oldest months first', () => {
    const d = memberDues(share(), member({ paid_months: 2 }), day(2026, 12, 13));
    assert.deepEqual(d.owed, ['2026-12']);
    assert.equal(d.paidThrough, '2026-11');
    assert.equal(d.unpaidSince?.getDate(), 12);
    assert.equal(d.unpaidSince?.getMonth(), 11);
  });

  test('a member who starts later owes nothing yet', () => {
    const d = memberDues(share(), member({ start_month: '2027-01' }), day(2026, 12, 13));
    assert.deepEqual(d.due, []);
    assert.equal(d.owedAmount, 0);
    assert.equal(d.nextBill?.getTime(), new Date(2027, 0, 12).getTime());
  });

  test('before the bill day the month is not owed yet', () => {
    assert.deepEqual(memberDues(share(), member(), day(2026, 10, 11)).due, []);
    assert.deepEqual(memberDues(share(), member(), day(2026, 10, 12)).due, ['2026-10']);
  });

  test('an end month stops the bills', () => {
    const d = memberDues(share(), member({ end_month: '2026-11' }), day(2027, 3, 1));
    assert.deepEqual(d.due, ['2026-10', '2026-11']);
    assert.equal(d.nextBill, null);
    assert.equal(d.left, true);
  });

  test('an ended share bills nothing after its end', () => {
    const ended = share({ ended_at: day(2026, 11, 20).toISOString() });
    const d = memberDues(ended, member(), day(2027, 3, 1));
    assert.deepEqual(d.due, ['2026-10', '2026-11']);
    assert.equal(d.nextBill, null);
    assert.equal(d.left, false);
  });

  test('amount changes apply from their month on; earlier months keep theirs', () => {
    const amounts: ShareAmount[] = [
      { from_month: '2026-10', amount: 17500 },
      { from_month: '2026-12', amount: 20000 },
    ];
    assert.equal(rateAt(amounts, '2026-11'), 17500);
    assert.equal(rateAt(amounts, '2026-12'), 20000);
    assert.equal(rateAt(amounts, '2026-09'), 17500);
    assert.equal(memberDues(share(), member({ amounts }), day(2026, 12, 13)).owedAmount, 55000);
  });

  test('a member paying for two slots is just a bigger amount', () => {
    const d = memberDues(share(), member({ amounts: [{ from_month: '2026-10', amount: 35000 }] }), day(2026, 11, 12));
    assert.equal(d.owedAmount, 70000);
  });
});

describe('paying', () => {
  const amounts: ShareAmount[] = [
    { from_month: '2026-10', amount: 17500 },
    { from_month: '2026-12', amount: 20000 },
  ];
  const dues = memberDues(share(), member({ amounts }), day(2026, 12, 13));

  test('all owed months by default, or fewer, oldest first', () => {
    assert.deepEqual(settle(dues, amounts, 3), { months: ['2026-10', '2026-11', '2026-12'], amount: 55000 });
    assert.deepEqual(settle(dues, amounts, 1), { months: ['2026-10'], amount: 17500 });
  });

  test('never more than is owed, never less than nothing', () => {
    assert.equal(settle(dues, amounts, 9).months.length, 3);
    assert.equal(settle(dues, amounts, -1).amount, 0);
  });
});

describe('editing', () => {
  test('a new amount starts at the next bill', () => {
    assert.equal(nextAmountMonth(share(), member(), day(2026, 12, 13)), '2027-01');
    assert.equal(nextAmountMonth(share(), member(), day(2026, 12, 11)), '2026-12');
    assert.equal(nextAmountMonth(share(), member({ start_month: '2027-03' }), day(2026, 12, 13)), '2027-03');
  });

  test('withAmount replaces planned changes and skips no-ops', () => {
    const base: ShareAmount[] = [{ from_month: '2026-10', amount: 17500 }];
    assert.deepEqual(withAmount(base, '2027-01', 17500), base);
    assert.deepEqual(withAmount(base, '2027-01', 20000), [...base, { from_month: '2027-01', amount: 20000 }]);
    const planned = [...base, { from_month: '2027-02', amount: 25000 }];
    assert.deepEqual(withAmount(planned, '2027-01', 20000), [...base, { from_month: '2027-01', amount: 20000 }]);
    assert.deepEqual(withAmount([], '2026-10', 17500), base);
  });

  test('leaving: the last bill, or the last month paid ahead; null when nothing happened', () => {
    assert.equal(leavingMonth({ due: ['2026-10', '2026-11'], paidThrough: '2026-10' }), '2026-11');
    assert.equal(leavingMonth({ due: ['2026-10'], paidThrough: '2027-01' }), '2027-01');
    assert.equal(leavingMonth({ due: [], paidThrough: null }), null);
  });

  test('the suggestion is price ÷ slots rounded down', () => {
    assert.equal(suggestAmount(105000, 6), 17500);
    assert.equal(suggestAmount(100000, 3), 33333);
    assert.equal(suggestAmount(0, 3), 0);
    assert.equal(suggestAmount(100000, 0), 0);
  });

  test('totals: owed, members paying now, and what is left for the owner', () => {
    const s = {
      ...share(),
      members: [member(), member({ id: 'm2', name: 'Sari', paid_months: 3, amounts: [{ from_month: '2026-10', amount: 35000 }] })],
    };
    assert.deepEqual(shareTotals(s, day(2026, 12, 13)), { owed: 52500, owing: 1, members: 52500, mine: 52500 });
  });
});

describe('words', () => {
  test('month spans', () => {
    assert.equal(formatMonthSpan(['2026-12'], 'en'), 'Dec 2026');
    assert.equal(formatMonthSpan(['2026-10', '2026-11', '2026-12'], 'en'), 'Oct – Dec 2026');
    assert.equal(formatMonthSpan(['2026-12', '2027-01'], 'id'), 'Des 2026 – Jan 2027');
  });

  test('the payment note', () => {
    assert.equal(paymentNote(' Spotify ', 'Budi', ['2026-10', '2026-11'], 'en'), 'Spotify · Budi · Oct – Nov 2026');
  });

  test('logos match a whole word, any case', () => {
    assert.equal(matchBrand('Spotify Premium Family'), 'spotify');
    assert.equal(matchBrand('youtube premium'), 'youtube');
    assert.equal(matchBrand('Claude Max'), 'claude');
    assert.equal(matchBrand('Spotifyish'), null);
    assert.equal(matchBrand('Disney+'), null);
  });

  test('suggestions finish a name', () => {
    assert.deepEqual(brandSuggestions('spo').map((s) => s.key), ['spotify']);
    assert.deepEqual(brandSuggestions('gem').map((s) => s.key), ['gemini']);
    assert.deepEqual(brandSuggestions(''), []);
    assert.deepEqual(brandSuggestions('Spotify'), []);
  });

  test('monogram and colour are stable', () => {
    assert.equal(monogram(' disney+'), 'D');
    assert.equal(monogram('  '), '?');
    assert.equal(nameHash('Disney+', 12), nameHash(' disney+ ', 12));
  });
});

describe('the bell', () => {
  test('names who has not paid the latest bill, once per month', () => {
    const s = { ...share(), members: [member(), member({ id: 'm2', name: 'Sari', paid_months: 2 }), member({ id: 'm3', name: 'Dewi', paid_months: 3 })] };
    const note = shareBell(s, day(2026, 12, 13));
    assert.equal(note?.dedupeKey, 'share:s1:2026-12');
    assert.equal(note?.params.billDate, '2026-12-12');
    assert.deepEqual(note?.params.members, [
      { name: 'Budi', months: 3 },
      { name: 'Sari', months: 1 },
    ]);
  });

  test('nothing when everyone paid or the share ended', () => {
    assert.equal(shareBell({ ...share(), members: [member({ paid_months: 3 })] }, day(2026, 12, 13)), null);
    assert.equal(shareBell({ ...share({ ended_at: day(2026, 12, 1).toISOString() }), members: [member()] }, day(2026, 12, 13)), null);
  });
});
