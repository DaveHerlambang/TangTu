// Wallets and moves (0.7.0, docs/SPEC.md §3, §5): the pure rules the repositories and screens use.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { DomainError } from '@/db/errors';
import { cleanMove, cleanWalletName, findWalletClash, sortWallets } from '@/db/walletsRepository';
import { makeTranslator } from '@/i18n/core';
import type { Move, Wallet } from '@/types/models';
import { sanitizePrefs } from '@/utils/sanitizePrefs';
import { groupByDay, moveTotals, summarize, withMoves, withMovesByDay } from '@/utils/summary';
import { walletName } from '@/utils/walletNames';

import { memoryData, testId } from './support/memory';

const throwsCode = (fn: () => unknown, code: string) => assert.throws(fn, (e: unknown) => e instanceof DomainError && e.code === code);
const at = (d: number) => new Date(2026, 10, d, 12).toISOString();
const MAIN = testId(901);
const SAVE = testId(902);
const CASH = testId(903);
const move = (id: number, from: string, to: string, amount: number): Move => ({
  id: testId(id), from_wallet_id: from, to_wallet_id: to, amount, note: '', occurred_at: at(25), created_at: at(25), updated_at: at(25),
});
const wallet = (id: string, patch: Partial<Wallet> = {}): Wallet => ({
  id, name: 'W', is_main: false, icon: 'wallet', tint: 'sky', position: 1, start_balance: 0, balance_since: null, archived_at: null, created_at: at(1),
  kind: 'wallet', statement_day: null, due_after_days: null, card_limit: null, opening_debt: 0, ...patch,
});

describe('moves in the totals', () => {
  const moves = [move(1, MAIN, SAVE, 3_000_000), move(2, SAVE, CASH, 200_000)];
  test('seen from a wallet: what came in and went out; from all wallets: what moved between them', () => {
    assert.deepEqual(moveTotals(moves, MAIN), { in: 0, out: 3_000_000, between: 3_200_000 });
    assert.deepEqual(moveTotals(moves, SAVE), { in: 3_000_000, out: 200_000, between: 3_200_000 });
    assert.deepEqual(moveTotals(moves, null), { in: 0, out: 0, between: 3_200_000 });
  });

  test('off (the default): spending and income are only what really came and went', async () => {
    const db = memoryData();
    const salary = await db.createCategory({ kind: 'INCOME', name: 'Gaji', templateKey: null, icon: 'cash', tint: 'mint' });
    const food = await db.createCategory({ kind: 'EXPENSE', name: 'Makan', templateKey: null, icon: 'fast-food', tint: 'peach' });
    await db.createTransaction({ kind: 'INCOME', amount: 8_500_000, currency: 'IDR', categoryId: salary, walletId: MAIN, note: '', occurredAt: at(25) });
    await db.createTransaction({ kind: 'EXPENSE', amount: 109_000, currency: 'IDR', categoryId: food, walletId: MAIN, note: '', occurredAt: at(26) });
    await db.createTransaction({ kind: 'EXPENSE', amount: 450_000, currency: 'IDR', categoryId: food, walletId: SAVE, note: '', occurredAt: at(27) });
    const rows = await db.listTransactions({ start: at(1), end: at(30), walletId: MAIN });
    const plain = summarize(rows, 'IDR', { key: '2026-11', startDay: 1, now: new Date(2026, 10, 30) });
    assert.equal(plain.spent, 109_000, 'the 3 million moved to savings is not spending');
    assert.equal(plain.income, 8_500_000);
    // On: the main wallet "spent" the move; "left" and the daily average follow, the categories don't.
    const counted = withMoves(plain, moveTotals(moves, MAIN));
    assert.equal(counted.spent, 3_109_000);
    assert.equal(counted.left, 8_500_000 - 3_109_000);
    assert.equal(counted.dailyAverage, Math.round(3_109_000 / 30));
    assert.deepEqual(counted.byCategory, plain.byCategory);
    // Each wallet's own transactions only.
    const savings = summarize(await db.listTransactions({ start: at(1), end: at(30), walletId: SAVE }), 'IDR', { key: '2026-11', startDay: 1 });
    assert.equal(savings.spent, 450_000);
  });
});

describe('wallet rules', () => {
  test('names: trimmed and collapsed; empty only for the main wallet (named from the dictionary)', () => {
    assert.equal(cleanWalletName('  Tabungan   darurat ', false), 'Tabungan darurat');
    assert.equal(cleanWalletName('   ', true), null);
    assert.equal(cleanWalletName(null, true), null);
    throwsCode(() => cleanWalletName('  ', false), 'wallet.nameEmpty');
  });
  test('an active wallet with the same name (any case) clashes; an archived one or itself does not', () => {
    const list = [wallet(SAVE, { name: 'Tabungan' }), wallet(CASH, { name: 'Tunai', archived_at: at(2) })];
    assert.equal(findWalletClash('tabungan', list)?.id, SAVE);
    assert.equal(findWalletClash('Tabungan', list, SAVE), null);
    assert.equal(findWalletClash('Tunai', list), null);
    assert.equal(findWalletClash(null, list), null);
  });
  test('the main wallet first, then the user order', () => {
    const sorted = sortWallets([wallet(CASH, { position: 2 }), wallet(SAVE, { position: 1 }), wallet(MAIN, { is_main: true, position: 5, name: null })]);
    assert.deepEqual(sorted.map((w) => w.id), [MAIN, SAVE, CASH]);
  });
  test('a move: between two different wallets, a whole amount above zero, the note trimmed', () => {
    const base = { fromWalletId: MAIN, toWalletId: SAVE, amount: 5000, note: '  nabung   bulanan ', occurredAt: at(25) };
    assert.equal(cleanMove(base).note, 'nabung bulanan');
    throwsCode(() => cleanMove({ ...base, toWalletId: MAIN }), 'move.sameWallet');
    throwsCode(() => cleanMove({ ...base, amount: 0 }), 'move.amount');
    throwsCode(() => cleanMove({ ...base, amount: 12.5 }), 'move.amount');
  });
  test('the main wallet is named in the app language until renamed', () => {
    assert.equal(walletName({ name: null }, makeTranslator('en')), 'Main wallet');
    assert.equal(walletName({ name: null }, makeTranslator('id')), 'Dompet utama');
    assert.equal(walletName({ name: 'Rekening BCA' }, makeTranslator('id')), 'Rekening BCA');
  });
  test('"count moves" is a preference that travels in a backup, and only as true or false', () => {
    assert.deepEqual(sanitizePrefs({ countMoves: true }), { countMoves: true });
    assert.deepEqual(sanitizePrefs({ countMoves: 'yes' }), {});
  });
});

test('moves join the days of the list; a day with only a move gets its own group, and its figure stays 0', async () => {
  const db = memoryData();
  const food = await db.createCategory({ kind: 'EXPENSE', name: 'Makan', templateKey: null, icon: 'fast-food', tint: 'peach' });
  await db.createTransaction({ kind: 'EXPENSE', amount: 35_500, currency: 'IDR', categoryId: food, note: '', occurredAt: new Date(2026, 10, 26, 12).toISOString() });
  const rows = await db.listTransactions({ start: at(1), end: at(30) });
  const moves = [
    { ...move(1, MAIN, SAVE, 3_000_000), occurred_at: new Date(2026, 10, 25, 9).toISOString() },
    { ...move(2, MAIN, SAVE, 100_000), occurred_at: new Date(2026, 10, 26, 18).toISOString() },
  ];
  const days = withMovesByDay(groupByDay(rows, 'IDR'), moves);
  assert.deepEqual(days.map((d) => d.key), ['2026-11-26', '2026-11-25']);
  assert.deepEqual(days[0].entries.map((e) => e.kind), ['move', 'tx'], 'newest first inside the day');
  assert.equal(days[0].spent, 35_500, 'a move is not spending');
  assert.equal(days[1].spent, 0);
});
