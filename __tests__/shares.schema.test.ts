// Shared subscriptions, "Patungan" (0.11.0, docs/SPEC.md §3, §4, §11): the migrations run for real on PGlite, as
// schema.test.ts does — the tables' rules, row level security between two accounts, `put_share` (save and Undo), a
// payment linked to its member, and the restore that carries all of it.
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

const SHARE = { name: 'Spotify Premium Family', logo: 'spotify', billing_day: 12, price: 105000, slots: 6, wallet_id: null, category_id: null, ended_at: null };
const MEMBERS = [
  { key: 'k1', name: 'Budi', start_month: '2026-10', end_month: null, position: 0 },
  { key: 'k2', name: 'Dina', start_month: '2026-10', end_month: null, position: 1 },
];
const AMOUNTS = [
  { member: 'k1', from_month: '2026-10', amount: 17500 },
  { member: 'k2', from_month: '2026-10', amount: 35000 },
];

const putShare = (uid: string, share: object, members: object[], amounts: object[]) =>
  as(uid, (tx) =>
    one<{ id: string }>(tx, 'select public.put_share($1, $2, $3) as id', [JSON.stringify(share), JSON.stringify(members), JSON.stringify(amounts)]),
  ).then((r) => r.id);

let made = 0;
async function incomeCategory(uid: string): Promise<string> {
  return as(uid, async (tx) => {
    const r = await one<{ id: string }>(tx, `insert into public.categories (name, kind, icon, tint) values ($1, 'INCOME', 'people', 'mint') returning id`, [
      `Patungan ${++made}`,
    ]);
    return r.id;
  });
}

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

test('put_share saves a share, its members and their amounts in one go; saving again replaces them exactly', async () => {
  const id = await putShare(A, SHARE, MEMBERS, AMOUNTS);
  const members = await as(A, (tx) =>
    rows<{ id: string; name: string; start_month: string }>(tx, 'select id, name, start_month from public.share_members where share_id = $1 order by position', [id]),
  );
  assert.deepEqual(
    members.map((m) => m.name),
    ['Budi', 'Dina'],
  );
  const amounts = await as(A, (tx) =>
    rows<{ member_id: string; amount: number }>(tx, 'select member_id, amount from public.share_amounts order by amount'),
  );
  assert.deepEqual(
    amounts.map((a) => [a.member_id, Number(a.amount)]),
    [
      [members[0].id, 17500],
      [members[1].id, 35000],
    ],
  );

  // Edit: Budi pays more from January, Dina leaves after December, Sari joins.
  await putShare(
    A,
    { ...SHARE, id, price: 110000 },
    [
      { key: members[0].id, id: members[0].id, name: 'Budi', start_month: '2026-10', end_month: null, position: 0 },
      { key: members[1].id, id: members[1].id, name: 'Dina', start_month: '2026-10', end_month: '2026-12', position: 1 },
      { key: 'new0', name: 'Sari', start_month: '2026-12', end_month: null, position: 2 },
    ],
    [
      { member: members[0].id, from_month: '2026-10', amount: 17500 },
      { member: members[0].id, from_month: '2027-01', amount: 20000 },
      { member: members[1].id, from_month: '2026-10', amount: 35000 },
      { member: 'new0', from_month: '2026-12', amount: 17500 },
    ],
  );
  const after = await as(A, (tx) =>
    rows<{ name: string; end_month: string | null; n: number }>(
      tx,
      `select m.name, m.end_month, (select count(*)::int from public.share_amounts a where a.member_id = m.id) as n
         from public.share_members m where m.share_id = $1 order by m.position`,
      [id],
    ),
  );
  assert.deepEqual(after, [
    { name: 'Budi', end_month: null, n: 2 },
    { name: 'Dina', end_month: '2026-12', n: 1 },
    { name: 'Sari', end_month: null, n: 1 },
  ]);
  const price = await as(A, (tx) => one<{ price: number }>(tx, 'select price from public.shares where id = $1', [id]));
  assert.equal(Number(price.price), 110000);

  // Undo of that edit: the earlier state, with the earlier ids, exactly.
  await putShare(
    A,
    { ...SHARE, id },
    MEMBERS.map((m, i) => ({ ...m, key: members[i].id, id: members[i].id })),
    AMOUNTS.map((a, i) => ({ ...a, member: members[i].id })),
  );
  const undone = await as(A, (tx) => rows<{ id: string; end_month: string | null }>(tx, 'select id, end_month from public.share_members where share_id = $1 order by position', [id]));
  assert.deepEqual(
    undone,
    members.map((m) => ({ id: m.id, end_month: null })),
  );
});

test('the rules: a name, a billing day 1-31, a price above zero, months as YYYY-MM, only an income category', async () => {
  await fails(putShare(A, { ...SHARE, name: '  ' }, [], []), /check/);
  await fails(putShare(A, { ...SHARE, billing_day: 32 }, [], []), /check/);
  await fails(putShare(A, { ...SHARE, billing_day: 0 }, [], []), /check/);
  await fails(putShare(A, { ...SHARE, price: 0 }, [], []), /check/);
  await fails(putShare(A, SHARE, [{ key: 'x', name: 'Budi', start_month: '2026-13' }], []), /check/);
  await fails(putShare(A, SHARE, [{ key: 'x', name: 'Budi', start_month: '2026-10', end_month: '2026-09' }], []), /check/);
  await fails(putShare(A, SHARE, [{ key: 'x', name: 'Budi', start_month: '2026-10' }], [{ member: 'x', from_month: '2026-10', amount: 0 }]), /check/);
  const expense = await as(A, (tx) =>
    one<{ id: string }>(tx, `insert into public.categories (name, kind, icon, tint) values ('Langganan', 'EXPENSE', 'cafe', 'peach') returning id`),
  );
  await fails(putShare(A, { ...SHARE, category_id: expense.id }, [], []), /foreign key/);
  // A refused save changes nothing.
  const count = await as(A, (tx) => one<{ n: number }>(tx, `select count(*)::int as n from public.shares where name = '  '`));
  assert.equal(count.n, 0);
});

test('row level security: another account never sees, changes or links to these shares', async () => {
  const id = await putShare(A, SHARE, MEMBERS, AMOUNTS);
  for (const table of ['shares', 'share_members', 'share_amounts']) {
    const seen = await as(B, (tx) => one<{ n: number }>(tx, `select count(*)::int as n from public.${table}`));
    assert.equal(seen.n, 0, `B sees none of A's ${table}`);
    const anon = await as(null, (tx) => tx.query(`select count(*) from public.${table}`)).catch((e: Error) => e);
    assert.ok(anon instanceof Error, `anon can't read ${table}`);
  }
  // B can't overwrite A's share through put_share: the id is taken, so nothing is written.
  await fails(putShare(B, { ...SHARE, id, name: 'Mine' }, [], []), /duplicate key/);
  const name = await as(A, (tx) => one<{ name: string }>(tx, 'select name from public.shares where id = $1', [id]));
  assert.equal(name.name, SHARE.name);
  // …nor pay into A's member.
  const member = await as(A, (tx) => one<{ id: string }>(tx, 'select id from public.share_members where share_id = $1 limit 1', [id]));
  const cat = await incomeCategory(B);
  await fails(
    as(B, (tx) =>
      tx.query(
        `insert into public.transactions (kind, amount, category_id, occurred_at, share_member_id, share_months) values ('INCOME', 17500, $1, now(), $2, 1)`,
        [cat, member.id],
      ),
    ),
    /foreign key/,
  );
});

test('a payment links an income transaction to its member; the member then stays (history holds) until it is deleted', async () => {
  const cat = await incomeCategory(A);
  const id = await putShare(A, { ...SHARE, category_id: cat }, MEMBERS, AMOUNTS);
  const members = await as(A, (tx) => rows<{ id: string }>(tx, 'select id from public.share_members where share_id = $1 order by position', [id]));
  const pay = (months: number | null, kind = 'INCOME') =>
    as(A, (tx) =>
      one<{ id: string }>(
        tx,
        `insert into public.transactions (kind, amount, category_id, occurred_at, share_member_id, share_months) values ($1, 52500, $2, now(), $3, $4) returning id`,
        [kind, cat, members[0].id, months],
      ),
    );
  await fails(pay(null), /transactions_share_check/);
  await fails(pay(0), /check/);
  const t = await pay(3);

  // Removing the member, or the whole share, is refused while a payment names them.
  await fails(putShare(A, { ...SHARE, id, category_id: cat }, [], []), /foreign key/);
  await fails(
    as(A, (tx) => tx.query('delete from public.shares where id = $1', [id])),
    /foreign key/,
  );
  // Turning the payment into an expense needs the link gone (the app clears it).
  await fails(
    as(A, (tx) => tx.query(`update public.transactions set kind = 'EXPENSE' where id = $1`, [t.id])),
    /transactions_share_check|foreign key/,
  );
  // Deleting the transaction reopens the months: nothing else holds them.
  await as(A, (tx) => tx.query('delete from public.transactions where id = $1', [t.id]));
  await as(A, (tx) => tx.query('delete from public.shares where id = $1', [id]));
  const left = await as(A, (tx) => one<{ n: number }>(tx, 'select count(*)::int as n from public.share_members where share_id = $1', [id]));
  assert.equal(left.n, 0, 'members and amounts go with the share');
});

test('deleting the wallet or category a share points at leaves the share, pointing at nothing', async () => {
  const cat = await incomeCategory(A);
  const wallet = await as(A, (tx) => one<{ id: string }>(tx, `insert into public.wallets (name) values ('Tabungan') returning id`));
  const id = await putShare(A, { ...SHARE, wallet_id: wallet.id, category_id: cat }, [], []);
  await as(A, (tx) => tx.query('delete from public.wallets where id = $1', [wallet.id]));
  await as(A, (tx) => tx.query('delete from public.categories where id = $1', [cat]));
  const s = await as(A, (tx) =>
    one<{ wallet_id: string | null; category_id: string | null; category_kind: string }>(
      tx,
      'select wallet_id, category_id, category_kind from public.shares where id = $1',
      [id],
    ),
  );
  assert.deepEqual(s, { wallet_id: null, category_id: null, category_kind: 'INCOME' });
});

test('restore carries shares, members, amounts and the payment links, with new ids; older restores clear shares', async () => {
  const file = {
    wallets: [{ id: 'w1', name: null, is_main: 1, start_balance: 0 }],
    categories: [{ id: 'c1', name: 'Patungan', kind: 'INCOME', icon: 'people', tint: 'mint' }],
    shares: [{ id: 's1', name: 'YouTube Premium Family', logo: 'youtube', billing_day: 3, price: 87500, slots: 5, wallet_id: 'w1', category_id: 'c1' }],
    members: [
      { id: 'm1', share_id: 's1', name: 'Rina', start_month: '2026-11', position: 0 },
      { id: 'm2', share_id: 's1', name: 'Ayah', start_month: '2026-11', end_month: '2026-12', position: 1 },
    ],
    amounts: [
      { member_id: 'm1', from_month: '2026-11', amount: 17500 },
      { member_id: 'm2', from_month: '2026-11', amount: 17500 },
    ],
    transactions: [
      { kind: 'INCOME', amount: 17500, category_id: 'c1', wallet_id: 'w1', occurred_at: '2026-11-05T03:00:00Z', share_member_id: 'm1', share_months: 1 },
      { kind: 'INCOME', amount: 5000, category_id: 'c1', occurred_at: '2026-11-06T03:00:00Z' },
    ],
  };
  await as(B, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7)', [
      JSON.stringify(file.categories),
      JSON.stringify(file.transactions),
      JSON.stringify(file.wallets),
      JSON.stringify([]),
      JSON.stringify(file.shares),
      JSON.stringify(file.members),
      JSON.stringify(file.amounts),
    ]),
  );
  const share = await as(B, (tx) =>
    one<{ id: string; wallet_id: string; category_id: string }>(tx, `select id, wallet_id, category_id from public.shares where logo = 'youtube'`),
  );
  const main = await as(B, (tx) => one<{ id: string }>(tx, 'select id from public.wallets where is_main'));
  assert.equal(share.wallet_id, main.id);
  assert.notEqual(share.id, 's1');
  const members = await as(B, (tx) =>
    rows<{ id: string; name: string; end_month: string | null }>(tx, 'select id, name, end_month from public.share_members where share_id = $1 order by position', [share.id]),
  );
  assert.deepEqual(
    members.map((m) => [m.name, m.end_month]),
    [
      ['Rina', null],
      ['Ayah', '2026-12'],
    ],
  );
  const paid = await as(B, (tx) =>
    rows<{ share_member_id: string | null; share_months: number | null }>(
      tx,
      'select share_member_id, share_months from public.transactions order by occurred_at',
    ),
  );
  assert.deepEqual(paid, [
    { share_member_id: members[0].id, share_months: 1 },
    { share_member_id: null, share_months: null },
  ]);
  const amounts = await as(B, (tx) => one<{ n: number }>(tx, 'select count(*)::int as n from public.share_amounts'));
  assert.equal(amounts.n, 2);

  // An app from before 0.11.0 restoring its own (older) backup: shares go too, so it stays "replace everything".
  await as(B, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4)', [JSON.stringify(file.categories), JSON.stringify([]), null, null]),
  );
  const gone = await as(B, (tx) => one<{ n: number }>(tx, 'select count(*)::int as n from public.shares'));
  assert.equal(gone.n, 0);
});
