// Backups kept in the Database (0.13.0, docs/SPEC.md §11): the pure rules — what a backup holds, when the automatic
// one is due, how long one is kept, the review before a restore, names and dates.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { makeBackup, type BackupRow } from '@/db/backupRepository';
import { makeTranslator } from '@/i18n/core';
import {
  AUTO_BACKUP_DAYS,
  BACKUP_KEEP_DAYS,
  autoBackupDue,
  backupCounts,
  backupFileName,
  backupWhen,
  hasContent,
  isBackupKind,
  keptUntil,
  readCounts,
  restoreDiff,
} from '@/utils/backupHistory';

const DAY = 24 * 60 * 60 * 1000;
const tx = (id: string, share_member_id: string | null = null): BackupRow => ({
  id,
  kind: share_member_id ? 'INCOME' : 'EXPENSE',
  amount: 1000,
  occurred_at: '2026-12-01T00:00:00.000Z',
  share_member_id,
});

describe('what a backup holds', () => {
  const backup = makeBackup(
    {
      Wallets: [{ id: 'w1' }, { id: 'w2' }],
      Categories: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }],
      Transactions: [tx('t1'), tx('t2'), tx('t3', 'm1'), tx('t4', '')],
      Moves: [{ id: 'mv1' }],
      Shares: [{ id: 's1' }],
      Bills: [{ id: 'b1' }, { id: 'b2' }],
    },
    {},
  );

  test('counts every kind of row; a payment is a transaction that names a member', () => {
    assert.deepEqual(backupCounts(backup), { transactions: 4, categories: 3, wallets: 2, moves: 1, shares: 1, payments: 1, bills: 2 });
  });

  test('a file from before wallets, shares and bills counts them as none', () => {
    const old = makeBackup({ Categories: [{ id: 'c1' }], Transactions: [tx('t1')] }, {});
    assert.deepEqual(backupCounts(old), { transactions: 1, categories: 1, wallets: 0, moves: 0, shares: 0, payments: 0, bills: 0 });
  });

  test('the main wallet alone is nothing worth a backup', () => {
    assert.equal(hasContent(backupCounts(makeBackup({ Wallets: [{ id: 'w1' }] }, {}))), false);
    assert.equal(hasContent(backupCounts(backup)), true);
    assert.equal(hasContent({ transactions: 0, categories: 0, wallets: 1, moves: 0, shares: 1, payments: 0, bills: 0 }), true);
    assert.equal(hasContent({ transactions: 0, categories: 0, wallets: 1, moves: 0, shares: 0, payments: 0, bills: 1 }), true);
  });

  test('counts read back from the database are whole numbers from 0, anything else is 0', () => {
    assert.deepEqual(readCounts({ transactions: 12, categories: -1, wallets: 1.5, moves: '3', shares: null }), {
      transactions: 12,
      categories: 0,
      wallets: 0,
      moves: 0,
      shares: 0,
      payments: 0,
      bills: 0,
    });
    assert.deepEqual(readCounts(null), readCounts([]));
  });

  test('kinds', () => {
    for (const k of ['manual', 'auto', 'before_restore']) assert.equal(isBackupKind(k), true);
    for (const k of ['Manual', 'weekly', '', null]) assert.equal(isBackupKind(k), false);
  });
});

describe('the automatic backup (owner: every 2 weeks)', () => {
  const now = new Date('2026-12-28T10:00:00.000Z');

  test('is due when there is no backup yet', () => {
    assert.equal(autoBackupDue(null, now), true);
  });

  test('is due from 14 days after the newest backup, not before', () => {
    assert.equal(AUTO_BACKUP_DAYS, 14);
    assert.equal(autoBackupDue(new Date(now.getTime() - 14 * DAY).toISOString(), now), true);
    assert.equal(autoBackupDue(new Date(now.getTime() - 14 * DAY + 60_000).toISOString(), now), false);
    assert.equal(autoBackupDue(new Date(now.getTime() - DAY).toISOString(), now), false);
  });

  test('a date it cannot read counts as no backup', () => {
    assert.equal(autoBackupDue('yesterday', now), true);
  });
});

test('a backup is kept 60 days (owner)', () => {
  assert.equal(BACKUP_KEEP_DAYS, 60);
  assert.equal(keptUntil(new Date('2026-12-01T00:00:00.000Z')).toISOString(), '2027-01-30T00:00:00.000Z');
});

test('the review before a restore lists each kind of row now and after', () => {
  const now = { transactions: 486, categories: 12, wallets: 4, moves: 23, shares: 3, payments: 41, bills: 6 };
  const after = { transactions: 470, categories: 12, wallets: 4, moves: 20, shares: 3, payments: 38, bills: 5 };
  assert.deepEqual(restoreDiff(now, after), [
    { key: 'transactions', now: 486, after: 470 },
    { key: 'categories', now: 12, after: 12 },
    { key: 'wallets', now: 4, after: 4 },
    { key: 'shares', now: 3, after: 3 },
    { key: 'payments', now: 41, after: 38 },
    { key: 'bills', now: 6, after: 5 },
  ]);
});

test('names and dates', () => {
  assert.equal(backupFileName('TangTu', '2026-12-11T13:15:00.000Z'), 'TangTu-backup-2026-12-11.json');
  const at = new Date(2026, 11, 11, 20, 5).toISOString();
  assert.equal(backupWhen(at, makeTranslator('en')), '11 Dec 2026, 20:05');
  assert.equal(backupWhen(at, makeTranslator('id')), '11 Des 2026, 20:05');
});
