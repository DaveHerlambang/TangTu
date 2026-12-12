-- TangTu 0.11.0: shared subscriptions, "Patungan" (docs/SPEC.md §3, §4, §11).
-- Append-only: once this file has shipped it is never edited; a change is a new migration.
--
-- The owner pays a family plan (Spotify, YouTube…) and the members pay their part back every month. A SHARE is the
-- subscription: its name, an optional service logo key, the billing day, its price and number of places, and the
-- wallet and income category a payment goes into. A SHARE MEMBER is a name (not an account: nothing is shared with
-- anyone) with the month they start and, once they leave, their last month. What a member pays each month lives in
-- SHARE AMOUNTS, one row per change ("from this month on"), so the months already due keep the amount they had.
--
-- A payment is an ordinary income transaction that names the member and how many months it settles
-- (`transactions.share_member_id`, `share_months`). Deleting that transaction reopens those months; Undo puts it
-- back with the same columns. A member with payments is never deleted (the foreign key refuses), so history holds.
--
-- Apps from before 0.11.0 keep working: the new transaction columns are optional, and the older restores still
-- exist and now also clear the shares, so they stay "replace everything".

-- ---------------------------------------------------------------------------------------------------------
create table public.shares (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  name          text        not null check (length(btrim(name)) > 0 and length(name) <= 60),
  -- A key of src/brands/logos.ts, or NULL for the name's first letter. A key the app doesn't know shows the letter.
  logo          text        check (logo is null or length(logo) between 1 and 40),
  -- In a shorter month the bill falls on its last day.
  billing_day   smallint    not null check (billing_day between 1 and 31),
  -- Rupiah, whole, up to 15 digits like every amount (§3).
  price         bigint      not null check (price > 0 and price <= 999999999999999),
  slots         smallint    not null check (slots between 1 and 50),
  -- Where a payment goes. NULL (the wallet or category was deleted): the app asks, or uses the main wallet.
  wallet_id     uuid,
  category_id   uuid,
  -- Only an income category can be the target (the foreign key below matches on kind).
  category_kind text        not null default 'INCOME' check (category_kind = 'INCOME'),
  -- Set when the subscription ended: no new months are owed after it.
  ended_at      timestamptz,
  created_at    timestamptz not null default now(),
  unique (id, user_id),
  constraint shares_wallet_fkey foreign key (wallet_id, user_id)
    references public.wallets (id, user_id) on delete set null (wallet_id),
  constraint shares_category_fkey foreign key (category_id, user_id, category_kind)
    references public.categories (id, user_id, kind) on delete set null (category_id)
);
create index shares_user on public.shares (user_id, created_at);

create table public.share_members (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  share_id    uuid        not null,
  name        text        not null check (length(btrim(name)) > 0 and length(name) <= 40),
  -- Months as "YYYY-MM": the first month billed, and the last one (NULL while they're still in).
  start_month text        not null check (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  end_month   text        check (end_month is null or (end_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' and end_month >= start_month)),
  position    integer     not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, user_id),
  constraint share_members_share_fkey foreign key (share_id, user_id)
    references public.shares (id, user_id) on delete cascade
);
create index share_members_user_share on public.share_members (user_id, share_id, position);

create table public.share_amounts (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  member_id  uuid    not null,
  -- From this month's bill on, the member pays `amount` (until a later row).
  from_month text    not null check (from_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount     bigint  not null check (amount > 0 and amount <= 999999999999999),
  primary key (member_id, from_month),
  constraint share_amounts_member_fkey foreign key (member_id, user_id)
    references public.share_members (id, user_id) on delete cascade
);
create index share_amounts_user on public.share_amounts (user_id);

-- ---------------------------------------------------------------------------------------------------------
-- A payment: an income transaction that settles `share_months` months of one member, oldest first.
alter table public.transactions
  add column share_member_id uuid,
  add column share_months smallint check (share_months is null or share_months between 1 and 600),
  add constraint transactions_share_check check (share_member_id is null or (kind = 'INCOME' and share_months is not null)),
  add constraint transactions_share_member_fkey foreign key (share_member_id, user_id)
    references public.share_members (id, user_id) on delete restrict;
create index transactions_user_share_member on public.transactions (user_id, share_member_id) where share_member_id is not null;

-- ---------------------------------------------------------------------------------------------------------
-- Row level security, as for every table (§3).
alter table public.shares enable row level security;
alter table public.share_members enable row level security;
alter table public.share_amounts enable row level security;

revoke all on table public.shares, public.share_members, public.share_amounts from anon, authenticated;
grant select, insert, update, delete on table public.shares, public.share_members, public.share_amounts to authenticated;

create policy "own shares: read" on public.shares for select to authenticated using ((select auth.uid()) = user_id);
create policy "own shares: add" on public.shares for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own shares: change" on public.shares for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own shares: delete" on public.shares for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own share members: read" on public.share_members for select to authenticated using ((select auth.uid()) = user_id);
create policy "own share members: add" on public.share_members for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own share members: change" on public.share_members for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own share members: delete" on public.share_members for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own share amounts: read" on public.share_amounts for select to authenticated using ((select auth.uid()) = user_id);
create policy "own share amounts: add" on public.share_amounts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own share amounts: change" on public.share_amounts for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own share amounts: delete" on public.share_amounts for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------------------
-- Saves a share as a whole, in one transaction (§5: nothing is half-saved): the share, its members and every
-- member's amounts, exactly as given. The editor's save and its Undo both use it, and so does Undo after a delete
-- (rows given with their ids are put back with them).
--   p_share:   { id?, name, logo, billing_day, price, slots, wallet_id, category_id, ended_at, created_at? }
--   p_members: [{ key, id?, name, start_month, end_month, position, created_at? }] — members not listed are removed
--              (one with payments can't be: the transactions' foreign key refuses, and nothing changes)
--   p_amounts: [{ member: <a member's key>, from_month, amount }] — replaces every amount of the share's members
-- Returns the share's id.
create function public.put_share(p_share jsonb, p_members jsonb, p_amounts jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  sid  uuid := (p_share ->> 'id')::uuid;
  mid  uuid;
  r    jsonb;
  keys jsonb := '{}'::jsonb;
  kept uuid[] := '{}';
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if sid is not null and exists (select 1 from public.shares where id = sid and user_id = uid) then
    update public.shares
       set name = p_share ->> 'name',
           logo = p_share ->> 'logo',
           billing_day = (p_share ->> 'billing_day')::smallint,
           price = (p_share ->> 'price')::bigint,
           slots = (p_share ->> 'slots')::smallint,
           wallet_id = (p_share ->> 'wallet_id')::uuid,
           category_id = (p_share ->> 'category_id')::uuid,
           ended_at = (p_share ->> 'ended_at')::timestamptz
     where id = sid and user_id = uid;
  else
    insert into public.shares (id, user_id, name, logo, billing_day, price, slots, wallet_id, category_id, ended_at, created_at)
    values (
      coalesce(sid, gen_random_uuid()),
      uid,
      p_share ->> 'name',
      p_share ->> 'logo',
      (p_share ->> 'billing_day')::smallint,
      (p_share ->> 'price')::bigint,
      (p_share ->> 'slots')::smallint,
      (p_share ->> 'wallet_id')::uuid,
      (p_share ->> 'category_id')::uuid,
      (p_share ->> 'ended_at')::timestamptz,
      coalesce((p_share ->> 'created_at')::timestamptz, now())
    )
    returning id into sid;
  end if;

  for r in select value from jsonb_array_elements(coalesce(p_members, '[]'::jsonb)) loop
    mid := (r ->> 'id')::uuid;
    if mid is not null and exists (select 1 from public.share_members where id = mid and user_id = uid) then
      update public.share_members
         set name = r ->> 'name',
             start_month = r ->> 'start_month',
             end_month = r ->> 'end_month',
             position = coalesce((r ->> 'position')::integer, 0)
       where id = mid and user_id = uid and share_id = sid;
      if not found then
        raise exception 'member belongs to another share' using errcode = '23514';
      end if;
    else
      insert into public.share_members (id, user_id, share_id, name, start_month, end_month, position, created_at)
      values (
        coalesce(mid, gen_random_uuid()),
        uid,
        sid,
        r ->> 'name',
        r ->> 'start_month',
        r ->> 'end_month',
        coalesce((r ->> 'position')::integer, 0),
        coalesce((r ->> 'created_at')::timestamptz, now())
      )
      returning id into mid;
    end if;
    kept := kept || mid;
    keys := keys || jsonb_build_object(coalesce(r ->> 'key', mid::text), mid);
  end loop;

  delete from public.share_members where share_id = sid and user_id = uid and not (id = any (kept));

  delete from public.share_amounts a
   using public.share_members m
   where a.member_id = m.id and m.share_id = sid and m.user_id = uid;
  for r in select value from jsonb_array_elements(coalesce(p_amounts, '[]'::jsonb)) loop
    insert into public.share_amounts (user_id, member_id, from_month, amount)
    values (uid, (keys ->> (r ->> 'member'))::uuid, r ->> 'from_month', (r ->> 'amount')::bigint);
  end loop;

  return sid;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Restore (§11), with shares (backups from 0.11.0, schemaVersion 6). Replaces everything of the signed-in account
-- in one transaction; rows get new ids and keep their references through id maps. Older backups pass NULL for the
-- shares and restore as before.
create function public.replace_all_data(
  p_categories jsonb,
  p_transactions jsonb,
  p_wallets jsonb,
  p_moves jsonb,
  p_shares jsonb,
  p_share_members jsonb,
  p_share_amounts jsonb
)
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
  shrs    jsonb := '{}'::jsonb;
  mems    jsonb := '{}'::jsonb;
  main_id uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.moves where user_id = uid;
  delete from public.transactions where user_id = uid;
  delete from public.shares where user_id = uid;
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

  for r in select value from jsonb_array_elements(coalesce(p_shares, '[]'::jsonb)) loop
    insert into public.shares (user_id, name, logo, billing_day, price, slots, wallet_id, category_id, ended_at, created_at)
    values (
      uid,
      r ->> 'name',
      r ->> 'logo',
      (r ->> 'billing_day')::smallint,
      (r ->> 'price')::bigint,
      (r ->> 'slots')::smallint,
      (wals ->> (r ->> 'wallet_id'))::uuid,
      (cats ->> (r ->> 'category_id'))::uuid,
      (r ->> 'ended_at')::timestamptz,
      coalesce((r ->> 'created_at')::timestamptz, now())
    )
    returning id into new_id;
    if r ->> 'id' is not null then
      shrs := shrs || jsonb_build_object(r ->> 'id', new_id);
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_share_members, '[]'::jsonb)) loop
    insert into public.share_members (user_id, share_id, name, start_month, end_month, position, created_at)
    values (
      uid,
      (shrs ->> (r ->> 'share_id'))::uuid,
      r ->> 'name',
      r ->> 'start_month',
      r ->> 'end_month',
      coalesce((r ->> 'position')::integer, 0),
      coalesce((r ->> 'created_at')::timestamptz, now())
    )
    returning id into new_id;
    if r ->> 'id' is not null then
      mems := mems || jsonb_build_object(r ->> 'id', new_id);
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_share_amounts, '[]'::jsonb)) loop
    insert into public.share_amounts (user_id, member_id, from_month, amount)
    values (uid, (mems ->> (r ->> 'member_id'))::uuid, r ->> 'from_month', (r ->> 'amount')::bigint);
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_transactions, '[]'::jsonb)) loop
    insert into public.transactions (
      user_id, kind, amount, currency, category_id, wallet_id, note, occurred_at, created_at, updated_at, share_member_id, share_months
    )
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
      coalesce((r ->> 'updated_at')::timestamptz, (r ->> 'created_at')::timestamptz, now()),
      (mems ->> (r ->> 'share_member_id'))::uuid,
      case when mems ? coalesce(r ->> 'share_member_id', '') then (r ->> 'share_months')::smallint end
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

-- The 0.7.0 restore, still called by older apps: now also clears the shares, so it stays "replace all".
create or replace function public.replace_all_data(p_categories jsonb, p_transactions jsonb, p_wallets jsonb, p_moves jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select public.replace_all_data(p_categories, p_transactions, p_wallets, p_moves, null::jsonb, null::jsonb, null::jsonb);
$$;

revoke all on function public.put_share(jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.put_share(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb) to authenticated;
