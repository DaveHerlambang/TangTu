// A bell message's detail sheet (0.8.1, option B): tiles, bars, chips and progress built from what the row stores.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Activity } from '@/db/activityRepository';
import { makeTranslator } from '@/i18n/core';
import { activityDetail } from '@/utils/activityDetail';
import { describeActivity } from '@/utils/activityText';

import { testId } from './support/memory';

const EN = makeTranslator('en');
const ID = makeTranslator('id');
const at = '2026-11-30T03:43:00.000Z';
const cat = (n: number, template: 'shopping' | 'food' | 'groceries') => ({ id: testId(n), name: null, template_key: template });

const recap = (patch: Partial<Extract<Activity, { kind: 'recap' }>['params']> = {}): Activity => ({
  id: testId(1),
  kind: 'recap',
  created_at: at,
  params: {
    period: '2026-10',
    startDay: 1,
    currency: 'IDR',
    spent: 11_686_000,
    income: 9_732_500,
    left: -1_953_500,
    count: 96,
    top: [
      { ...cat(11, 'shopping'), spent: 3_291_500 },
      { ...cat(12, 'food'), spent: 3_279_500 },
      { ...cat(13, 'groceries'), spent: 2_228_000 },
    ],
    biggest: { amount: 832_500, note: 'Kaos', occurred_at: at, category: cat(11, 'shopping') },
    compare: [
      { ...cat(11, 'shopping'), direction: 'up' },
      { ...cat(13, 'groceries'), direction: 'down' },
    ],
    ...patch,
  },
});

const tanggalTua = (daysLeft: number): Activity => ({
  id: testId(2),
  kind: 'tanggal_tua',
  created_at: at,
  params: { period: '2026-11', startDay: 1, currency: 'IDR', daysLeft, left: 1_913_010, perDay: Math.floor(1_913_010 / daysLeft) },
});

describe('month recap', () => {
  test('past the income: spent, income, a calm muted "more than your income" tile (no minus), transactions', () => {
    const d = activityDetail(recap(), EN)!;
    assert.deepEqual(
      d.tiles.map((t) => t.key),
      ['spent', 'income', 'over', 'count'],
    );
    const over = d.tiles.find((t) => t.key === 'over')!;
    assert.equal(over.value, 'Rp 1.953.500');
    assert.equal(over.tone, 'muted');
    assert.equal(over.label, 'More than your income');
  });
  test('within the income it shows what is left; without income only spending and the count', () => {
    assert.deepEqual(
      activityDetail(recap({ left: 500_000, spent: 9_232_500 }), EN)!.tiles.map((t) => t.key),
      ['spent', 'income', 'left', 'count'],
    );
    assert.deepEqual(
      activityDetail(recap({ income: 0, left: -11_686_000 }), EN)!.tiles.map((t) => t.key),
      ['spent', 'count'],
    );
  });
  test('top categories as bars: share of spending and length against the largest', () => {
    const bars = activityDetail(recap(), EN)!.bars!;
    assert.equal(bars.title, 'Top categories');
    assert.deepEqual(
      bars.items.map((b) => [b.name, b.percent, b.width]),
      [
        ['Shopping', 28, 100],
        ['Food & Drinks', 28, 100],
        ['Groceries', 19, 68],
      ],
    );
  });
  test('biggest purchase, higher/lower chips and the labelled month, in both languages', () => {
    const en = activityDetail(recap(), EN)!;
    assert.deepEqual(en.biggest && [en.biggest.amount, en.biggest.what], ['Rp 832.500', 'Kaos']);
    assert.deepEqual(en.chips, [
      { label: 'Higher than usual', direction: 'up', names: ['Shopping'] },
      { label: 'Lower than usual', direction: 'down', names: ['Groceries'] },
    ]);
    assert.equal(en.footer, 'Month: 1 Oct – 31 Oct');
    const id = activityDetail(recap({ startDay: 25 }), ID)!;
    assert.match(id.footer!, /^Periode: /);
    assert.equal(id.tiles[0].label, 'Pengeluaran');
  });
  test('an older row without biggest or comparisons still shows its figures', () => {
    const d = activityDetail(recap({ biggest: undefined, compare: undefined }), EN)!;
    assert.equal(d.biggest, undefined);
    assert.equal(d.chips, undefined);
  });
});

describe('tanggal tua', () => {
  test('days to go: left, about per day, and how far into the period we are', () => {
    const d = activityDetail(tanggalTua(5), EN)!;
    assert.deepEqual(
      d.tiles.map((t) => [t.key, t.value]),
      [
        ['left', 'Rp 1.913.010'],
        ['perDay', 'Rp 382.602'],
      ],
    );
    assert.equal(d.progress!.label, '5 days left');
    assert.equal(d.progress!.fraction, 26 / 30);
  });
  test('the last day: no "per day" (it would repeat what is left), and the list says so too', () => {
    const d = activityDetail(tanggalTua(1), EN)!;
    assert.deepEqual(
      d.tiles.map((t) => t.key),
      ['left'],
    );
    assert.equal(d.progress!.label, 'Last day');
    assert.equal(d.progress!.fraction, 1);
    assert.equal(describeActivity(tanggalTua(1), EN).body.split('\n')[0], 'Last day of November 2026: you have Rp 1.913.010 left.');
    assert.equal(describeActivity(tanggalTua(1), ID).body.split('\n')[0], 'Hari terakhir November 2026: sisa Rp 1.913.010.');
  });
});

test("restore: counts and dates, the undo date highlighted; an undone restore is a sentence; What's new has its own page", () => {
  const d = activityDetail(
    {
      id: testId(3),
      kind: 'restore',
      created_at: at,
      params: { exportedAt: '2026-11-28T14:40:00.000Z', categories: 10, transactions: 540, undoUntil: '2026-12-05T14:40:00.000Z' },
    },
    EN,
  )!;
  assert.deepEqual(
    d.tiles.map((t) => t.value),
    ['10', '540'],
  );
  assert.deepEqual(d.facts, [
    { label: 'Backup from', value: '28 Nov 2026' },
    { label: 'You can undo it until', value: '5 Dec 2026', highlight: true },
  ]);
  assert.ok(activityDetail({ id: testId(4), kind: 'restore_undone', created_at: at, params: {} }, EN)!.text);
  assert.equal(activityDetail({ id: testId(5), kind: 'whats_new', created_at: at, params: { version: '0.8.0' } }, EN), null);
});
