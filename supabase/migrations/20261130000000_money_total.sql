-- TangTu 0.8.0: the account's money in total (docs/SPEC.md §3).
--
-- From 0.8.0 an amount may have 15 digits (999 trillion rupiah). The app adds money up in JavaScript numbers, which are
-- exact only up to 2^53 − 1 (9,007,199,254,740,991). So that no total, balance or chart can be off by a rupiah, the
-- app refuses a save that would take everything the account holds — every transaction, every move and every starting
-- balance — past that. This function gives it that sum, exactly, as text (a JSON number above 2^53 would already be
-- rounded on its way to the app).
--
-- Additive only: nothing existing changes, and an app older than 0.8.0 never calls it. Security invoker, so row level
-- security applies; the explicit user filter keeps it to the signed-in account either way.

create function public.account_money_total()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select (
      coalesce((select sum(t.amount) from public.transactions t where t.user_id = (select auth.uid())), 0)
    + coalesce((select sum(m.amount) from public.moves m where m.user_id = (select auth.uid())), 0)
    + coalesce((select sum(w.start_balance) from public.wallets w where w.user_id = (select auth.uid())), 0)
  )::text;
$$;

revoke all on function public.account_money_total() from public, anon;
grant execute on function public.account_money_total() to authenticated;
