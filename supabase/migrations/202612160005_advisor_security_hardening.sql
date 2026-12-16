-- Move internal SECURITY DEFINER trigger functions out of exposed `public` schema
-- into private `internal` schema, convert reconcile_user_account_balances to SECURITY INVOKER,
-- and add covering indexes for foreign keys.

create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;

-- Move trigger functions into non-exposed internal schema
alter function public.handle_new_user() set schema internal;
alter function public.sync_account_balances_on_transaction() set schema internal;
alter function public.sync_savings_on_contribution() set schema internal;
alter function public.validate_transaction_ownership() set schema internal;
alter function public.validate_budget_ownership() set schema internal;
alter function public.validate_savings_ownership() set schema internal;
alter function public.validate_aux_ownership() set schema internal;

revoke all on all functions in schema internal from public, anon, authenticated;

-- Convert user-facing balance reconciliation RPC to SECURITY INVOKER (respects RLS directly)
create or replace function public.reconcile_user_account_balances()
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  update public.accounts a
  set current_balance = a.opening_balance
    + coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'income' and t.account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'expense' and t.account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'transfer' and t.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'transfer' and t.to_account_id = a.id), 0)
    - coalesce((select sum(c.amount) from public.savings_contributions c where c.user_id = v_uid and c.source_account_id = a.id and c.destination_account_id is not null and c.source_account_id <> c.destination_account_id), 0)
    + coalesce((select sum(c.amount) from public.savings_contributions c where c.user_id = v_uid and c.destination_account_id = a.id and c.source_account_id is not null and c.source_account_id <> c.destination_account_id), 0)
  where a.user_id = v_uid;
end;
$$;

revoke all on function public.reconcile_user_account_balances() from public, anon;
grant execute on function public.reconcile_user_account_balances() to authenticated;

-- Covering indexes for foreign keys
create index if not exists idx_account_reservations_account_id on public.account_reservations(account_id);
create index if not exists idx_account_reservations_recurring_id on public.account_reservations(recurring_payment_id);
create index if not exists idx_budgets_category_id on public.budgets(category_id);
create index if not exists idx_payment_methods_linked_account_id on public.payment_methods(linked_account_id);
create index if not exists idx_recurring_payments_account_id on public.recurring_payments(account_id);
create index if not exists idx_savings_contributions_user_id on public.savings_contributions(user_id);
create index if not exists idx_savings_contributions_src_acc on public.savings_contributions(source_account_id);
create index if not exists idx_savings_contributions_dst_acc on public.savings_contributions(destination_account_id);
create index if not exists idx_savings_goals_linked_account_id on public.savings_goals(linked_account_id);
create index if not exists idx_transactions_category_id on public.transactions(category_id);
create index if not exists idx_transactions_payment_method_id on public.transactions(payment_method_id);
create index if not exists idx_transactions_recurring_payment_id on public.transactions(recurring_payment_id);
create index if not exists idx_transactions_to_account_id on public.transactions(to_account_id);
