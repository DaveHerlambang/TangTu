// Credit cards (0.15.0, docs/SPEC.md §3, §4 "Kartu kredit", §11): the migrations run for real on PGlite, as
// bills.schema.test.ts does — a card's rules, no move out of a card, balances with refunds, the old debt, one payment
// per bill and due day, bills recorded by themselves (`record_bill_dues`), matched statements, row level security
// between two accounts, the restore with and without cards, and the stop when old data breaks the new rule.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite, type Transaction } from '@electric-sql/pglite';

const MIGRATIONS = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
const CARDS = '20261222000000_cards.sql';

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

const files = () =>
  readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort();

async function as<T>(uid: string | null, fn: (tx: Transaction) => Promise<T>, db: PGlite = pg): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(uid ? 'set local role authenticated' : 'set local role anon');
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    return fn(tx);
  });
}
const rows = async <T>(tx: Transaction, sql: string, params: unknown[] = []) => (await tx.query<T>(sql, params)).rows;
const one = async <T>(tx: Transaction, sql: string, params: unknown[] = []) => (await rows<T>(tx, sql, params))[0];
const fails = async (p: Promise<unknown>, pattern: RegExp) => assert.rejects(p, (e: Error) => pattern.test(e.message));
const id = (r: { id: string }) => r.id;

let made = 0;
const category = (uid: string, kind: 'EXPENSE' | 'INCOME' = 'EXPENSE') =>
  as(uid, (tx) =>
    one<{ id: string }>(tx, `insert into public.categories (name, kind, icon, tint) values ($1, $2, 'receipt', 'slate') returning id`, [
      `Kartu ${++made}`,
      kind,
    ]),
  ).then(id);

const mainWallet = (uid: string) => as(uid, (tx) => one<{ id: string }>(tx, 'select public.ensure_main_wallet() as id')).then(id);

const addWallet = (uid: string, w: Record<string, unknown>) =>
  as(uid, (tx) =>
    one<{ id: string }>(
      tx,
      `insert into public.wallets (name, kind, statement_day, due_after_days, card_limit, opening_debt, start_balance, is_main)
       values ($1, coalesce($2, 'wallet'), $3, $4, $5, coalesce($6::bigint, 0), coalesce($7::bigint, 0), coalesce($8::boolean, false)) returning id`,
      [
        w.name ?? `Dompet ${++made}`,
        w.kind ?? null,
        w.statement_day ?? null,
        w.due_after_days ?? null,
        w.card_limit ?? null,
        w.opening_debt ?? null,
        w.start_balance ?? null,
        w.is_main ?? null,
      ],
    ),
  ).then(id);
const addCard = (uid: string, more: Record<string, unknown> = {}) =>
  addWallet(uid, { name: `Kartu kredit ${++made}`, kind: 'card', statement_day: 20, due_after_days: 16, ...more });

const spend = (uid: string, t: Record<string, unknown>) =>
  as(uid, (tx) =>
    one<{ id: string }>(
      tx,
      `insert into public.transactions (kind, amount, category_id, wallet_id, occurred_at, refund, old_debt_card_id, bill_id, bill_due)
       values (coalesce($1, 'EXPENSE'), $2, $3, $4, coalesce($5::timestamptz, now()), coalesce($6::boolean, false), $7, $8, $9) returning id`,
      [
        t.kind ?? null,
        t.amount,
        t.category_id,
        t.wallet_id,
        t.occurred_at ?? null,
        t.refund ?? null,
        t.old_debt_card_id ?? null,
        t.bill_id ?? null,
        t.bill_due ?? null,
      ],
    ),
  ).then(id);

const move = (uid: string, from: string, to: string, amount: number) =>
  as(uid, (tx) =>
    tx.query('insert into public.moves (from_wallet_id, to_wallet_id, amount, occurred_at) values ($1, $2, $3, now())', [from, to, amount]),
  );

const balances = (uid: string) =>
  as(uid, (tx) => rows<{ wallet_id: string; balance: string | number }>(tx, 'select wallet_id, balance from public.wallet_balances()')).then(
    (rs) => new Map(rs.map((r) => [r.wallet_id, Number(r.balance)])),
  );

const addBill = (uid: string, bill: Record<string, unknown>) =>
  as(uid, (tx) =>
    one<{ id: string }>(
      tx,
      `insert into public.bills (name, amount, frequency, first_due, wallet_id, category_id, installment_total, installment_months)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [
        bill.name,
        bill.amount,
        bill.frequency ?? 'monthly',
        bill.first_due,
        bill.wallet_id ?? null,
        bill.category_id ?? null,
        bill.installment_total ?? null,
        bill.installment_months ?? null,
      ],
    ),
  ).then(id);

const due = (day: string, amount: number) => ({ due: day, amount, occurred_at: `${day}T03:00:00Z`, note: '' });
const record = (uid: string, bill: string, dues: object[], through: string) =>
  as(uid, (tx) => rows<{ id: string }>(tx, 'select public.record_bill_dues($1, $2, $3) as id', [bill, JSON.stringify(dues), through])).then((rs) =>
    rs.map(id),
  );

before(async () => {
  pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  for (const file of files()) await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  await pg.query('insert into auth.users (id) values ($1), ($2)', [A, B]);
});

after(async () => {
  await pg.close();
});

test('a card: a statement day and the days until due, never the main wallet, no starting balance; a wallet has none of it', async () => {
  const card = await addCard(A, { card_limit: 10_000_000, opening_debt: 1_500_014 });
  const row = await as(A, (tx) =>
    one<{ kind: string; statement_day: number; due_after_days: number; card_limit: string; opening_debt: string }>(
      tx,
      'select kind, statement_day, due_after_days, card_limit, opening_debt from public.wallets where id = $1',
      [card],
    ),
  );
  assert.deepEqual(
    [row.kind, row.statement_day, row.due_after_days, Number(row.card_limit), Number(row.opening_debt)],
    ['card', 20, 16, 10_000_000, 1_500_014],
  );

  const ok = { kind: 'card', statement_day: 20, due_after_days: 16 };
  await fails(addWallet(A, { ...ok, statement_day: null }), /wallets_card_fields/);
  await fails(addWallet(A, { ...ok, due_after_days: null }), /wallets_card_fields/);
  await fails(addWallet(A, { ...ok, statement_day: 32 }), /check/);
  await fails(addWallet(A, { ...ok, statement_day: 0 }), /check/);
  await fails(addWallet(A, { ...ok, due_after_days: 61 }), /check/);
  await fails(addWallet(A, { ...ok, card_limit: 0 }), /check/);
  await fails(addWallet(A, { ...ok, opening_debt: -1 }), /check/);
  await fails(addWallet(A, { ...ok, start_balance: 5000 }), /wallets_card_fields/);
  await fails(addWallet(A, { ...ok, kind: 'loan' }), /check/);
  await fails(addWallet(A, { statement_day: 20, due_after_days: 16 }), /wallets_card_fields/);
  await fails(addWallet(A, { opening_debt: 100 }), /wallets_card_fields/);
  await addWallet(A, { ...ok, statement_day: 31, due_after_days: 60 });

  // The kind is chosen once: a card never becomes a wallet, nor a wallet a card.
  await fails(
    as(A, (tx) =>
      tx.query(
        `update public.wallets set kind = 'wallet', statement_day = null, due_after_days = null, card_limit = null, opening_debt = 0 where id = $1`,
        [card],
      ),
    ),
    /kind can't change/,
  );
  const plain = await addWallet(A, {});
  await fails(
    as(A, (tx) => tx.query(`update public.wallets set kind = 'card', statement_day = 20, due_after_days = 16 where id = $1`, [plain])),
    /kind can't change/,
  );
  // The main wallet is never a card.
  const main = await mainWallet(A);
  await fails(
    as(A, (tx) => tx.query(`update public.wallets set statement_day = 20, due_after_days = 16 where id = $1`, [main])),
    /wallets_card_fields/,
  );
  // Its other fields can change.
  await as(A, (tx) => tx.query('update public.wallets set statement_day = 25, due_after_days = 15, card_limit = null where id = $1', [card]));
});

test('balances: spending on a card takes it below zero, a refund and a payment bring it back; no move out of a card', async () => {
  const main = await mainWallet(B);
  await as(B, (tx) =>
    tx.query('update public.wallets set start_balance = 5000000, balance_since = $2 where id = $1', [main, '2026-01-01T00:00:00Z']),
  );
  const card = await addCard(B);
  const cat = await category(B);
  await spend(B, { amount: 1_280_000, category_id: cat, wallet_id: card });
  await spend(B, { amount: 350_000, category_id: cat, wallet_id: card });
  await spend(B, { amount: 50_000, category_id: cat, wallet_id: card, refund: true });
  await move(B, main, card, 1_000_000);
  const b = await balances(B);
  assert.equal(b.get(card), -1_280_000 - 350_000 + 50_000 + 1_000_000);
  assert.equal(b.get(main), 5_000_000 - 1_000_000);

  // No cash advance: a move never leaves a card.
  await fails(move(B, card, main, 10_000), /moves_from_kind_fkey/);
  // A refund is an expense; income is never one.
  await fails(
    spend(B, { kind: 'INCOME', amount: 1, category_id: await category(B, 'INCOME'), wallet_id: main, refund: true }),
    /transactions_refund_check/,
  );
});

test('the old debt is paid by spending from another wallet that names the card; never a wallet, never the card itself', async () => {
  const main = await mainWallet(A);
  const card = await addCard(A, { opening_debt: 2_780_406 });
  const plain = await addWallet(A, {});
  const cat = await category(A);
  await spend(A, { amount: 2_000_000, category_id: cat, wallet_id: main, old_debt_card_id: card });
  await fails(spend(A, { amount: 1, category_id: cat, wallet_id: main, old_debt_card_id: plain }), /transactions_old_debt_fkey/);
  await fails(spend(A, { amount: 1, category_id: cat, wallet_id: card, old_debt_card_id: card }), /transactions_old_debt_check/);
  await fails(spend(A, { amount: 1, category_id: cat, wallet_id: main, old_debt_card_id: card, refund: true }), /transactions_old_debt_check/);
  // A card with old-debt payments can't be deleted (archive it instead).
  await fails(
    as(A, (tx) => tx.query('delete from public.wallets where id = $1', [card])),
    /foreign key/,
  );
  // Another account's card can't be named.
  await fails(
    spend(B, { amount: 1, category_id: await category(B), wallet_id: await mainWallet(B), old_debt_card_id: card }),
    /transactions_old_debt_fkey/,
  );
});

test('one payment per bill and due day', async () => {
  const main = await mainWallet(A);
  const cat = await category(A);
  const bill = await addBill(A, { name: 'Listrik', amount: 450_000, first_due: '2026-12-20', wallet_id: main, category_id: cat });
  await spend(A, { amount: 450_000, category_id: cat, wallet_id: main, bill_id: bill, bill_due: '2026-12-20' });
  await fails(spend(A, { amount: 450_000, category_id: cat, wallet_id: main, bill_id: bill, bill_due: '2026-12-20' }), /transactions_bill_due/);
  await spend(A, { amount: 450_000, category_id: cat, wallet_id: main, bill_id: bill, bill_due: '2027-01-20' });
});

test('record_bill_dues: each due day once, never again after the cursor passed it, even when deleted by hand', async () => {
  const card = await addCard(A);
  const cat = await category(A);
  const bill = await addBill(A, { name: 'Gym', amount: 350_000, first_due: '2026-10-01', wallet_id: card, category_id: cat });

  const first = await record(A, bill, [due('2026-10-01', 350_000), due('2026-11-01', 350_000), due('2026-12-01', 350_000)], '2026-12-22');
  assert.equal(first.length, 3);
  const cursor = await as(A, (tx) => one<{ d: string }>(tx, 'select recorded_through::text as d from public.bills where id = $1', [bill]));
  assert.equal(cursor.d, '2026-12-22');

  // The same days again (a second device, or the app opened twice): nothing new. A later day: only that one.
  assert.deepEqual(await record(A, bill, [due('2026-12-01', 350_000)], '2026-12-22'), []);
  const next = await record(A, bill, [due('2026-12-01', 350_000), due('2027-01-01', 350_000)], '2027-01-02');
  assert.equal(next.length, 1);

  // Deleted by hand: stays deleted.
  await as(A, (tx) => tx.query('delete from public.transactions where id = $1', [next[0]]));
  assert.deepEqual(await record(A, bill, [due('2027-01-01', 350_000)], '2027-01-03'), []);

  // The cursor never goes back.
  await record(A, bill, [], '2026-01-01');
  const still = await as(A, (tx) => one<{ d: string }>(tx, 'select recorded_through::text as d from public.bills where id = $1', [bill]));
  assert.equal(still.d, '2027-01-03');

  // A day already paid by hand, past the cursor: skipped, not an error.
  await as(A, (tx) => tx.query('update public.bills set recorded_through = null where id = $1', [bill]));
  assert.deepEqual(await record(A, bill, [due('2026-10-01', 350_000)], '2027-01-03'), []);

  const recorded = await as(A, (tx) =>
    rows<{ bill_due: string; kind: string; wallet_id: string; category_id: string; amount: string }>(
      tx,
      'select bill_due::text as bill_due, kind, wallet_id, category_id, amount from public.transactions where bill_id = $1 order by bill_due',
      [bill],
    ),
  );
  assert.deepEqual(
    recorded.map((r) => r.bill_due),
    ['2026-10-01', '2026-11-01', '2026-12-01'],
  );
  assert.ok(recorded.every((r) => r.kind === 'EXPENSE' && r.wallet_id === card && r.category_id === cat && Number(r.amount) === 350_000));

  // Only a bill on a card, with a category; and only one's own.
  const onMain = await addBill(A, { name: 'Air', amount: 90_000, first_due: '2026-12-05', wallet_id: await mainWallet(A), category_id: cat });
  await fails(record(A, onMain, [due('2026-12-05', 90_000)], '2026-12-22'), /only a bill on a card/);
  const noCategory = await addBill(A, { name: 'Tanpa', amount: 1, first_due: '2026-12-05', wallet_id: card });
  await fails(record(A, noCategory, [due('2026-12-05', 1)], '2026-12-22'), /only a bill on a card/);
  await fails(record(B, bill, [due('2027-02-01', 350_000)], '2027-02-02'), /bill not found/);
  await fails(record(null as unknown as string, bill, [], '2027-02-02'), /permission denied|not signed in/);
});

test('an installment: a monthly bill of its own with a price and two or more months', async () => {
  const card = await addCard(A);
  const cat = await category(A);
  const ok = {
    name: 'HP',
    amount: 600_000,
    first_due: '2026-06-10',
    wallet_id: card,
    category_id: cat,
    installment_total: 7_200_000,
    installment_months: 12,
  };
  await addBill(A, ok);
  await fails(addBill(A, { ...ok, installment_months: null }), /bills_installment_check/);
  await fails(addBill(A, { ...ok, installment_total: null }), /bills_installment_check/);
  await fails(addBill(A, { ...ok, installment_months: 1 }), /check/);
  await fails(addBill(A, { ...ok, frequency: 'weekly' }), /bills_installment_check/);
  await fails(addBill(A, { ...ok, installment_total: 5, installment_months: 12 }), /bills_installment_check/);
});

test('a matched statement: the printed total and the difference in one go; another account sees none of it', async () => {
  const card = await addCard(A);
  const main = await mainWallet(A);
  const cat = await category(A);
  const match = (uid: string, closes: string, printed: number, money: object | null) =>
    as(uid, (tx) =>
      one<{ id: string | null }>(tx, 'select public.match_card_statement($1, $2, $3, $4) as id', [
        card,
        closes,
        printed,
        money === null ? null : JSON.stringify(money),
      ]),
    ).then((r) => r.id);

  const t = await match(A, '2026-11-20', 2_780_406, { amount: 406, refund: false, category_id: cat, occurred_at: '2026-11-20T03:00:00Z', note: '' });
  assert.ok(t);
  assert.equal(await match(A, '2026-11-20', 2_883_000, null), null);
  const saved = await as(A, (tx) => rows<{ printed: string }>(tx, 'select printed from public.card_statements where wallet_id = $1', [card]));
  assert.deepEqual(
    saved.map((r) => Number(r.printed)),
    [2_883_000],
  );
  const refund = await match(A, '2026-12-20', 1_000, { amount: 41, refund: true, category_id: cat, occurred_at: '2026-12-20T03:00:00Z', note: '' });
  const r = await as(A, (tx) =>
    one<{ refund: boolean; wallet_id: string }>(tx, 'select refund, wallet_id from public.transactions where id = $1', [refund]),
  );
  assert.deepEqual([r.refund, r.wallet_id], [true, card]);

  // Row level security.
  assert.equal((await as(B, (tx) => rows(tx, 'select id from public.card_statements'))).length, 0);
  await fails(match(B, '2027-01-20', 1, null), /card_statements_wallet_fkey|row-level security/);
  await fails(
    as(B, (tx) => tx.query(`insert into public.card_statements (user_id, wallet_id, closes, printed) values ($1, $2, '2027-01-20', 1)`, [A, card])),
    /row-level security/,
  );
  await as(B, (tx) => tx.query('delete from public.card_statements'));
  assert.equal((await as(A, (tx) => rows(tx, 'select id from public.card_statements where wallet_id = $1', [card]))).length, 2);
  await fails(
    as(null, (tx) => tx.query('select id from public.card_statements')),
    /permission denied/,
  );
  // Only for a card.
  await fails(
    as(A, (tx) => tx.query(`insert into public.card_statements (wallet_id, closes, printed) values ($1, '2027-01-20', 1)`, [main])),
    /card_statements_wallet_fkey/,
  );
});

test('the money total counts the old debt', async () => {
  const before = await as(B, (tx) => one<{ t: string }>(tx, 'select public.account_money_total() as t'));
  await addCard(B, { opening_debt: 1_500_041 });
  const now = await as(B, (tx) => one<{ t: string }>(tx, 'select public.account_money_total() as t'));
  assert.equal(BigInt(now.t) - BigInt(before.t), 1_500_041n);
});

test('restore carries cards, refunds, the old debt, installments, the cursor and the statements, with new ids; older restores clear them', async () => {
  const U = '00000000-0000-4000-8000-0000000000c1';
  await pg.query('insert into auth.users (id) values ($1)', [U]);
  const file = {
    wallets: [
      { id: 'w-main', name: null, is_main: true, start_balance: 100 },
      {
        id: 'w-card',
        name: 'Kartu kredit',
        kind: 'card',
        statement_day: 20,
        due_after_days: 16,
        card_limit: 10_000_000,
        opening_debt: 500,
        is_main: true,
      },
    ],
    categories: [{ id: 'c1', name: 'Langganan', kind: 'EXPENSE', icon: 'receipt', tint: 'slate' }],
    bills: [
      {
        id: 'b1',
        name: 'HP',
        amount: 600_000,
        frequency: 'monthly',
        first_due: '2026-06-10',
        wallet_id: 'w-card',
        category_id: 'c1',
        installment_total: 7_200_000,
        installment_months: 12,
        recorded_through: '2026-12-22',
      },
    ],
    transactions: [
      {
        kind: 'EXPENSE',
        amount: 600_000,
        category_id: 'c1',
        wallet_id: 'w-card',
        occurred_at: '2026-12-10T03:00:00Z',
        bill_id: 'b1',
        bill_due: '2026-12-10',
      },
      { kind: 'EXPENSE', amount: 41, category_id: 'c1', wallet_id: 'w-card', occurred_at: '2026-12-11T03:00:00Z', refund: true },
      { kind: 'EXPENSE', amount: 500, category_id: 'c1', wallet_id: 'w-main', occurred_at: '2026-12-12T03:00:00Z', old_debt_card_id: 'w-card' },
    ],
    moves: [{ from_wallet_id: 'w-main', to_wallet_id: 'w-card', amount: 60, occurred_at: '2026-12-13T03:00:00Z' }],
    statements: [{ wallet_id: 'w-card', closes: '2026-11-20', printed: 2_780_406 }],
  };
  const j = (v: unknown) => JSON.stringify(v);
  await as(U, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7, $8, $9)', [
      j(file.categories),
      j(file.transactions),
      j(file.wallets),
      j(file.moves),
      null,
      null,
      null,
      j(file.bills),
      j(file.statements),
    ]),
  );
  const w = await as(U, (tx) =>
    rows<{ id: string; kind: string; is_main: boolean; opening_debt: string; card_limit: string | null; start_balance: string }>(
      tx,
      'select id, kind, is_main, opening_debt, card_limit, start_balance from public.wallets order by kind desc',
    ),
  );
  assert.equal(w.length, 2);
  const [main, card] = w;
  assert.deepEqual(
    [main.kind, main.is_main, card.kind, card.is_main, Number(card.opening_debt), Number(card.card_limit)],
    ['wallet', true, 'card', false, 500, 10_000_000],
  );
  const bill = await as(U, (tx) =>
    one<{ id: string; wallet_id: string; installment_total: string; installment_months: number; recorded_through: string }>(
      tx,
      'select id, wallet_id, installment_total, installment_months, recorded_through::text as recorded_through from public.bills',
    ),
  );
  assert.deepEqual(
    [bill.wallet_id, Number(bill.installment_total), bill.installment_months, bill.recorded_through],
    [card.id, 7_200_000, 12, '2026-12-22'],
  );
  const ts = await as(U, (tx) =>
    rows<{ amount: string; wallet_id: string; refund: boolean; old_debt_card_id: string | null; bill_id: string | null }>(
      tx,
      'select amount, wallet_id, refund, old_debt_card_id, bill_id from public.transactions order by amount desc',
    ),
  );
  assert.deepEqual(
    ts.map((t) => [Number(t.amount), t.wallet_id, t.refund, t.old_debt_card_id, t.bill_id]),
    [
      [600_000, card.id, false, null, bill.id],
      [500, main.id, false, card.id, null],
      [41, card.id, true, null, null],
    ],
  );
  const st = await as(U, (tx) =>
    one<{ wallet_id: string; closes: string; printed: string }>(tx, 'select wallet_id, closes::text as closes, printed from public.card_statements'),
  );
  assert.deepEqual([st.wallet_id, st.closes, Number(st.printed)], [card.id, '2026-11-20', 2_780_406]);
  const b = await balances(U);
  assert.equal(b.get(card.id), -600_000 + 41 + 60);
  assert.equal(b.get(main.id), 100 - 500 - 60);

  // A 0.14.x app restores with eight arguments (and older ones with seven or four): the cards and statements go.
  await as(U, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7, $8)', [j(file.categories), '[]', null, null, null, null, null, null]),
  );
  assert.equal((await as(U, (tx) => rows(tx, `select id from public.wallets where kind = 'card'`))).length, 0);
  assert.equal((await as(U, (tx) => rows(tx, 'select id from public.card_statements'))).length, 0);
  await as(U, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7)', [j(file.categories), '[]', null, null, null, null, null]),
  );
  await as(U, (tx) => tx.query('select public.replace_all_data($1, $2, $3, $4)', [j(file.categories), '[]', null, null]));
  // A card in a backup with nothing else still restores, and the account still gets its main wallet.
  await as(U, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7, $8, $9)', [
      '[]',
      '[]',
      j([file.wallets[1]]),
      null,
      null,
      null,
      null,
      null,
      null,
    ]),
  );
  const after = await as(U, (tx) => rows<{ kind: string; is_main: boolean }>(tx, 'select kind, is_main from public.wallets order by kind'));
  assert.deepEqual(
    after.map((r) => [r.kind, r.is_main]),
    [
      ['card', false],
      ['wallet', true],
    ],
  );
});

test('the migration stops, and says why, when two payments already name the same bill and due day', async () => {
  const db = new PGlite();
  try {
    await db.exec(SUPABASE_STUB);
    for (const file of files().filter((f) => f < CARDS)) await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
    await db.query('insert into auth.users (id) values ($1)', [A]);
    await as(
      A,
      async (tx) => {
        const cat = await one<{ id: string }>(
          tx,
          `insert into public.categories (name, kind, icon, tint) values ('Listrik', 'EXPENSE', 'receipt', 'slate') returning id`,
        );
        const bill = await one<{ id: string }>(
          tx,
          `insert into public.bills (name, amount, frequency, first_due) values ('Listrik', 1, 'monthly', '2026-12-20') returning id`,
        );
        for (let i = 0; i < 2; i++)
          await tx.query(
            `insert into public.transactions (kind, amount, category_id, occurred_at, bill_id, bill_due) values ('EXPENSE', 1, $1, now(), $2, '2026-12-20')`,
            [cat.id, bill.id],
          );
      },
      db,
    );
    await fails(db.exec(readFileSync(join(MIGRATIONS, CARDS), 'utf8')), /Two transactions pay the same bill and due day/);
    // Nothing of it stayed behind.
    const col = await db.query(`select 1 from information_schema.columns where table_name = 'wallets' and column_name = 'kind'`);
    assert.equal(col.rows.length, 0);
  } finally {
    await db.close();
  }
});
