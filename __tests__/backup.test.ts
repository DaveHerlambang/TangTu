// Backup format and validation (§11), and the mock-data dev tool (§12). Since 0.5.0 the restore itself is the
// database function `replace_all_data`, tested on PGlite (schema.test.ts): all or nothing, new ids, columns by
// name, another account untouched.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { BACKUP_SCHEMA_VERSION, backupSummary, makeBackup, validateBackup, type BackupFile, type BackupRow } from '@/db/backupRepository';
import { toCategory } from '@/db/categoriesRepository';
import { DomainError } from '@/db/errors';
import { toTransaction } from '@/db/transactionsRepository';
import { buildMockBackup } from '@/dev/mockData';
import type { TransactionWithCategory } from '@/types/models';
import { periodKey, periodRange, shiftPeriodKey } from '@/utils/format';
import { sanitizePrefs } from '@/utils/sanitizePrefs';
import { summarize } from '@/utils/summary';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const throwsCode = (fn: () => unknown, code: string) => assert.throws(fn, (e: unknown) => e instanceof DomainError && e.code === code);

const prefs = { defaultTheme: 'dark', language: 'id', periodStartDay: 25, devToolsHidden: false } as const;

/** Through JSON, as a file would be. */
const roundTrip = (b: BackupFile): unknown => JSON.parse(JSON.stringify(b));

/** A backup's rows as the app reads them (to total them like the screens do). */
function rowsOf(backup: BackupFile): TransactionWithCategory[] {
  const categories = new Map(
    (backup.tables.Categories ?? []).map((c) => [String(c.id), toCategory(c as unknown as Parameters<typeof toCategory>[0])]),
  );
  return (backup.tables.Transactions ?? []).map((t) => {
    const row = toTransaction(t as unknown as Parameters<typeof toTransaction>[0]);
    return { ...row, category: categories.get(String(row.category_id))! };
  });
}

describe('the file', () => {
  test('the same format 1 as the offline version, with the preferences and a summary', () => {
    const tables = {
      Categories: [
        {
          id: 1,
          name: 'Kopi',
          template_key: null,
          kind: 'EXPENSE',
          icon: 'cafe',
          tint: 'amber',
          position: 0,
          archived_at: null,
          created_at: at(2026, 1, 1),
        },
      ],
      Transactions: [] as BackupRow[],
    };
    const backup = makeBackup(tables, prefs, new Date(2026, 10, 19, 10));
    assert.equal(backup.app, 'TangTu');
    assert.equal(backup.format, 1);
    assert.equal(backup.schemaVersion, BACKUP_SCHEMA_VERSION);
    assert.equal(BACKUP_SCHEMA_VERSION, 8, 'cards since 0.15.0: 0.14.x (and older) refuse such a file as newer');
    assert.deepEqual(backupSummary(backup), { exportedAt: new Date(2026, 10, 19, 10), categories: 1, transactions: 0 });
    assert.ok(!('Activity' in backup.tables), 'the bell is never backed up');
  });

  test('preferences go through sanitizePrefs (unknown keys and bad values dropped)', () => {
    assert.deepEqual(sanitizePrefs({ ...prefs, periodStartDay: 40, defaultTheme: 'neon', lastBackupAt: 'x', extra: 1 }), {
      language: 'id',
      devToolsHidden: false,
    });
  });
});

describe('validation: backup files are untrusted', () => {
  const good = (): BackupFile => ({
    app: 'TangTu',
    format: 1,
    schemaVersion: 2,
    exportedAt: new Date(2026, 10, 1).toISOString(),
    prefs: {},
    tables: {
      Categories: [
        {
          id: 1,
          name: 'Kopi',
          template_key: null,
          kind: 'EXPENSE',
          icon: 'cafe',
          tint: 'amber',
          position: 0,
          archived_at: null,
          created_at: at(2026, 1, 1),
        },
      ],
      Transactions: [],
    },
  });

  test('a sound backup passes: one written by the offline version (whole-number ids) or by 0.5.0 (UUIDs)', () => {
    assert.equal(validateBackup(good()).tables.Categories?.length, 1);
    assert.equal(validateBackup({ ...good(), schemaVersion: 3 }).tables.Categories?.length, 1);
    const online = { ...good(), schemaVersion: 4 };
    online.tables = { Categories: [{ ...good().tables.Categories![0], id: '6f1c2a4e-8b0d-4c3e-9a51-2d7f0e9b4c11' }] };
    assert.equal(validateBackup(online).tables.Categories?.length, 1);
  });
  test('not a TangTu backup', () => {
    for (const bad of [null, 42, 'x', [], {}, { ...good(), app: 'TracKar' }, { ...good(), tables: [] }, { ...good(), tables: null }]) {
      throwsCode(() => validateBackup(bad), 'backup.notApp');
    }
  });
  test('from a newer version of the app', () => {
    throwsCode(() => validateBackup({ ...good(), schemaVersion: BACKUP_SCHEMA_VERSION + 1 }), 'backup.newer');
    throwsCode(() => validateBackup({ ...good(), format: 2 }), 'backup.newer');
  });
  test('damaged', () => {
    const cases: unknown[] = [
      { ...good(), tables: { Categories: 'rows' } },
      { ...good(), tables: { Categories: [null] } },
      { ...good(), tables: { Categories: [[1, 2]] } },
      { ...good(), tables: { Categories: [{ id: 1, name: { evil: true } }] } },
      { ...good(), schemaVersion: '2' },
      { ...good(), exportedAt: 'yesterday' },
    ];
    for (const bad of cases) throwsCode(() => validateBackup(bad), 'backup.damaged');
  });
  test('a transaction breaking the money or date rules makes the file damaged (0.4.1)', () => {
    const tx = {
      id: 1,
      kind: 'EXPENSE',
      amount: 18_000,
      currency: 'IDR',
      category_id: 1,
      note: '',
      occurred_at: at(2026, 10, 1),
      created_at: at(2026, 10, 1),
      updated_at: at(2026, 10, 1),
    };
    const withTx = (row: Record<string, unknown>) => ({ ...good(), tables: { ...good().tables, Transactions: [row] } });
    assert.equal(validateBackup(withTx(tx)).tables.Transactions?.length, 1);
    // A 0.1.x row in another currency is fine: only what is surely broken is refused.
    assert.equal(validateBackup(withTx({ ...tx, amount: 450, currency: 'USD' })).tables.Transactions?.length, 1);
    for (const bad of [
      { amount: 12.5 },
      { amount: 0 },
      { amount: -500 },
      { amount: '18000' },
      { amount: null },
      { occurred_at: 'garbage' },
      { occurred_at: '2026-11-01' },
      { occurred_at: '2026-13-45T10:00:00.000Z' },
      { occurred_at: null },
    ]) {
      throwsCode(() => validateBackup(withTx({ ...tx, ...bad })), 'backup.damaged');
    }
  });
  test('empty: restoring it would erase everything', () => {
    throwsCode(() => validateBackup({ ...good(), tables: {} }), 'backup.empty');
    throwsCode(() => validateBackup({ ...good(), tables: { Categories: [], Transactions: [] } }), 'backup.empty');
  });
  test('missing prefs read as none', () => {
    const { prefs: _p, ...rest } = good();
    assert.deepEqual(validateBackup(rest).prefs, {});
  });
});

describe('mock data (dev tool)', () => {
  const now = new Date(2026, 10, 19, 15, 30);

  test('deterministic, nothing in the future, kinds match, and the file passes validation', () => {
    const first = buildMockBackup(6, 1, now);
    const second = buildMockBackup(6, 1, now);
    assert.deepEqual(first, second);
    assert.equal(first.summary.categories, 10);
    assert.equal(first.backup.tables.Categories?.length, 10);
    assert.ok(first.summary.transactions > 300, `only ${first.summary.transactions} transactions`);
    const rows = rowsOf(first.backup);
    assert.ok(rows.every((t) => t.occurred_at <= now.toISOString()));
    assert.ok(
      rows.every((t) => t.kind === t.category.kind),
      'every transaction is in a category of its kind',
    );
    // A year of mock data is a backup the app would accept (every backup the app writes must pass).
    assert.ok(validateBackup(roundTrip(buildMockBackup(12, 25, now).backup)).tables.Transactions!.length > 0);
  });

  test('shares (0.11.2): three subscriptions, every payment settles months its member is billed for', () => {
    const { backup } = buildMockBackup(6, 1, now);
    const shares = backup.tables.Shares ?? [];
    const members = backup.tables.ShareMembers ?? [];
    assert.equal(shares.length, 3);
    assert.ok(members.length >= 8);
    assert.ok((backup.tables.ShareAmounts ?? []).every((a) => members.some((m) => m.id === a.member_id)));
    assert.ok(members.every((m) => shares.some((s) => s.id === m.share_id)));
    const payments = (backup.tables.Transactions ?? []).filter((t) => t.share_member_id !== undefined);
    assert.ok(payments.length >= 6);
    assert.ok(payments.every((t) => t.kind === 'INCOME' && members.some((m) => m.id === t.share_member_id) && Number(t.share_months) > 0));
    // The file the dev gear restores is one the app accepts, shares and all.
    assert.equal(validateBackup(roundTrip(backup)).tables.Shares?.length, 3);
  });

  test('wallets (0.7.2): three, every transaction and move points at one of them, and no balance goes below zero', () => {
    const { backup, summary } = buildMockBackup(6, 1, now);
    const wallets = backup.tables.Wallets ?? [];
    const moves = backup.tables.Moves ?? [];
    assert.equal(summary.wallets, 3);
    assert.equal(wallets.filter((w) => w.is_main === 1).length, 1);
    assert.ok(summary.moves > 0 && moves.length === summary.moves);
    const ids = new Set(wallets.map((w) => w.id));
    assert.ok((backup.tables.Transactions ?? []).every((t) => ids.has(t.wallet_id ?? -1)));
    assert.ok(moves.every((m) => ids.has(m.from_wallet_id ?? -1) && ids.has(m.to_wallet_id ?? -1) && m.from_wallet_id !== m.to_wallet_id));
    // The balance as wallet_balances() computes it: start + income − expenses − moves out + moves in, from balance_since.
    for (const w of wallets) {
      const since = String(w.balance_since);
      let balance = Number(w.start_balance);
      for (const t of backup.tables.Transactions ?? []) {
        if (t.wallet_id === w.id && String(t.occurred_at) >= since) balance += t.kind === 'INCOME' ? Number(t.amount) : -Number(t.amount);
      }
      for (const m of moves) {
        if (String(m.occurred_at) < since) continue;
        if (m.from_wallet_id === w.id) balance -= Number(m.amount);
        if (m.to_wallet_id === w.id) balance += Number(m.amount);
      }
      assert.ok(balance >= 0, `wallet ${String(w.name ?? 'main')} ends at ${balance}`);
    }
    assert.ok(validateBackup(roundTrip(backup)).tables.Moves!.length === moves.length);
  });

  test('salary on the start day of each period; big and quiet months differ', () => {
    const rows = rowsOf(buildMockBackup(12, 25, now).backup);
    const current = periodKey(now, 25);
    const spent: number[] = [];
    for (let back = 11; back >= 0; back--) {
      const key = shiftPeriodKey(current, -back);
      const { start, end } = periodRange(key, 25);
      const inPeriod = rows.filter((r) => r.occurred_at >= start && r.occurred_at < end);
      const salary = inPeriod.filter((r) => r.kind === 'INCOME' && r.category.template_key === 'salary');
      assert.equal(salary.length, 1, key);
      assert.equal(new Date(salary[0].occurred_at).getDate(), 25, key);
      spent.push(summarize(inPeriod, 'IDR', { key, startDay: 25 }).spent);
      assert.ok(
        inPeriod.every((r) => r.currency === 'IDR'),
        `rupiah only: ${key}`,
      );
    }
    const past = spent.slice(0, -1); // the current period is partial
    assert.ok(Math.max(...past) > Math.min(...past) * 1.5, `too flat: ${past.join(', ')}`);
  });
});

describe('wallets in the file (0.7.0, schemaVersion 5)', () => {
  const v5 = (): BackupFile => ({
    app: 'TangTu',
    format: 1,
    schemaVersion: 5,
    exportedAt: at(2026, 11, 29),
    prefs: {},
    tables: {
      Wallets: [
        {
          id: 'w1',
          name: null,
          is_main: 1,
          icon: 'wallet',
          tint: 'sky',
          position: 0,
          start_balance: 1_200_000,
          balance_since: at(2026, 11, 1),
          archived_at: null,
          created_at: at(2026, 11, 1),
        },
        {
          id: 'w2',
          name: 'Tabungan',
          is_main: 0,
          icon: 'shield-checkmark',
          tint: 'mint',
          position: 1,
          start_balance: 0,
          balance_since: at(2026, 11, 1),
          archived_at: null,
          created_at: at(2026, 11, 1),
        },
      ],
      Categories: [
        {
          id: 'c1',
          name: 'Gaji',
          template_key: null,
          kind: 'INCOME',
          icon: 'cash',
          tint: 'mint',
          position: 0,
          archived_at: null,
          created_at: at(2026, 1, 1),
        },
      ],
      Transactions: [
        {
          id: 't1',
          kind: 'INCOME',
          amount: 8_500_000,
          currency: 'IDR',
          category_id: 'c1',
          wallet_id: 'w1',
          note: '',
          occurred_at: at(2026, 11, 25),
          created_at: at(2026, 11, 25),
          updated_at: at(2026, 11, 25),
        },
      ],
      Moves: [
        {
          id: 'm1',
          from_wallet_id: 'w1',
          to_wallet_id: 'w2',
          amount: 3_000_000,
          note: 'Nabung',
          occurred_at: at(2026, 11, 25),
          created_at: at(2026, 11, 25),
          updated_at: at(2026, 11, 25),
        },
      ],
    },
  });
  test('a sound file with wallets and moves passes; an older version would call it newer', () => {
    assert.equal(validateBackup(v5()).tables.Moves?.length, 1);
    throwsCode(() => validateBackup(v5(), 4), 'backup.newer');
  });
  test('a move or a starting balance breaking the money or date rules makes the file damaged', () => {
    const b1 = v5();
    b1.tables.Moves![0] = { ...b1.tables.Moves![0], amount: 0 };
    throwsCode(() => validateBackup(b1), 'backup.damaged');
    const b2 = v5();
    b2.tables.Wallets![1] = { ...b2.tables.Wallets![1], start_balance: -5 };
    throwsCode(() => validateBackup(b2), 'backup.damaged');
    const b3 = v5();
    b3.tables.Wallets![1] = { ...b3.tables.Wallets![1], balance_since: 'yesterday' };
    throwsCode(() => validateBackup(b3), 'backup.damaged');
  });
  test('wallets alone are an empty backup (every account has its main wallet)', () => {
    const b = v5();
    b.tables = { Wallets: b.tables.Wallets };
    throwsCode(() => validateBackup(b), 'backup.empty');
  });
});

describe('shares in the file (0.11.0, schemaVersion 6)', () => {
  const v6 = (): BackupFile => ({
    app: 'TangTu',
    format: 1,
    schemaVersion: 6,
    exportedAt: at(2026, 12, 13),
    prefs: {},
    tables: {
      Shares: [
        {
          id: 's1',
          name: 'Spotify Premium Family',
          logo: 'spotify',
          billing_day: 12,
          price: 105_000,
          slots: 6,
          wallet_id: null,
          category_id: null,
          ended_at: null,
          created_at: at(2026, 10, 1),
        },
      ],
      ShareMembers: [{ id: 'm1', share_id: 's1', name: 'Budi', start_month: '2026-10', end_month: null, position: 0, created_at: at(2026, 10, 1) }],
      ShareAmounts: [{ member_id: 'm1', from_month: '2026-10', amount: 17_500 }],
    },
  });
  test('a file with only a share is not empty; an older version would call it newer', () => {
    assert.equal(validateBackup(v6()).tables.ShareAmounts?.length, 1);
    throwsCode(() => validateBackup(v6(), 5), 'backup.newer');
  });
  test('a price or an amount that is not a whole number above zero makes the file damaged', () => {
    const b1 = v6();
    b1.tables.Shares![0] = { ...b1.tables.Shares![0], price: 0 };
    throwsCode(() => validateBackup(b1), 'backup.damaged');
    const b2 = v6();
    b2.tables.ShareAmounts![0] = { ...b2.tables.ShareAmounts![0], amount: 17_500.5 };
    throwsCode(() => validateBackup(b2), 'backup.damaged');
  });
  test('shares are not money that moved: a huge price does not count toward the total', () => {
    const b = v6();
    b.tables.Shares![0] = { ...b.tables.Shares![0], price: 999_999_999_999_999 };
    b.tables.ShareAmounts = Array.from({ length: 12 }, (_, i) => ({ member_id: 'm1', from_month: `2027-${String(i + 1).padStart(2, '0')}`, amount: 999_999_999_999_999 }));
    assert.equal(validateBackup(b).tables.Shares?.length, 1);
  });
});

describe('bills (0.14.0, schemaVersion 7)', () => {
  const v7 = (): BackupFile => ({
    app: 'TangTu',
    format: 1,
    schemaVersion: 7,
    exportedAt: at(2026, 12, 15),
    prefs: {},
    tables: {
      Bills: [
        {
          id: 'b1',
          share_id: null,
          name: 'Kos',
          logo: null,
          amount: 1_500_000,
          frequency: 'monthly',
          first_due: '2026-12-01',
          wallet_id: null,
          category_id: null,
          ended_at: null,
          created_at: at(2026, 11, 20),
        },
        // A share's bill takes everything from the share.
        { id: 'b2', share_id: 's1', name: null, logo: null, amount: null, frequency: null, first_due: '2026-12-12', wallet_id: null, category_id: null, ended_at: null, created_at: at(2026, 11, 20) },
      ],
    },
  });
  test('a file with only bills is not empty; an older version would call it newer', () => {
    assert.equal(validateBackup(v7()).tables.Bills?.length, 2);
    throwsCode(() => validateBackup(v7(), 6), 'backup.newer');
  });
  test('an amount that is not a whole number above zero, or a first due day that is not a day, makes the file damaged', () => {
    const patches: BackupRow[] = [{ amount: 0 }, { amount: 1.5 }, { amount: null }, { first_due: '2026-12-01T00:00:00Z' }, { first_due: 'soon' }];
    for (const patch of patches) {
      const b = v7();
      b.tables.Bills![0] = { ...b.tables.Bills![0], ...patch };
      throwsCode(() => validateBackup(b), 'backup.damaged');
    }
  });
  test('a payment names the day it pays', () => {
    const tx = {
      id: 't1',
      kind: 'EXPENSE',
      amount: 1_500_000,
      currency: 'IDR',
      category_id: 'c1',
      note: 'Kos',
      occurred_at: at(2026, 12, 2),
      created_at: at(2026, 12, 2),
      updated_at: at(2026, 12, 2),
      bill_id: 'b1',
      bill_due: '2026-12-01',
    };
    const b = v7();
    b.tables.Transactions = [tx];
    assert.equal(validateBackup(b).tables.Transactions?.length, 1);
    b.tables.Transactions = [{ ...tx, bill_due: null }];
    throwsCode(() => validateBackup(b), 'backup.damaged');
  });
});

describe('credit cards (0.15.0, schemaVersion 8)', () => {
  const card = {
    id: 'w2',
    name: 'Kartu kredit',
    is_main: 0,
    icon: 'card',
    tint: 'rose',
    position: 1,
    start_balance: 0,
    balance_since: null,
    archived_at: null,
    created_at: at(2026, 12, 22),
    kind: 'card',
    statement_day: 20,
    due_after_days: 16,
    card_limit: 10_000_000,
    opening_debt: 2_780_406,
  };
  const v8 = (): BackupFile => ({
    app: 'TangTu',
    format: 1,
    schemaVersion: 8,
    exportedAt: at(2026, 12, 22),
    prefs: {},
    tables: {
      Wallets: [card],
      Categories: [{ id: 'c1', name: 'Langganan', template_key: null, kind: 'EXPENSE', icon: 'receipt', tint: 'slate', position: 0, archived_at: null, created_at: at(2026, 12, 1) }],
      Transactions: [
        {
          id: 't1',
          kind: 'EXPENSE',
          amount: 41,
          currency: 'IDR',
          category_id: 'c1',
          wallet_id: 'w2',
          note: '',
          occurred_at: at(2026, 12, 20),
          created_at: at(2026, 12, 20),
          updated_at: at(2026, 12, 20),
          refund: 1,
          old_debt_card_id: null,
        },
      ],
      Bills: [
        {
          id: 'b1',
          share_id: null,
          name: 'HP',
          logo: null,
          amount: 600_000,
          frequency: 'monthly',
          first_due: '2026-06-10',
          wallet_id: 'w2',
          category_id: 'c1',
          ended_at: null,
          created_at: at(2026, 12, 22),
          installment_total: 7_200_000,
          installment_months: 12,
          recorded_through: '2026-12-21',
        },
      ],
      CardStatements: [{ wallet_id: 'w2', closes: '2026-11-20', printed: 2_780_406, created_at: at(2026, 12, 22) }],
    },
  });
  test('a file with cards reads; 0.14.x would call it newer', () => {
    const b = validateBackup(v8());
    assert.equal(b.tables.CardStatements?.length, 1);
    throwsCode(() => validateBackup(v8(), 7), 'backup.newer');
  });
  test("a card's terms, limit, old debt, a statement and a bill's recorded-through day must be sound", () => {
    const walletPatches: BackupRow[] = [{ opening_debt: -1 }, { opening_debt: 1.5 }, { card_limit: 0 }, { statement_day: null }, { due_after_days: null }];
    for (const patch of walletPatches) {
      const b = v8();
      b.tables.Wallets = [{ ...card, ...patch }];
      throwsCode(() => validateBackup(b), 'backup.damaged');
    }
    for (const patch of [{ printed: 1.5 }, { closes: 'soon' }, { closes: null }] as BackupRow[]) {
      const b = v8();
      b.tables.CardStatements = [{ ...b.tables.CardStatements![0], ...patch }];
      throwsCode(() => validateBackup(b), 'backup.damaged');
    }
    const b = v8();
    b.tables.Bills = [{ ...b.tables.Bills![0], recorded_through: '2026-12-21T00:00:00Z' }];
    throwsCode(() => validateBackup(b), 'backup.damaged');
  });
  test('the old debt counts in the exact-total guard', () => {
    const b = v8();
    b.tables.Wallets = [{ ...card, opening_debt: 999_999_999_999_999 }, { ...card, id: 'w3', opening_debt: 999_999_999_999_999 }];
    for (let i = 0; i < 9; i++) b.tables.Wallets.push({ ...card, id: `w${i + 4}`, opening_debt: 999_999_999_999_999 });
    throwsCode(() => validateBackup(b), 'backup.tooLarge');
  });
});

test('a backup that adds up past what the app counts exactly is refused (0.8.0)', () => {
  const at = '2026-11-20T03:00:00.000Z';
  const category = {
    id: 1,
    name: 'Rumah',
    template_key: null,
    kind: 'EXPENSE',
    icon: 'home',
    tint: 'sky',
    position: 0,
    archived_at: null,
    created_at: at,
  };
  const tx = (id: number, amount: number) => ({
    id,
    kind: 'EXPENSE',
    amount,
    currency: 'IDR',
    category_id: 1,
    note: '',
    occurred_at: at,
    created_at: at,
    updated_at: at,
  });
  const big = 999_999_999_999_999;
  // 9 × 999 trillion is under 2^53; a tenth passes it.
  const nine = makeBackup({ Categories: [category], Transactions: Array.from({ length: 9 }, (_, i) => tx(i + 1, big)) }, {});
  assert.equal(validateBackup(nine).tables.Transactions?.length, 9);
  const ten = makeBackup({ Categories: [category], Transactions: Array.from({ length: 10 }, (_, i) => tx(i + 1, big)) }, {});
  throwsCode(() => validateBackup(ten), 'backup.tooLarge');
  // An amount JSON can't hold exactly is damaged, not rounded.
  const inexact = makeBackup({ Categories: [category], Transactions: [tx(1, 2 ** 53 + 2)] }, {});
  throwsCode(() => validateBackup(inexact), 'backup.damaged');
});
