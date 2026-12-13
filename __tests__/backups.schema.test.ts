// Backups kept in the Database (0.13.0, docs/SPEC.md §3, §11): the migrations run for real on PGlite, as
// schema.test.ts does — the table's rules, row level security between two accounts, `save_backup` keeping 60 days,
// Undo of a delete, and a restore that leaves the backups alone.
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

const DATA = { app: 'TangTu', format: 1, schemaVersion: 6, exportedAt: '2026-12-14T01:00:00.000Z', prefs: {}, tables: { Categories: [] } };
const SUMMARY = { transactions: 3, categories: 2, wallets: 1, moves: 0, shares: 0, payments: 0 };

const save = (uid: string, kind = 'manual', data: object = DATA) =>
  as(uid, (tx) =>
    one<{ id: string }>(tx, 'select public.save_backup($1, $2, $3, $4, $5, $6) as id', [
      kind,
      '0.13.0',
      JSON.stringify(SUMMARY),
      1234,
      JSON.stringify(data),
      60,
    ]),
  ).then((r) => r.id);

/** A backup made `days` ago, put in by hand (as Undo of a delete does, with its date). */
const old = (uid: string, days: number) =>
  as(uid, (tx) =>
    one<{ id: string }>(
      tx,
      `insert into public.backups (kind, created_at, app_version, schema_version, summary, size_bytes, data)
       values ('auto', now() - make_interval(days => $1), '0.13.0', 6, $2, 10, $3) returning id`,
      [days, JSON.stringify(SUMMARY), JSON.stringify(DATA)],
    ),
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

test('save_backup stores the backup with its schema version, for the signed-in account', async () => {
  const id = await save(A);
  const row = await as(A, (tx) =>
    one<{ user_id: string; kind: string; schema_version: number; summary: object; data: { app: string } }>(
      tx,
      'select user_id, kind, schema_version, summary, data from public.backups where id = $1',
      [id],
    ),
  );
  assert.equal(row.user_id, A);
  assert.equal(row.kind, 'manual');
  assert.equal(row.schema_version, 6);
  assert.deepEqual(row.summary, SUMMARY);
  assert.equal(row.data.app, 'TangTu');
});

test('the table refuses an unknown kind and data that is not a TangTu backup', async () => {
  await fails(save(A, 'weekly'), /backups_kind_check|check constraint/);
  await fails(save(A, 'manual', { app: 'Other', schemaVersion: 6, tables: {} }), /backups_data_check|check constraint/);
});

test('backups older than the days kept go when a new one is saved; younger ones and other accounts stay', async () => {
  const gone = await old(A, 61);
  const kept = await old(A, 59);
  const others = await old(B, 90);
  await save(A, 'auto');
  const left = await as(A, (tx) => rows<{ id: string }>(tx, 'select id from public.backups'));
  const ids = left.map((r) => r.id);
  assert.equal(ids.includes(gone), false);
  assert.equal(ids.includes(kept), true);
  const theirs = await as(B, (tx) => rows<{ id: string }>(tx, 'select id from public.backups'));
  assert.deepEqual(
    theirs.map((r) => r.id),
    [others],
  );
});

test('row level security: an account sees and deletes only its own backups, and a backup is never changed', async () => {
  const mine = await save(A);
  const seen = await as(B, (tx) => rows(tx, 'select id from public.backups where id = $1', [mine]));
  assert.equal(seen.length, 0);
  const deleted = await as(B, (tx) => rows(tx, 'delete from public.backups where id = $1 returning id', [mine]));
  assert.equal(deleted.length, 0);
  await fails(
    as(A, (tx) => tx.query(`update public.backups set kind = 'auto' where id = $1`, [mine])),
    /permission denied/,
  );
  await fails(
    as(A, (tx) =>
      tx.query(`insert into public.backups (user_id, kind, app_version, schema_version, summary, size_bytes, data) values ($1, 'manual', '0.13.0', 6, '{}', 1, $2)`, [
        B,
        JSON.stringify(DATA),
      ]),
    ),
    /row-level security/,
  );
  await fails(as(null, (tx) => tx.query('select id from public.backups')), /permission denied/);
  await fails(save(null as unknown as string), /permission denied|not signed in/);
});

test('Undo of a delete puts the same backup back, with its id and date', async () => {
  const id = await save(A);
  const before = await as(A, (tx) => one<Record<string, unknown>>(tx, 'select * from public.backups where id = $1', [id]));
  const row = await as(A, (tx) =>
    one<Record<string, unknown>>(tx, 'delete from public.backups where id = $1 returning id, kind, created_at, app_version, schema_version, summary, size_bytes, data', [id]),
  );
  await as(A, (tx) =>
    tx.query(
      'insert into public.backups (id, kind, created_at, app_version, schema_version, summary, size_bytes, data) values ($1, $2, $3, $4, $5, $6, $7, $8)',
      [row.id, row.kind, row.created_at, row.app_version, row.schema_version, JSON.stringify(row.summary), row.size_bytes, JSON.stringify(row.data)],
    ),
  );
  const back = await as(A, (tx) => one<Record<string, unknown>>(tx, 'select * from public.backups where id = $1', [id]));
  assert.deepEqual(back, before);
});

test('a restore replaces the money tables and leaves the backups alone', async () => {
  const id = await save(A, 'before_restore');
  await as(A, (tx) =>
    tx.query('select public.replace_all_data($1, $2, $3, $4, $5, $6, $7)', [
      JSON.stringify([{ id: 'c1', name: 'Makan', kind: 'EXPENSE', icon: 'restaurant', tint: 'peach', position: 0 }]),
      JSON.stringify([]),
      null,
      null,
      null,
      null,
      null,
    ]),
  );
  const still = await as(A, (tx) => rows(tx, 'select id from public.backups where id = $1', [id]));
  assert.equal(still.length, 1);
});
