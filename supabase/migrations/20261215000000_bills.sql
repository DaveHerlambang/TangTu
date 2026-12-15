-- TangTu 0.14.0: bills, the "Tagihan" calendar (docs/SPEC.md §3, §4, §11).
-- Append-only: once this file has shipped it is never edited; a change is a new migration.
--
-- A BILL is money the owner pays again and again: a name, an optional service logo key, an amount in rupiah, how
-- often (weekly, every two weeks, monthly, yearly) and the first day it is due; every later due day is worked out
-- from that one (a monthly bill on the 31st falls on a shorter month's last day). The wallet and expense category a
-- payment comes from are optional: the app asks when they're missing and remembers the choice.
--
-- A shared subscription can be shown as a bill too ("Patungan" → "Show in Bills"): such a bill keeps only
-- `share_id`, its first due day, the wallet and the category; its name, logo, price, billing day and end come from
-- the share, so the two never disagree.
--
-- A payment is an ordinary expense transaction that names the bill and the due day it pays (`transactions.bill_id`,
-- `bill_due`). Deleting that transaction opens the day again; Undo puts it back with the same columns. A bill with
-- payments is ended rather than deleted, so the history keeps pointing at it.
--
-- Apps from before 0.14.0 keep working: the new transaction columns are optional, `put_share` with three arguments
-- leaves the bill alone, and the older restores still exist and now also clear the bills ("replace everything").

-- ---------------------------------------------------------------------------------------------------------
create table public.bills (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  -- A shared subscription shown as a bill; then name, logo, amount and frequency stay NULL (they come from it).
  share_id      uuid        unique,
  name          text        check (name is null or (length(btrim(name)) > 0 and length(name) <= 60)),
  -- A key of src/brands/logos.ts, or NULL for the name's first letter. A key the app doesn't know shows the letter.
  logo          text        check (logo is null or length(logo) between 1 and 40),
  -- Rupiah, whole, up to 15 digits like every amount (§3).
  amount        bigint      check (amount is null or (amount > 0 and amount <= 999999999999999)),
  frequency     text        check (frequency is null or frequency in ('weekly', 'biweekly', 'monthly', 'yearly')),
  -- The first day it is due (a calendar day, the user's own). Weekly and every-two-weeks bills repeat from it; a
  -- monthly one on its day of the month, a yearly one on its day of the year.
  first_due     date        not null,
  -- Where a payment comes from. NULL (not chosen yet, or deleted): the app asks.
  wallet_id     uuid,
  category_id   uuid,
  -- Only an expense category can be the target (the foreign key below matches on kind).
  category_kind text        not null default 'EXPENSE' check (category_kind = 'EXPENSE'),
  -- Set when the bill ended: nothing is due after that day. A share's bill ends with the share.
  ended_at      timestamptz,
  created_at    timestamptz not null default now(),
  unique (id, user_id),
  constraint bills_own_or_share check (
    case when share_id is null
      then name is not null and amount is not null and frequency is not null
      else name is null and logo is null and amount is null and frequency is null and ended_at is null
    end
  ),
  constraint bills_share_fkey foreign key (share_id, user_id)
    references public.shares (id, user_id) on delete cascade,
  constraint bills_wallet_fkey foreign key (wallet_id, user_id)
    references public.wallets (id, user_id) on delete set null (wallet_id),
  constraint bills_category_fkey foreign key (category_id, user_id, category_kind)
    references public.categories (id, user_id, kind) on delete set null (category_id)
);
create index bills_user on public.bills (user_id, created_at);

-- ---------------------------------------------------------------------------------------------------------
-- A payment: an expense transaction that pays the bill due on `bill_due`.
alter table public.transactions
  add column bill_id uuid,
  add column bill_due date,
  add constraint transactions_bill_check check (bill_id is null or (kind = 'EXPENSE' and bill_due is not null)),
  add constraint transactions_bill_fkey foreign key (bill_id, user_id)
    references public.bills (id, user_id) on delete set null (bill_id);
create index transactions_user_bill on public.transactions (user_id, bill_id) where bill_id is not null;

-- ---------------------------------------------------------------------------------------------------------
-- Row level security, as for every table (§3).
alter table public.bills enable row level security;

revoke all on table public.bills from anon, authenticated;
grant select, insert, update, delete on table public.bills to authenticated;

create policy "own bills: read" on public.bills for select to authenticated using ((select auth.uid()) = user_id);
create policy "own bills: add" on public.bills for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own bills: change" on public.bills for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own bills: delete" on public.bills for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------------------
-- Saves a share as a whole and, in the same transaction, whether it shows as a bill (§5: nothing is half-saved).
--   p_bill: NULL — not a bill (its bill, if any, is removed; its payments stay as ordinary expenses)
--           { id?, first_due, wallet_id, category_id, created_at? } — a bill (made, or changed when it exists)
-- The editor's save and its Undo use it, and so does Undo after a delete. Returns the share's id.
create function public.put_share(p_share jsonb, p_members jsonb, p_amounts jsonb, p_bill jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  sid uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  sid := public.put_share(p_share, p_members, p_amounts);

  if p_bill is null or jsonb_typeof(p_bill) = 'null' then
    delete from public.bills where share_id = sid and user_id = uid;
  else
    update public.bills
       set first_due = coalesce((p_bill ->> 'first_due')::date, first_due),
           wallet_id = (p_bill ->> 'wallet_id')::uuid,
           category_id = (p_bill ->> 'category_id')::uuid
     where share_id = sid and user_id = uid;
    if not found then
      insert into public.bills (id, user_id, share_id, first_due, wallet_id, category_id, created_at)
      values (
        coalesce((p_bill ->> 'id')::uuid, gen_random_uuid()),
        uid,
        sid,
        (p_bill ->> 'first_due')::date,
        (p_bill ->> 'wallet_id')::uuid,
        (p_bill ->> 'category_id')::uuid,
        coalesce((p_bill ->> 'created_at')::timestamptz, now())
      );
    end if;
  end if;

  return sid;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Restore (§11), with bills (backups from 0.14.0, schemaVersion 7). Replaces everything of the signed-in account
-- in one transaction; rows get new ids and keep their references through id maps. Older backups pass NULL for the
-- bills and restore as before.
create function public.replace_all_data(
  p_categories jsonb,
  p_transactions jsonb,
  p_wallets jsonb,
  p_moves jsonb,
  p_shares jsonb,
  p_share_members jsonb,
  p_share_amounts jsonb,
  p_bills jsonb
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
  bls     jsonb := '{}'::jsonb;
  main_id uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.moves where user_id = uid;
  delete from public.transactions where user_id = uid;
  delete from public.bills where user_id = uid;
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

  for r in select value from jsonb_array_elements(coalesce(p_bills, '[]'::jsonb)) loop
    insert into public.bills (user_id, share_id, name, logo, amount, frequency, first_due, wallet_id, category_id, ended_at, created_at)
    values (
      uid,
      (shrs ->> (r ->> 'share_id'))::uuid,
      r ->> 'name',
      r ->> 'logo',
      (r ->> 'amount')::bigint,
      r ->> 'frequency',
      (r ->> 'first_due')::date,
      (wals ->> (r ->> 'wallet_id'))::uuid,
      (cats ->> (r ->> 'category_id'))::uuid,
      (r ->> 'ended_at')::timestamptz,
      coalesce((r ->> 'created_at')::timestamptz, now())
    )
    returning id into new_id;
    if r ->> 'id' is not null then
      bls := bls || jsonb_build_object(r ->> 'id', new_id);
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_transactions, '[]'::jsonb)) loop
    insert into public.transactions (
      user_id, kind, amount, currency, category_id, wallet_id, note, occurred_at, created_at, updated_at, share_member_id, share_months,
      bill_id, bill_due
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
      case when mems ? coalesce(r ->> 'share_member_id', '') then (r ->> 'share_months')::smallint end,
      (bls ->> (r ->> 'bill_id'))::uuid,
      case when bls ? coalesce(r ->> 'bill_id', '') then (r ->> 'bill_due')::date end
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

-- The 0.11.0 restore, still called by 0.11.x–0.13.x: now also clears the bills, so it stays "replace all". (The
-- 0.7.0 four-argument one calls it, so it does too.)
create or replace function public.replace_all_data(
  p_categories jsonb,
  p_transactions jsonb,
  p_wallets jsonb,
  p_moves jsonb,
  p_shares jsonb,
  p_share_members jsonb,
  p_share_amounts jsonb
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select public.replace_all_data(p_categories, p_transactions, p_wallets, p_moves, p_shares, p_share_members, p_share_amounts, null::jsonb);
$$;

revoke all on function public.put_share(jsonb, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.put_share(jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
