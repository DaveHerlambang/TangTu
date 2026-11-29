-- TangTu 0.7.0: wallets and moving money between them (docs/SPEC.md §3, §11, §14.17).
-- Append-only: once this file has shipped it is never edited; a change is a new migration.
--
-- Every transaction belongs to a wallet. Each account has exactly one MAIN wallet (`is_main`): the app opens on
-- it, it can't be archived, and its name may stay NULL so the app names it in the user's language. A move takes
-- money from one wallet to another of the same account: it changes both balances but is neither spending nor
-- income (the app can count it as such, by a preference). A wallet's balance is its starting balance plus what
-- happened from `balance_since` on (everything, while that is NULL: the starting balance hasn't been set yet).
--
-- Apps from before 0.7.0 keep working against this schema: a transaction written without a wallet goes to the
-- main wallet (a trigger), and the two-argument restore still exists.

-- ---------------------------------------------------------------------------------------------------------
create table public.wallets (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  name          text        check (name is null or length(btrim(name)) > 0),
  is_main       boolean     not null default false,
  icon          text        not null default 'wallet' check (length(icon) > 0),
  tint          text        not null default 'sky' check (length(tint) > 0),
  position      integer     not null default 0,
  -- A whole number in rupiah, as typed by the user (0 is fine: "start fresh").
  start_balance bigint      not null default 0 check (start_balance >= 0),
  balance_since timestamptz,
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  check (name is not null or is_main),
  check (not (is_main and archived_at is not null)),
  -- The target of the foreign keys below: a wallet of the same account.
  unique (id, user_id)
);
create unique index wallets_one_main on public.wallets (user_id) where is_main;
create unique index wallets_active_name on public.wallets (user_id, lower(btrim(name)))
  where archived_at is null and name is not null;
create index wallets_user_position on public.wallets (user_id, archived_at, position);

-- Every account that already has data gets its main wallet now; the rest get one on first use.
insert into public.wallets (user_id, is_main)
select u.user_id, true
  from (select user_id from public.categories union select user_id from public.transactions) u;

-- ---------------------------------------------------------------------------------------------------------
alter table public.transactions add column wallet_id uuid;
update public.transactions t
   set wallet_id = w.id
  from public.wallets w
 where w.user_id = t.user_id and w.is_main;
alter table public.transactions alter column wallet_id set not null;
alter table public.transactions
  add constraint transactions_wallet_fkey
  foreign key (wallet_id, user_id) references public.wallets (id, user_id) on delete restrict;
create index transactions_user_wallet on public.transactions (user_id, wallet_id, occurred_at desc);

-- ---------------------------------------------------------------------------------------------------------
create table public.moves (
  id             uuid        primary key default gen_random_uuid(),
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  from_wallet_id uuid        not null,
  to_wallet_id   uuid        not null,
  -- Rupiah, a whole number above zero.
  amount         bigint      not null check (amount > 0),
  note           text        not null default '',
  occurred_at    timestamptz not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (from_wallet_id <> to_wallet_id),
  constraint moves_from_fkey foreign key (from_wallet_id, user_id) references public.wallets (id, user_id) on delete restrict,
  constraint moves_to_fkey foreign key (to_wallet_id, user_id) references public.wallets (id, user_id) on delete restrict
);
create index moves_user_occurred on public.moves (user_id, occurred_at desc, created_at desc);
create index moves_user_from on public.moves (user_id, from_wallet_id);
create index moves_user_to on public.moves (user_id, to_wallet_id);

-- ---------------------------------------------------------------------------------------------------------
-- Row level security, as for every table (§3).
alter table public.wallets enable row level security;
alter table public.moves enable row level security;

revoke all on table public.wallets, public.moves from anon, authenticated;
grant select, insert, update, delete on table public.wallets, public.moves to authenticated;

create policy "own wallets: read" on public.wallets for select to authenticated using ((select auth.uid()) = user_id);
create policy "own wallets: add" on public.wallets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own wallets: change" on public.wallets for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own wallets: delete" on public.wallets for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own moves: read" on public.moves for select to authenticated using ((select auth.uid()) = user_id);
create policy "own moves: add" on public.moves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own moves: change" on public.moves for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own moves: delete" on public.moves for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------------------
-- The signed-in account's main wallet, made if it has none yet (a new account, or one restored empty).
create function public.ensure_main_wallet()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  wid uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select id into wid from public.wallets where user_id = uid and is_main;
  if wid is null then
    -- Two devices at once: the unique index lets one insert win; the other reads it back.
    insert into public.wallets (user_id, is_main) values (uid, true) on conflict do nothing returning id into wid;
    if wid is null then
      select id into wid from public.wallets where user_id = uid and is_main;
    end if;
  end if;
  return wid;
end;
$$;

-- A transaction written without a wallet (an app from before 0.7.0) goes to the main wallet.
create function public.transactions_default_wallet()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.wallet_id is null then
    select id into new.wallet_id from public.wallets where user_id = new.user_id and is_main;
    if new.wallet_id is null then
      new.wallet_id := public.ensure_main_wallet();
    end if;
  end if;
  return new;
end;
$$;
create trigger transactions_default_wallet
  before insert on public.transactions
  for each row execute function public.transactions_default_wallet();

-- Each wallet's balance: the starting balance plus income, minus spending, minus moves out, plus moves in, from
-- `balance_since` on (all of it while that is NULL). Rupiah only: an old transaction in another currency (0.1.x)
-- isn't in any total (§14.1), nor in a balance.
create function public.wallet_balances()
returns table (wallet_id uuid, balance bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select w.id,
         (w.start_balance
          + coalesce((select sum(case t.kind when 'INCOME' then t.amount else -t.amount end)
                        from public.transactions t
                       where t.wallet_id = w.id and t.currency = 'IDR'
                         and (w.balance_since is null or t.occurred_at >= w.balance_since)), 0)
          - coalesce((select sum(m.amount) from public.moves m
                       where m.from_wallet_id = w.id and (w.balance_since is null or m.occurred_at >= w.balance_since)), 0)
          + coalesce((select sum(m.amount) from public.moves m
                       where m.to_wallet_id = w.id and (w.balance_since is null or m.occurred_at >= w.balance_since)), 0)
         )::bigint
    from public.wallets w;
$$;

-- Search (§4) within one wallet when `p_wallet` is given; otherwise as `search_transactions`.
create function public.search_wallet_transactions(
  p_text text,
  p_name_ids uuid[],
  p_category_ids uuid[],
  p_start timestamptz,
  p_end timestamptz,
  p_limit integer,
  p_wallet uuid
)
returns setof public.transactions
language sql
stable
security invoker
set search_path = ''
as $$
  select t.*
    from public.transactions t
   where (p_wallet is null or t.wallet_id = p_wallet)
     and (p_start is null or t.occurred_at >= p_start)
     and (p_end is null or t.occurred_at < p_end)
     and (coalesce(btrim(p_text), '') = ''
          or strpos(lower(t.note), lower(btrim(p_text))) > 0
          or t.category_id = any (coalesce(p_name_ids, '{}')))
     and (coalesce(cardinality(p_category_ids), 0) = 0 or t.category_id = any (p_category_ids))
   order by t.occurred_at desc, t.created_at desc, t.id desc
   limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Restore (§11), with wallets and moves (backups from 0.7.0, schemaVersion 5). Replaces everything of the
-- signed-in account in one transaction; rows get new ids and keep their references through id maps. A backup
-- without wallets (any older one) puts every transaction in a new main wallet. Exactly one main wallet results.
create function public.replace_all_data(p_categories jsonb, p_transactions jsonb, p_wallets jsonb, p_moves jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid     uuid := auth.uid();
  r       jsonb;
  new_id  uuid;
  cats    jsonb := '{}'::jsonb;
  wals    jsonb := '{}'::jsonb;
  main_id uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.moves where user_id = uid;
  delete from public.transactions where user_id = uid;
  delete from public.categories where user_id = uid;
  delete from public.wallets where user_id = uid;
  delete from public.activity where user_id = uid;

  for r in select value from jsonb_array_elements(coalesce(p_wallets, '[]'::jsonb)) loop
    insert into public.wallets (user_id, name, is_main, icon, tint, position, start_balance, balance_since, archived_at, created_at)
    values (
      uid,
      r ->> 'name',
      coalesce((r ->> 'is_main')::boolean, false) and main_id is null,
      coalesce(r ->> 'icon', 'wallet'),
      coalesce(r ->> 'tint', 'sky'),
      coalesce((r ->> 'position')::integer, 0),
      coalesce((r ->> 'start_balance')::bigint, 0),
      (r ->> 'balance_since')::timestamptz,
      case when coalesce((r ->> 'is_main')::boolean, false) and main_id is null then null else (r ->> 'archived_at')::timestamptz end,
      coalesce((r ->> 'created_at')::timestamptz, now())
    )
    returning id into new_id;
    if coalesce((r ->> 'is_main')::boolean, false) and main_id is null then
      main_id := new_id;
    end if;
    if r ->> 'id' is not null then
      wals := wals || jsonb_build_object(r ->> 'id', new_id);
    end if;
  end loop;
  if main_id is null then
    main_id := public.ensure_main_wallet();
  end if;

  for r in select value from jsonb_array_elements(coalesce(p_categories, '[]'::jsonb)) loop
    insert into public.categories (user_id, name, template_key, kind, icon, tint, position, archived_at, created_at)
    values (
      uid,
      r ->> 'name',
      r ->> 'template_key',
      r ->> 'kind',
      r ->> 'icon',
      r ->> 'tint',
      coalesce((r ->> 'position')::integer, 0),
      (r ->> 'archived_at')::timestamptz,
      coalesce((r ->> 'created_at')::timestamptz, now())
    )
    returning id into new_id;
    if r ->> 'id' is not null then
      cats := cats || jsonb_build_object(r ->> 'id', new_id);
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_transactions, '[]'::jsonb)) loop
    insert into public.transactions (user_id, kind, amount, currency, category_id, wallet_id, note, occurred_at, created_at, updated_at)
    values (
      uid,
      r ->> 'kind',
      (r ->> 'amount')::bigint,
      coalesce(r ->> 'currency', 'IDR'),
      (cats ->> (r ->> 'category_id'))::uuid,
      coalesce((wals ->> (r ->> 'wallet_id'))::uuid, main_id),
      coalesce(r ->> 'note', ''),
      (r ->> 'occurred_at')::timestamptz,
      coalesce((r ->> 'created_at')::timestamptz, now()),
      coalesce((r ->> 'updated_at')::timestamptz, (r ->> 'created_at')::timestamptz, now())
    );
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_moves, '[]'::jsonb)) loop
    insert into public.moves (user_id, from_wallet_id, to_wallet_id, amount, note, occurred_at, created_at, updated_at)
    values (
      uid,
      (wals ->> (r ->> 'from_wallet_id'))::uuid,
      (wals ->> (r ->> 'to_wallet_id'))::uuid,
      (r ->> 'amount')::bigint,
      coalesce(r ->> 'note', ''),
      (r ->> 'occurred_at')::timestamptz,
      coalesce((r ->> 'created_at')::timestamptz, now()),
      coalesce((r ->> 'updated_at')::timestamptz, (r ->> 'created_at')::timestamptz, now())
    );
  end loop;
end;
$$;

-- The 0.5.0 restore, still called by older apps: now also clears wallets and moves, so it stays "replace all".
create or replace function public.replace_all_data(p_categories jsonb, p_transactions jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select public.replace_all_data(p_categories, p_transactions, null::jsonb, null::jsonb);
$$;

revoke all on function public.ensure_main_wallet() from public, anon;
revoke all on function public.transactions_default_wallet() from public, anon;
revoke all on function public.wallet_balances() from public, anon;
revoke all on function public.search_wallet_transactions(text, uuid[], uuid[], timestamptz, timestamptz, integer, uuid) from public, anon;
revoke all on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.ensure_main_wallet() to authenticated;
grant execute on function public.wallet_balances() to authenticated;
grant execute on function public.search_wallet_transactions(text, uuid[], uuid[], timestamptz, timestamptz, integer, uuid) to authenticated;
grant execute on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb) to authenticated;
