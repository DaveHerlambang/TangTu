// Wallets and moves (0.7.0, docs/SPEC.md §3, §11): the migration run for real on PGlite, as schema.test.ts does,
// plus the step only this file can test — applying it over an account that already has data.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite, type Transaction } from '@electric-sql/pglite';

const MIGRATIONS = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
const FILES = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const WALLETS = '20261129000000_wallets.sql';

const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create role anon nologin;
  create role authenticated nologin;
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`;

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';
let pg: PGlite;

async function as<T>(uid: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.query(uid ? 'set local role authenticated' : 'set local role anon');
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    return fn(tx);
  });
}
const rows = async <T>(tx: Transaction, sql: string, params: unknown[] = []) => (await tx.query<T>(sql, params)).rows;
const one = async <T>(tx: Transaction, sql: string, params: unknown[] = []) => (await rows<T>(tx, sql, params))[0];
const fails = async (p: Promise<unknown>, pattern: RegExp) => assert.rejects(p, (e: Error) => pattern.test(e.message));

const category = (uid: string, kind = 'EXPENSE', name = 'Kopi') =>
  as(
    uid,
    async (tx) =>
      (
        await one<{ id: string }>(tx, `insert into public.categories (name, kind, icon, tint) values ($1, $2, 'cafe', 'peach') returning id`, [
          name,
          kind,
        ])
      ).id,
  );

/** As an app from before 0.7.0 writes it: no wallet. */
const oldTransaction = (uid: string, categoryId: string, amount: number, kind = 'EXPENSE', at = '2026-11-20T03:00:00Z') =>
  as(
    uid,
    async (tx) =>
      await one<{ id: string; wallet_id: string }>(
        tx,
        `insert into public.transactions (kind, amount, category_id, occurred_at) values ($1, $2, $3, $4) returning id, wallet_id`,
        [kind, amount, categoryId, at],
      ),
  );

const wallet = (uid: string, name: string, start = 0, since: string | null = null) =>
  as(
    uid,
    async (tx) =>
      (
        await one<{ id: string }>(tx, `insert into public.wallets (name, start_balance, balance_since) values ($1, $2, $3) returning id`, [
          name,
          start,
          since,
        ])
      ).id,
  );

const mainOf = (uid: string) => as(uid, async (tx) => (await one<{ id: string }>(tx, `select id from public.wallets where is_main`))?.id);

before(async () => {
  pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  await pg.query('insert into auth.users (id) values ($1), ($2), ($3)', [A, B, C]);
  // Everything before the wallets, then data as 0.6.x wrote it, then the wallets migration over it.
  for (const file of FILES.filter((f) => f < WALLETS)) await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  const kopi = await category(A);
  await as(A, (tx) =>
    tx.query(
      `insert into public.transactions (kind, amount, category_id, occurred_at) values ('EXPENSE', 25000, $1, '2026-11-20T03:00:00Z'), ('EXPENSE', 5000, $1, '2026-11-21T03:00:00Z')`,
      [kopi],
    ),
  );
  for (const file of FILES.filter((f) => f >= WALLETS)) await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
});

after(async () => {
  await pg.close();
});

test('the migration gives an account with data one main wallet, holding every transaction', async () => {
  const wallets = await as(A, (tx) =>
    rows<{ id: string; is_main: boolean; name: string | null; start_balance: number; balance_since: string | null }>(
      tx,
      'select id, is_main, name, start_balance, balance_since from public.wallets',
    ),
  );
  assert.equal(wallets.length, 1);
  assert.equal(wallets[0].is_main, true);
  assert.equal(wallets[0].name, null, 'named by the app, in the user language');
  assert.equal(Number(wallets[0].start_balance), 0);
  assert.equal(wallets[0].balance_since, null, 'the starting balance is not set yet');
  const tx = await as(A, (t) => rows<{ wallet_id: string }>(t, 'select wallet_id from public.transactions'));
  assert.equal(tx.length, 2);
  assert.ok(tx.every((r) => r.wallet_id === wallets[0].id));
  // An account without data gets none until it is used.
  assert.equal(await as(B, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.wallets')).then((r) => r.n), 0);
});

test('an app from before 0.7.0 still writes transactions: they go to the main wallet, made if missing', async () => {
  const kopi = await category(B);
  const row = await oldTransaction(B, kopi, 12000);
  const main = await mainOf(B);
  assert.ok(main);
  assert.equal(row.wallet_id, main);
  // A second one finds the same main wallet; ensure_main_wallet() agrees and makes no second one.
  assert.equal((await oldTransaction(B, kopi, 3000)).wallet_id, main);
  assert.equal(await as(B, (tx) => one<{ id: string }>(tx, 'select public.ensure_main_wallet() as id')).then((r) => r.id), main);
  assert.equal(await as(B, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.wallets where is_main')).then((r) => r.n), 1);
});

test('row level security: another account never sees or uses these wallets and moves', async () => {
  const savings = await wallet(A, 'Tabungan');
  const main = await mainOf(A);
  await as(A, (tx) =>
    tx.query(`insert into public.moves (from_wallet_id, to_wallet_id, amount, occurred_at) values ($1, $2, 100000, '2026-11-25T03:00:00Z')`, [
      main,
      savings,
    ]),
  );
  assert.equal(
    await as(B, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.wallets where user_id = $1', [A])).then((r) => r.n),
    0,
  );
  assert.equal(await as(B, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.moves')).then((r) => r.n), 0);
  const kopiB = await as(B, (tx) => one<{ id: string }>(tx, 'select id from public.categories limit 1')).then((r) => r.id);
  // B can't put a transaction or a move into A's wallet (the composite foreign key: same account only).
  await fails(
    as(B, (tx) =>
      tx.query(`insert into public.transactions (kind, amount, category_id, wallet_id, occurred_at) values ('EXPENSE', 1, $1, $2, now())`, [
        kopiB,
        savings,
      ]),
    ),
    /foreign key|violates/,
  );
  const mainB = await mainOf(B);
  await fails(
    as(B, (tx) =>
      tx.query(`insert into public.moves (from_wallet_id, to_wallet_id, amount, occurred_at) values ($1, $2, 1, now())`, [mainB, savings]),
    ),
    /foreign key|violates/,
  );
  // A guest gets nothing at all.
  await fails(
    as(null, (tx) => tx.query('select * from public.wallets')),
    /permission denied/,
  );
  await fails(
    as(null, (tx) => tx.query('select * from public.moves')),
    /permission denied/,
  );
});

test('the rules: one main wallet, never archived; names; no move to the same wallet; no negative start', async () => {
  const main = await mainOf(A);
  await fails(
    as(A, (tx) => tx.query('insert into public.wallets (name, is_main) values ($1, true)', ['Kedua'])),
    /duplicate key|wallets_one_main/,
  );
  await fails(
    as(A, (tx) => tx.query('update public.wallets set archived_at = now() where id = $1', [main])),
    /check constraint/,
  );
  await fails(
    as(A, (tx) => tx.query('insert into public.wallets (name) values (null)')),
    /check constraint/,
  );
  await fails(
    as(A, (tx) => tx.query(`insert into public.wallets (name) values ('tabungan ')`)),
    /duplicate key|wallets_active_name/,
  );
  await fails(
    as(A, (tx) => tx.query(`insert into public.wallets (name, start_balance) values ('Minus', -1)`)),
    /check constraint/,
  );
  await fails(
    as(A, (tx) => tx.query(`insert into public.moves (from_wallet_id, to_wallet_id, amount, occurred_at) values ($1, $1, 5, now())`, [main])),
    /check constraint/,
  );
  // A used wallet can't be deleted (restrict): it is archived instead.
  await fails(
    as(A, (tx) => tx.query('delete from public.wallets where id = $1', [main])),
    /foreign key|violates|check constraint/,
  );
});

test('wallet_balances: start + income − spending − moves out + moves in, from balance_since on, rupiah only', async () => {
  const salary = await category(C, 'INCOME', 'Gaji');
  const food = await category(C, 'EXPENSE', 'Makan');
  const main = (await oldTransaction(C, salary, 8_500_000, 'INCOME', '2026-11-25T03:00:00Z')).wallet_id;
  await oldTransaction(C, food, 35_500, 'EXPENSE', '2026-11-26T03:00:00Z');
  await oldTransaction(C, food, 999_999, 'EXPENSE', '2026-10-01T03:00:00Z'); // before the main wallet's start (set below)
  await as(C, (tx) =>
    tx.query(
      `insert into public.transactions (kind, amount, currency, category_id, occurred_at) values ('EXPENSE', 700, 'USD', $1, '2026-11-26T04:00:00Z')`,
      [food],
    ),
  );
  await as(C, (tx) => tx.query(`update public.wallets set start_balance = 1200000, balance_since = '2026-11-01T00:00:00Z' where id = $1`, [main]));
  const savings = await wallet(C, 'Tabungan', 8_000_000, '2026-11-01T00:00:00Z');
  await as(C, (tx) =>
    tx.query(`insert into public.moves (from_wallet_id, to_wallet_id, amount, occurred_at) values ($1, $2, 3000000, '2026-11-25T04:00:00Z')`, [
      main,
      savings,
    ]),
  );
  const bal = await as(C, (tx) => rows<{ wallet_id: string; balance: number }>(tx, 'select wallet_id, balance from public.wallet_balances()'));
  const of = (id: string) => Number(bal.find((b) => b.wallet_id === id)!.balance);
  assert.equal(of(main), 1_200_000 + 8_500_000 - 35_500 - 3_000_000);
  assert.equal(of(savings), 8_000_000 + 3_000_000);
  // Without a start date everything counts.
  await as(C, (tx) => tx.query('update public.wallets set balance_since = null where id = $1', [main]));
  const again = await as(C, (tx) => one<{ balance: number }>(tx, 'select balance from public.wallet_balances() where wallet_id = $1', [main]));
  assert.equal(Number(again.balance), 1_200_000 + 8_500_000 - 35_500 - 999_999 - 3_000_000);
});

test('search within one wallet', async () => {
  const food = await as(C, (tx) => one<{ id: string }>(tx, `select id from public.categories where name = 'Makan'`)).then((r) => r.id);
  const savings = await as(C, (tx) => one<{ id: string }>(tx, `select id from public.wallets where name = 'Tabungan'`)).then((r) => r.id);
  await as(C, (tx) =>
    tx.query(
      `insert into public.transactions (kind, amount, category_id, wallet_id, note, occurred_at) values ('EXPENSE', 450000, $1, $2, 'Dokter gigi', '2026-11-27T03:00:00Z')`,
      [food, savings],
    ),
  );
  const all = await as(C, (tx) => rows(tx, `select * from public.search_wallet_transactions('', null, null, null, null, 200, null)`));
  const inSavings = await as(C, (tx) =>
    rows<{ note: string }>(tx, `select note from public.search_wallet_transactions('', null, null, null, null, 200, $1)`, [savings]),
  );
  assert.ok(all.length > inSavings.length);
  assert.deepEqual(
    inSavings.map((r) => r.note),
    ['Dokter gigi'],
  );
});

test('restore with wallets and moves: new ids, references kept, one main wallet; another account untouched', async () => {
  const before = await as(A, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.transactions')).then((r) => r.n);
  const backup = {
    wallets: [
      { id: 'w1', name: null, is_main: true, icon: 'wallet', tint: 'sky', position: 0, start_balance: 1000, balance_since: '2026-11-01T00:00:00Z' },
      {
        id: 'w2',
        name: 'Tabungan',
        is_main: false,
        icon: 'lock-closed',
        tint: 'mint',
        position: 1,
        start_balance: 5000,
        balance_since: '2026-11-01T00:00:00Z',
      },
      // A second "main" in a hand-edited file is just another wallet.
      { id: 'w3', name: 'Lain', is_main: true, position: 2 },
    ],
    categories: [{ id: 'c1', name: 'Makan', kind: 'EXPENSE', icon: 'fast-food', tint: 'peach' }],
    transactions: [
      { kind: 'EXPENSE', amount: 300, category_id: 'c1', wallet_id: 'w2', occurred_at: '2026-11-10T03:00:00Z' },
      { kind: 'EXPENSE', amount: 200, category_id: 'c1', occurred_at: '2026-11-11T03:00:00Z' },
    ],
    moves: [{ from_wallet_id: 'w1', to_wallet_id: 'w2', amount: 400, occurred_at: '2026-11-12T03:00:00Z' }],
  };
  await as(C, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4)', [
      JSON.stringify(backup.categories),
      JSON.stringify(backup.transactions),
      JSON.stringify(backup.wallets),
      JSON.stringify(backup.moves),
    ]),
  );
  const wallets = await as(C, (tx) =>
    rows<{ id: string; name: string | null; is_main: boolean }>(tx, 'select id, name, is_main from public.wallets order by position'),
  );
  assert.deepEqual(
    wallets.map((w) => [w.name, w.is_main]),
    [
      [null, true],
      ['Tabungan', false],
      ['Lain', false],
    ],
  );
  const tx = await as(C, (t) =>
    rows<{ amount: number; wallet_id: string }>(t, 'select amount, wallet_id from public.transactions order by occurred_at'),
  );
  assert.equal(tx[0].wallet_id, wallets[1].id, 'kept its wallet');
  assert.equal(tx[1].wallet_id, wallets[0].id, 'no wallet in the file: the main one');
  const bal = await as(C, (t) => rows<{ wallet_id: string; balance: number }>(t, 'select * from public.wallet_balances()'));
  assert.equal(Number(bal.find((b) => b.wallet_id === wallets[0].id)!.balance), 1000 - 200 - 400);
  assert.equal(Number(bal.find((b) => b.wallet_id === wallets[1].id)!.balance), 5000 - 300 + 400);
  assert.equal(await as(A, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.transactions')).then((r) => r.n), before);
});

test('an older backup (no wallets) through either restore lands in one fresh main wallet', async () => {
  const cats = JSON.stringify([{ id: 1, name: 'Makan', kind: 'EXPENSE', icon: 'fast-food', tint: 'peach' }]);
  const txs = JSON.stringify([{ kind: 'EXPENSE', amount: 100, category_id: 1, occurred_at: '2026-11-10T03:00:00Z' }]);
  for (const call of ['select public.replace_all_data($1, $2)', 'select public.replace_all_data($1, $2, null, null)']) {
    await as(C, (tx) => tx.query(call, [cats, txs]));
    const wallets = await as(C, (tx) => rows<{ is_main: boolean }>(tx, 'select is_main from public.wallets'));
    assert.deepEqual(
      wallets.map((w) => w.is_main),
      [true],
    );
    assert.equal(await as(C, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.moves')).then((r) => r.n), 0);
    assert.equal(
      await as(C, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.transactions where wallet_id is not null')).then((r) => r.n),
      1,
    );
  }
});

test('a move pointing at a wallet the file does not have refuses the whole restore', async () => {
  const before = await as(C, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.transactions')).then((r) => r.n);
  await fails(
    as(C, (tx) =>
      tx.query('select public.replace_all_data($1, $2, $3, $4)', [
        '[]',
        '[]',
        JSON.stringify([{ id: 'w1', is_main: true }]),
        JSON.stringify([{ from_wallet_id: 'w1', to_wallet_id: 'nope', amount: 5, occurred_at: '2026-11-12T03:00:00Z' }]),
      ]),
    ),
    /null value|violates/,
  );
  assert.equal(await as(C, (t) => one<{ n: number }>(t, 'select count(*)::int as n from public.transactions')).then((r) => r.n), before);
});

test('a backup file keeps the main flag as 1/0 (every cell is a string, a number or null): restore reads it', async () => {
  const wallets = JSON.stringify([
    { id: 'a', name: null, is_main: 1, start_balance: 0 },
    { id: 'b', name: 'Tunai', is_main: 0, start_balance: 50000 },
  ]);
  await as(C, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4)', [
      '[{"id":"c","name":"X","kind":"EXPENSE","icon":"cafe","tint":"peach"}]',
      '[]',
      wallets,
      '[]',
    ]),
  );
  const got = await as(C, (tx) =>
    rows<{ name: string | null; is_main: boolean }>(tx, 'select name, is_main from public.wallets order by is_main desc, name'),
  );
  assert.deepEqual(
    got.map((w) => [w.name, w.is_main]),
    [
      [null, true],
      ['Tunai', false],
    ],
  );
});

test('account_money_total (0.8.0): every amount, move and starting balance of this account only, exact past 2^53, as text', async () => {
  const D = '00000000-0000-4000-8000-00000000000d';
  await pg.query('insert into auth.users (id) values ($1)', [D]);
  assert.equal((await as(D, (tx) => one<{ total: string }>(tx, 'select public.account_money_total() as total'))).total, '0');
  const big = 999_999_999_999_999;
  const cat = await category(D, 'EXPENSE', 'Rumah');
  const saving = await wallet(D, 'Tabungan', 1_000_000);
  await as(D, (tx) =>
    tx.query(`insert into public.transactions (kind, amount, category_id, occurred_at) select 'EXPENSE', $1, $2, now() from generate_series(1, 10)`, [
      big,
      cat,
    ]),
  );
  const main = await mainOf(D);
  await as(D, (tx) =>
    tx.query(`insert into public.moves (from_wallet_id, to_wallet_id, amount, occurred_at) values ($1, $2, 500, now())`, [main, saving]),
  );
  const expected = (10n * BigInt(big) + 1_000_000n + 500n).toString();
  const got = (await as(D, (tx) => one<{ total: string }>(tx, 'select public.account_money_total() as total'))).total;
  assert.equal(got, expected, 'exact: 10 × 999 trillion is past 2^53, and not rounded');
  assert.ok(BigInt(got) > BigInt(Number.MAX_SAFE_INTEGER));
  // Another account's total doesn't include it; anon can't call it.
  const other = (await as(B, (tx) => one<{ total: string }>(tx, 'select public.account_money_total() as total'))).total;
  assert.ok(BigInt(other) < BigInt(big));
  await fails(
    as(null, (tx) => tx.query('select public.account_money_total()')),
    /permission denied/,
  );
});
