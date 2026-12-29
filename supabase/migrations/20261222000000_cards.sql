-- TangTu 0.15.0: credit cards (docs/SPEC.md §3, §4 "Kartu kredit", §11; docs/PLAN-0.15.0.md).
-- Append-only: once this file has shipped it is never edited; a change is a new migration.
--
-- A CARD is a wallet of another kind (`wallets.kind` = 'card', set when it is made, never changed, never the main
-- wallet). Its balance may go below zero: what it owes. It has a statement day, the days until the statement is due,
-- an optional limit and the debt already on it when it was added (`opening_debt`, "utang lama"). Spending on it is an
-- ordinary expense on the card; paying it is a move into it; there is no move out of a card (no cash advance).
--
-- A REFUND is an expense marked `refund`: it counts as minus in spending and as plus in the balance.
-- The OLD DEBT is paid by expenses from another wallet that name the card (`old_debt_card_id`): the purchases behind
-- it were never recorded, so paying it is spending (the owner's old "Kartu kredit" category).
-- A BILL ON A CARD is recorded by itself: `record_bill_dues` adds the due days not recorded yet, in one call that
-- locks the bill, skips days up to its `recorded_through` day and leans on a unique index (bill, due day), so two
-- devices never record a day twice and a day deleted by hand never comes back.
-- An INSTALLMENT is a monthly card bill with a price and a number of months (each month's part is spending).
-- A MATCHED STATEMENT (`card_statements`) keeps the total printed by the bank for one statement day.
--
-- Apps from before 0.15.0 keep working: every new column has a default, the 8- and 7-argument restores still exist
-- (they restore no cards), and `wallet_balances()` keeps its shape.

-- ---------------------------------------------------------------------------------------------------------
-- Stop early, and say why, if two payments already name the same bill and due day (the unique index below needs
-- there to be none; 0.14.x could make one only by paying the same day twice on two devices at once).
do $$
begin
  if exists (
    select 1 from public.transactions
     where bill_id is not null
     group by bill_id, bill_due
    having count(*) > 1
  ) then
    raise exception 'Two transactions pay the same bill and due day. Delete one of each pair in TangTu (Tagihan), then run this migration again.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
alter table public.wallets
  add column kind           text     not null default 'wallet' check (kind in ('wallet', 'card')),
  -- 1–31; in a shorter month the statement is printed on its last day.
  add column statement_day  smallint check (statement_day between 1 and 31),
  -- Days from the statement to the due date (the owner's bank: 16).
  add column due_after_days smallint check (due_after_days between 1 and 60),
  add column card_limit     bigint   check (card_limit is null or (card_limit > 0 and card_limit <= 999999999999999)),
  -- What the card owed when it was added; paid by expenses that name the card (below).
  add column opening_debt   bigint   not null default 0 check (opening_debt >= 0 and opening_debt <= 999999999999999),
  add constraint wallets_card_fields check (
    case when kind = 'card'
      then statement_day is not null and due_after_days is not null and not is_main and start_balance = 0
      else statement_day is null and due_after_days is null and card_limit is null and opening_debt = 0
    end
  ),
  -- The target of the foreign keys that need a wallet of one kind.
  add constraint wallets_id_user_kind unique (id, user_id, kind);

-- The kind is chosen once.
create function public.wallets_keep_kind()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'a wallet''s kind can''t change' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger wallets_keep_kind
  before update of kind on public.wallets
  for each row execute function public.wallets_keep_kind();

-- No move out of a card (no cash advance): a move's source is an ordinary wallet.
alter table public.moves
  add column from_wallet_kind text not null default 'wallet' check (from_wallet_kind = 'wallet'),
  add constraint moves_from_kind_fkey foreign key (from_wallet_id, user_id, from_wallet_kind)
    references public.wallets (id, user_id, kind) on delete restrict;

-- ---------------------------------------------------------------------------------------------------------
alter table public.transactions
  add column refund boolean not null default false,
  add column old_debt_card_id uuid,
  add column old_debt_card_kind text not null default 'card' check (old_debt_card_kind = 'card'),
  add constraint transactions_refund_check check (not refund or kind = 'EXPENSE'),
  add constraint transactions_old_debt_check check (
    old_debt_card_id is null or (kind = 'EXPENSE' and not refund and bill_id is null and wallet_id <> old_debt_card_id)
  ),
  add constraint transactions_old_debt_fkey foreign key (old_debt_card_id, user_id, old_debt_card_kind)
    references public.wallets (id, user_id, kind) on delete restrict;
create index transactions_user_old_debt on public.transactions (user_id, old_debt_card_id) where old_debt_card_id is not null;

-- One payment per bill and due day (checked above).
create unique index transactions_bill_due on public.transactions (bill_id, bill_due) where bill_id is not null;

-- ---------------------------------------------------------------------------------------------------------
alter table public.bills
  -- An installment: the price and the number of months; `amount` is a month's part (the app puts the remainder of
  -- the division on the first part, src/utils/creditCard.ts `installmentParts`).
  add column installment_total  bigint   check (installment_total is null or (installment_total > 0 and installment_total <= 999999999999999)),
  add column installment_months smallint check (installment_months is null or installment_months between 2 and 120),
  -- A card bill's due days up to this day are recorded (or were skipped on purpose): never recorded again.
  add column recorded_through   date,
  add constraint bills_installment_check check (
    (installment_total is null) = (installment_months is null)
    and (installment_total is null or (
      share_id is null and frequency = 'monthly' and installment_total >= installment_months
    ))
  );

-- ---------------------------------------------------------------------------------------------------------
create table public.card_statements (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  wallet_id   uuid        not null,
  wallet_kind text        not null default 'card' check (wallet_kind = 'card'),
  -- The statement day it is for.
  closes      date        not null,
  -- The total the bank printed (below zero when the card held money).
  printed     bigint      not null check (abs(printed) <= 999999999999999),
  created_at  timestamptz not null default now(),
  unique (wallet_id, closes),
  constraint card_statements_wallet_fkey foreign key (wallet_id, user_id, wallet_kind)
    references public.wallets (id, user_id, kind) on delete cascade
);
create index card_statements_user on public.card_statements (user_id, wallet_id, closes desc);

alter table public.card_statements enable row level security;
revoke all on table public.card_statements from anon, authenticated;
grant select, insert, update, delete on table public.card_statements to authenticated;
create policy "own card statements: read" on public.card_statements for select to authenticated using ((select auth.uid()) = user_id);
create policy "own card statements: add" on public.card_statements for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own card statements: change" on public.card_statements for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own card statements: delete" on public.card_statements for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------------------
-- Records a card bill's due days, once each (§4 "Kartu kredit").
--   p_dues: [{ due: 'YYYY-MM-DD', amount, occurred_at, note }] — the days the app worked out (src/utils/bills.ts)
--   p_through: the bill is recorded through this day afterwards (today)
-- Days up to the bill's `recorded_through` are skipped; a day already paid is skipped (the unique index). Returns
-- the new transactions' ids, for the toast's Undo.
create function public.record_bill_dues(p_bill uuid, p_dues jsonb, p_through date)
returns setof uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  b    public.bills%rowtype;
  r    jsonb;
  tid  uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- One device at a time per bill: the second waits here, then sees the first one's cursor.
  select * into b from public.bills where id = p_bill and user_id = uid for update;
  if not found then
    raise exception 'bill not found' using errcode = 'P0002';
  end if;
  if b.category_id is null
     or not exists (select 1 from public.wallets w where w.id = b.wallet_id and w.kind = 'card') then
    raise exception 'only a bill on a card, with a category, is recorded by itself' using errcode = '23514';
  end if;

  for r in select value from jsonb_array_elements(coalesce(p_dues, '[]'::jsonb)) loop
    if b.recorded_through is null or (r ->> 'due')::date > b.recorded_through then
      insert into public.transactions (user_id, kind, amount, currency, category_id, wallet_id, note, occurred_at, bill_id, bill_due)
      values (
        uid, 'EXPENSE', (r ->> 'amount')::bigint, 'IDR', b.category_id, b.wallet_id,
        coalesce(r ->> 'note', ''), (r ->> 'occurred_at')::timestamptz, b.id, (r ->> 'due')::date
      )
      on conflict (bill_id, bill_due) where bill_id is not null do nothing
      returning id into tid;
      if tid is not null then
        return next tid;
        tid := null;
      end if;
    end if;
  end loop;

  update public.bills
     set recorded_through = greatest(coalesce(recorded_through, p_through), p_through)
   where id = b.id;
  return;
end;
$$;

-- Matches a card's statement (B1): keeps the printed total and, in the same transaction, records the money
-- difference (an expense, or a refund when the bank says less) on the card. p_money NULL = nothing to record.
--   p_money: { amount, refund, category_id, occurred_at, note }
-- Returns the transaction's id (NULL when none), for Undo.
create function public.match_card_statement(p_wallet uuid, p_closes date, p_printed bigint, p_money jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tid uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.card_statements (user_id, wallet_id, closes, printed)
  values (uid, p_wallet, p_closes, p_printed)
  on conflict (wallet_id, closes) do update set printed = excluded.printed;

  if p_money is not null and jsonb_typeof(p_money) <> 'null' then
    insert into public.transactions (user_id, kind, amount, currency, category_id, wallet_id, note, occurred_at, refund)
    values (
      uid, 'EXPENSE', (p_money ->> 'amount')::bigint, 'IDR', (p_money ->> 'category_id')::uuid, p_wallet,
      coalesce(p_money ->> 'note', ''), (p_money ->> 'occurred_at')::timestamptz, coalesce((p_money ->> 'refund')::boolean, false)
    )
    returning id into tid;
  end if;
  return tid;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Balances (§3): a refund adds to the balance; a card's may be below zero. The old debt isn't in a card's balance
-- (the app adds what is left of it to what the card owes).
create or replace function public.wallet_balances()
returns table (wallet_id uuid, balance bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select w.id,
         (w.start_balance
          + coalesce((select sum(case when t.kind = 'INCOME' or t.refund then t.amount else -t.amount end)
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

-- Everything the account holds stays exact (§3): the old debt counts too.
create or replace function public.account_money_total()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select (
      coalesce((select sum(t.amount) from public.transactions t where t.user_id = (select auth.uid())), 0)
    + coalesce((select sum(m.amount) from public.moves m where m.user_id = (select auth.uid())), 0)
    + coalesce((select sum(w.start_balance + w.opening_debt) from public.wallets w where w.user_id = (select auth.uid())), 0)
  )::text;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Restore (§11), with cards (backups from 0.15.0, schemaVersion 8). As the 0.14.0 one, plus: the wallets' card
-- fields, the transactions' refund and old-debt card, the bills' installment and recorded-through day, and the
-- matched statements. Older backups have none of them and restore as before.
create function public.replace_all_data(
  p_categories jsonb,
  p_transactions jsonb,
  p_wallets jsonb,
  p_moves jsonb,
  p_shares jsonb,
  p_share_members jsonb,
  p_share_amounts jsonb,
  p_bills jsonb,
  p_card_statements jsonb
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
  is_card boolean;
  as_main boolean;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.card_statements where user_id = uid;
  delete from public.moves where user_id = uid;
  delete from public.transactions where user_id = uid;
  delete from public.bills where user_id = uid;
  delete from public.shares where user_id = uid;
  delete from public.categories where user_id = uid;
  delete from public.wallets where user_id = uid;
  delete from public.activity where user_id = uid;

  for r in select value from jsonb_array_elements(coalesce(p_wallets, '[]'::jsonb)) loop
    is_card := coalesce(r ->> 'kind', 'wallet') = 'card';
    as_main := not is_card and coalesce((r ->> 'is_main')::boolean, false) and main_id is null;
    insert into public.wallets (
      user_id, name, is_main, icon, tint, position, start_balance, balance_since, archived_at, created_at,
      kind, statement_day, due_after_days, card_limit, opening_debt
    )
    values (
      uid,
      r ->> 'name',
      as_main,
      coalesce(r ->> 'icon', 'wallet'),
      coalesce(r ->> 'tint', 'sky'),
      coalesce((r ->> 'position')::integer, 0),
      case when is_card then 0 else coalesce((r ->> 'start_balance')::bigint, 0) end,
      (r ->> 'balance_since')::timestamptz,
      case when as_main then null else (r ->> 'archived_at')::timestamptz end,
      coalesce((r ->> 'created_at')::timestamptz, now()),
      case when is_card then 'card' else 'wallet' end,
      case when is_card then (r ->> 'statement_day')::smallint end,
      case when is_card then (r ->> 'due_after_days')::smallint end,
      case when is_card then (r ->> 'card_limit')::bigint end,
      case when is_card then coalesce((r ->> 'opening_debt')::bigint, 0) else 0 end
    )
    returning id into new_id;
    if as_main then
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
    insert into public.bills (
      user_id, share_id, name, logo, amount, frequency, first_due, wallet_id, category_id, ended_at, created_at,
      installment_total, installment_months, recorded_through
    )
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
      coalesce((r ->> 'created_at')::timestamptz, now()),
      (r ->> 'installment_total')::bigint,
      (r ->> 'installment_months')::smallint,
      (r ->> 'recorded_through')::date
    )
    returning id into new_id;
    if r ->> 'id' is not null then
      bls := bls || jsonb_build_object(r ->> 'id', new_id);
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_transactions, '[]'::jsonb)) loop
    insert into public.transactions (
      user_id, kind, amount, currency, category_id, wallet_id, note, occurred_at, created_at, updated_at, share_member_id, share_months,
      bill_id, bill_due, refund, old_debt_card_id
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
      case when bls ? coalesce(r ->> 'bill_id', '') then (r ->> 'bill_due')::date end,
      coalesce((r ->> 'refund')::boolean, false),
      (wals ->> (r ->> 'old_debt_card_id'))::uuid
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

  for r in select value from jsonb_array_elements(coalesce(p_card_statements, '[]'::jsonb)) loop
    insert into public.card_statements (user_id, wallet_id, closes, printed, created_at)
    values (
      uid,
      (wals ->> (r ->> 'wallet_id'))::uuid,
      (r ->> 'closes')::date,
      (r ->> 'printed')::bigint,
      coalesce((r ->> 'created_at')::timestamptz, now())
    );
  end loop;
end;
$$;

-- The 0.14.0 restore, still called by 0.14.x: now also clears the matched statements (it restores no cards).
create or replace function public.replace_all_data(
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
language sql
security invoker
set search_path = ''
as $$
  select public.replace_all_data(p_categories, p_transactions, p_wallets, p_moves, p_shares, p_share_members, p_share_amounts, p_bills, null::jsonb);
$$;

revoke all on function public.wallets_keep_kind() from public, anon;
revoke all on function public.record_bill_dues(uuid, jsonb, date) from public, anon;
revoke all on function public.match_card_statement(uuid, date, bigint, jsonb) from public, anon;
revoke all on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.record_bill_dues(uuid, jsonb, date) to authenticated;
grant execute on function public.match_card_statement(uuid, date, bigint, jsonb) to authenticated;
grant execute on function public.replace_all_data(jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
