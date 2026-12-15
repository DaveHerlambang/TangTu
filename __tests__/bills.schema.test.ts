// Bills, the "Tagihan" calendar (0.14.0, docs/SPEC.md §3, §4, §11): the migrations run for real on PGlite, as
// shares.schema.test.ts does — the table's rules, row level security between two accounts, a payment linked to its
// bill and due day, a shared subscription shown as a bill (`put_share` with four arguments), and the restore.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite, type Transaction } from '@electric-sql/pglite';

const MIGRATIONS = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));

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

let made = 0;
async function category(uid: string, kind: 'EXPENSE' | 'INCOME' = 'EXPENSE'): Promise<string> {
  return as(uid, async (tx) => {
    const r = await one<{ id: string }>(tx, `insert into public.categories (name, kind, icon, tint) values ($1, $2, 'receipt', 'slate') returning id`, [
      `Tagihan ${++made}`,
      kind,
    ]);
    return r.id;
  });
}

const addBill = (uid: string, bill: Record<string, unknown>) =>
  as(uid, (tx) =>
    one<{ id: string }>(
      tx,
      `insert into public.bills (name, logo, amount, frequency, first_due, wallet_id, category_id)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [bill.name, bill.logo ?? null, bill.amount, bill.frequency, bill.first_due, bill.wallet_id ?? null, bill.category_id ?? null],
    ),
  ).then((r) => r.id);

const SHARE = { name: 'Spotify Family', logo: 'spotify', billing_day: 12, price: 87000, slots: 5, wallet_id: null, category_id: null, ended_at: null };
const MEMBERS = [{ key: 'k1', name: 'Budi', start_month: '2026-12', end_month: null, position: 0 }];
const AMOUNTS = [{ member: 'k1', from_month: '2026-12', amount: 17400 }];
const putShare = (uid: string, share: object, bill: object | null) =>
  as(uid, (tx) =>
    one<{ id: string }>(tx, 'select public.put_share($1, $2, $3, $4) as id', [
      JSON.stringify(share),
      JSON.stringify(MEMBERS),
      JSON.stringify(AMOUNTS),
      bill === null ? null : JSON.stringify(bill),
    ]),
  ).then((r) => r.id);

before(async () => {
  pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  await pg.query('insert into auth.users (id) values ($1), ($2)', [A, B]);
});

after(async () => {
  await pg.close();
});

test('a bill: a name, an amount above zero, a known frequency and a first due day; only an expense category', async () => {
  const cat = await category(A);
  const id = await addBill(A, { name: 'Netflix Premium', logo: 'netflix', amount: 186000, frequency: 'monthly', first_due: '2026-12-07', category_id: cat });
  const bill = await as(A, (tx) => one<{ user_id: string; first_due: unknown }>(tx, 'select user_id, first_due::text as first_due from public.bills where id = $1', [id]));
  assert.equal(bill.user_id, A);
  assert.equal(bill.first_due, '2026-12-07');
  const ok = { name: 'Laundry', amount: 60000, frequency: 'weekly', first_due: '2026-12-05' };
  await fails(addBill(A, { ...ok, name: '  ' }), /check/);
  await fails(addBill(A, { ...ok, amount: 0 }), /check/);
  await fails(addBill(A, { ...ok, frequency: 'daily' }), /check/);
  await fails(addBill(A, { ...ok, name: null }), /bills_own_or_share/);
  await fails(addBill(A, { ...ok, first_due: null }), /null/);
  await fails(addBill(A, { ...ok, category_id: await category(A, 'INCOME') }), /bills_category_fkey/);
  for (const frequency of ['weekly', 'biweekly', 'monthly', 'yearly']) await addBill(A, { ...ok, frequency });
});

test('row level security: another account never sees, changes, deletes or pays these bills', async () => {
  const id = await addBill(A, { name: 'Listrik PLN', amount: 450000, frequency: 'monthly', first_due: '2026-12-20' });
  assert.equal((await as(B, (tx) => rows(tx, 'select id from public.bills where id = $1', [id]))).length, 0);
  await as(B, (tx) => tx.query(`update public.bills set name = 'x' where id = $1`, [id]));
  await as(B, (tx) => tx.query('delete from public.bills where id = $1', [id]));
  const still = await as(A, (tx) => one<{ name: string }>(tx, 'select name from public.bills where id = $1', [id]));
  assert.equal(still.name, 'Listrik PLN');
  await fails(
    as(B, (tx) => tx.query(`insert into public.bills (user_id, name, amount, frequency, first_due) values ($1, 'x', 1, 'monthly', '2026-12-01')`, [A])),
    /row-level security/,
  );
  const bCat = await category(B);
  await fails(
    as(B, (tx) =>
      tx.query(
        `insert into public.transactions (kind, amount, category_id, occurred_at, bill_id, bill_due) values ('EXPENSE', 1, $1, now(), $2, '2026-12-20')`,
        [bCat, id],
      ),
    ),
    /transactions_bill_fkey/,
  );
  await fails(as(null, (tx) => tx.query('select id from public.bills')), /permission denied/);
});

test('a payment is an expense linked to its bill and due day; deleting the bill leaves the expense', async () => {
  const cat = await category(A);
  const id = await addBill(A, { name: 'Paket XL', amount: 100000, frequency: 'monthly', first_due: '2026-12-14', category_id: cat });
  const pay = (kind: string, due: string | null) =>
    as(A, (tx) =>
      one<{ id: string }>(
        tx,
        `insert into public.transactions (kind, amount, category_id, occurred_at, bill_id, bill_due) values ($1, 100000, $2, now(), $3, $4) returning id`,
        [kind, cat, id, due],
      ),
    );
  const tx1 = await pay('EXPENSE', '2026-12-14');
  await fails(pay('EXPENSE', null), /transactions_bill_check/);
  const income = await category(A, 'INCOME');
  await fails(
    as(A, (tx) =>
      tx.query(`insert into public.transactions (kind, amount, category_id, occurred_at, bill_id, bill_due) values ('INCOME', 1, $1, now(), $2, '2026-12-14')`, [
        income,
        id,
      ]),
    ),
    /transactions_bill_check/,
  );
  const linked = await as(A, (tx) => one<{ bill_id: string; bill_due: string }>(tx, 'select bill_id, bill_due::text as bill_due from public.transactions where id = $1', [tx1.id]));
  assert.deepEqual(linked, { bill_id: id, bill_due: '2026-12-14' });
  await as(A, (tx) => tx.query('delete from public.bills where id = $1', [id]));
  const left = await as(A, (tx) => one<{ bill_id: string | null; amount: string }>(tx, 'select bill_id, amount::text as amount from public.transactions where id = $1', [tx1.id]));
  assert.deepEqual(left, { bill_id: null, amount: '100000' });
});

test('a shared subscription shown as a bill: put_share with a bill makes, changes and removes it in one go', async () => {
  const cat = await category(A);
  const sid = await putShare(A, SHARE, { first_due: '2026-12-12', wallet_id: null, category_id: null });
  const made1 = await as(A, (tx) =>
    one<{ id: string; name: string | null; amount: string | null; first_due: string; category_id: string | null }>(
      tx,
      'select id, name, amount::text as amount, first_due::text as first_due, category_id from public.bills where share_id = $1',
      [sid],
    ),
  );
  assert.deepEqual({ ...made1, id: undefined }, { id: undefined, name: null, amount: null, first_due: '2026-12-12', category_id: null });
  // Saving again keeps the bill (same id) and its first due day unless one is given; the category changes.
  await putShare(A, { ...SHARE, id: sid }, { category_id: cat });
  const again = await as(A, (tx) => one<{ id: string; first_due: string; category_id: string }>(tx, 'select id, first_due::text as first_due, category_id from public.bills where share_id = $1', [sid]));
  assert.deepEqual(again, { id: made1.id, first_due: '2026-12-12', category_id: cat });
  // A share's bill has no name, amount or frequency of its own.
  await fails(as(A, (tx) => tx.query(`update public.bills set name = 'x' where share_id = $1`, [sid])), /bills_own_or_share/);
  // A payment, then turning it off: the bill goes, the expense stays.
  await as(A, (tx) =>
    tx.query(`insert into public.transactions (kind, amount, category_id, occurred_at, bill_id, bill_due) values ('EXPENSE', 87000, $1, now(), $2, '2026-12-12')`, [
      cat,
      made1.id,
    ]),
  );
  await putShare(A, { ...SHARE, id: sid }, null);
  assert.equal((await as(A, (tx) => rows(tx, 'select id from public.bills where share_id = $1', [sid]))).length, 0);
  const paid = await as(A, (tx) => one<{ n: number }>(tx, `select count(*)::int as n from public.transactions where amount = 87000 and bill_id is null and bill_due = '2026-12-12'`));
  assert.equal(paid.n, 1);
  // Undo of turning it off: the same id and date come back.
  await putShare(A, { ...SHARE, id: sid }, { id: made1.id, first_due: '2026-12-12', wallet_id: null, category_id: cat, created_at: '2026-12-15T01:00:00Z' });
  const back = await as(A, (tx) => one<{ id: string; created_at: string }>(tx, `select id, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') as created_at from public.bills where share_id = $1`, [sid]));
  assert.deepEqual(back, { id: made1.id, created_at: '2026-12-15T01:00' });
  // The three-argument put_share (0.11.0–0.13.x apps) leaves the bill alone.
  await as(A, (tx) => tx.query('select public.put_share($1, $2, $3)', [JSON.stringify({ ...SHARE, id: sid, price: 90000 }), JSON.stringify(MEMBERS), JSON.stringify(AMOUNTS)]));
  assert.equal((await as(A, (tx) => rows(tx, 'select id from public.bills where share_id = $1', [sid]))).length, 1);
  // Deleting the share takes its bill with it.
  await as(A, (tx) => tx.query('delete from public.transactions where bill_due = $1', ['2026-12-12']));
  await as(A, (tx) => tx.query('delete from public.shares where id = $1', [sid]));
  assert.equal((await as(A, (tx) => rows(tx, 'select id from public.bills where id = $1', [made1.id]))).length, 0);
});

test('restore carries bills (own and a share\'s) and the payment links, with new ids; older restores clear bills', async () => {
  const file = {
    wallets: [{ id: 'w1', name: null, is_main: 1, start_balance: 0 }],
    categories: [
      { id: 'c1', name: 'Langganan', kind: 'EXPENSE', icon: 'tv', tint: 'red' },
      { id: 'c2', name: 'Patungan', kind: 'INCOME', icon: 'people', tint: 'mint' },
    ],
    shares: [{ id: 's1', name: 'YouTube Premium Family', logo: 'youtube', billing_day: 3, price: 87500, slots: 5, wallet_id: 'w1', category_id: 'c2' }],
    members: [{ id: 'm1', share_id: 's1', name: 'Rina', start_month: '2026-11', position: 0 }],
    amounts: [{ member_id: 'm1', from_month: '2026-11', amount: 17500 }],
    bills: [
      { id: 'b1', name: 'Netflix Premium', logo: 'netflix', amount: 186000, frequency: 'monthly', first_due: '2026-11-07', wallet_id: 'w1', category_id: 'c1' },
      { id: 'b2', share_id: 's1', first_due: '2026-12-03', category_id: 'c1' },
    ],
    transactions: [
      { kind: 'EXPENSE', amount: 186000, category_id: 'c1', wallet_id: 'w1', occurred_at: '2026-12-07T03:00:00Z', bill_id: 'b1', bill_due: '2026-12-07' },
      { kind: 'EXPENSE', amount: 87500, category_id: 'c1', occurred_at: '2026-12-03T03:00:00Z', bill_id: 'b2', bill_due: '2026-12-03' },
      { kind: 'EXPENSE', amount: 5000, category_id: 'c1', occurred_at: '2026-12-06T03:00:00Z', bill_id: 'gone', bill_due: '2026-12-06' },
    ],
  };
  await as(B, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7, $8)', [
      JSON.stringify(file.categories),
      JSON.stringify(file.transactions),
      JSON.stringify(file.wallets),
      JSON.stringify([]),
      JSON.stringify(file.shares),
      JSON.stringify(file.members),
      JSON.stringify(file.amounts),
      JSON.stringify(file.bills),
    ]),
  );
  const bills = await as(B, (tx) =>
    rows<{ id: string; name: string | null; share_id: string | null; first_due: string }>(tx, 'select id, name, share_id, first_due::text as first_due from public.bills order by first_due'),
  );
  assert.equal(bills.length, 2);
  const share = await as(B, (tx) => one<{ id: string }>(tx, 'select id from public.shares'));
  assert.deepEqual(
    bills.map((b) => [b.name, b.share_id, b.first_due]),
    [
      ['Netflix Premium', null, '2026-11-07'],
      [null, share.id, '2026-12-03'],
    ],
  );
  assert.ok(!bills.some((b) => b.id === 'b1'));
  const paid = await as(B, (tx) =>
    rows<{ bill_id: string | null; bill_due: string | null }>(tx, 'select bill_id, bill_due::text as bill_due from public.transactions order by occurred_at'),
  );
  assert.deepEqual(paid, [
    { bill_id: bills[1].id, bill_due: '2026-12-03' },
    { bill_id: null, bill_due: null },
    { bill_id: bills[0].id, bill_due: '2026-12-07' },
  ]);

  // An app from before 0.14.0 restoring its own (older) backup: bills go too, so it stays "replace everything".
  await as(B, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7)', [JSON.stringify(file.categories), JSON.stringify([]), null, null, null, null, null]),
  );
  assert.equal((await as(B, (tx) => one<{ n: number }>(tx, 'select count(*)::int as n from public.bills'))).n, 0);
  await as(B, (tx) => tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7, $8)', [JSON.stringify(file.categories), '[]', null, null, null, null, null, JSON.stringify([file.bills[0]])]));
  await as(B, (tx) => tx.query('select public.replace_all_data($1, $2, $3, $4)', [JSON.stringify(file.categories), JSON.stringify([]), null, null]));
  assert.equal((await as(B, (tx) => one<{ n: number }>(tx, 'select count(*)::int as n from public.bills'))).n, 0);
});
