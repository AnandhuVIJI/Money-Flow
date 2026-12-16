-- MoneyFlow Security Hardening Migration
-- Enforces strict per-operation RLS, user_id immutability, cross-table ownership integrity,
-- private receipt storage isolation, and hardened SECURITY DEFINER functions.

-- 1. Lock down schema privileges: anon has zero direct table access
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- 2. Harden search_path on set_updated_at()
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 3. Drop legacy combined FOR ALL policies and replace with strict per-operation policies
do $$
declare
  t text;
  tables text[] := array[
    'accounts',
    'transactions',
    'categories',
    'budgets',
    'savings_goals',
    'savings_contributions',
    'recurring_payments',
    'payment_methods',
    'spending_settings',
    'spending_alerts',
    'daily_spending_summaries',
    'account_reservations',
    'notifications'
  ];
begin
  -- Profiles policies
  execute 'alter table public.profiles enable row level security';
  execute 'alter table public.profiles force row level security';
  execute 'drop policy if exists "Users manage own profile" on public.profiles';
  execute 'drop policy if exists "profiles_select_own" on public.profiles';
  execute 'drop policy if exists "profiles_insert_own" on public.profiles';
  execute 'drop policy if exists "profiles_update_own" on public.profiles';
  execute 'drop policy if exists "profiles_delete_own" on public.profiles';

  execute 'create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id)';
  execute 'create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (auth.uid() = id)';
  execute 'create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id)';
  execute 'create policy "profiles_delete_own" on public.profiles for delete to authenticated using (auth.uid() = id)';

  -- Drop old FOR ALL policies if present
  execute 'drop policy if exists "Users manage own accounts" on public.accounts';
  execute 'drop policy if exists "Users manage own payment methods" on public.payment_methods';
  execute 'drop policy if exists "Users manage own categories" on public.categories';
  execute 'drop policy if exists "Users manage own recurring payments" on public.recurring_payments';
  execute 'drop policy if exists "Users manage own transactions" on public.transactions';
  execute 'drop policy if exists "Users manage own budgets" on public.budgets';
  execute 'drop policy if exists "Users manage own savings goals" on public.savings_goals';
  execute 'drop policy if exists "Users manage own savings contributions" on public.savings_contributions';
  execute 'drop policy if exists "Users manage own notifications" on public.notifications';
  execute 'drop policy if exists "Users manage own spending settings" on public.spending_settings';
  execute 'drop policy if exists "Users manage own spending alerts" on public.spending_alerts';
  execute 'drop policy if exists "Users manage own daily spending summaries" on public.daily_spending_summaries';
  execute 'drop policy if exists "Users manage own account reservations" on public.account_reservations';

  foreach t in array tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);

    execute format('drop policy if exists "%s_select_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_insert_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_update_own" on public.%I', t, t);
    execute format('drop policy if exists "%s_delete_own" on public.%I', t, t);

    execute format(
      'create policy "%s_select_own" on public.%I for select to authenticated using (auth.uid() = user_id)',
      t, t
    );
    execute format(
      'create policy "%s_insert_own" on public.%I for insert to authenticated with check (auth.uid() = user_id)',
      t, t
    );
    execute format(
      'create policy "%s_update_own" on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t, t
    );
    execute format(
      'create policy "%s_delete_own" on public.%I for delete to authenticated using (auth.uid() = user_id)',
      t, t
    );
  end loop;
end;
$$;

-- 4. Prevent user_id spoofing on INSERT and ownership transfer on UPDATE
create or replace function public.enforce_user_id_integrity()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      if new.user_id is not null and new.user_id <> auth.uid() then
        raise exception 'Cannot create records for another user' using errcode = '42501';
      end if;
      new.user_id := auth.uid();
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Changing record ownership is forbidden' using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

do $$
declare
  t text;
  tables text[] := array[
    'accounts',
    'transactions',
    'categories',
    'budgets',
    'savings_goals',
    'savings_contributions',
    'recurring_payments',
    'payment_methods',
    'spending_settings',
    'spending_alerts',
    'daily_spending_summaries',
    'account_reservations',
    'notifications'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists trg_%s_user_integrity on public.%I', t, t);
    execute format(
      'create trigger trg_%s_user_integrity before insert or update on public.%I for each row execute function public.enforce_user_id_integrity()',
      t, t
    );
  end loop;
end;
$$;

-- 5. Cross-table foreign ownership validation triggers (prevents IDOR via foreign UUIDs)
create or replace function public.validate_transaction_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.accounts where id = new.account_id and user_id = new.user_id
  ) then
    raise exception 'Source account does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.to_account_id is not null and not exists (
    select 1 from public.accounts where id = new.to_account_id and user_id = new.user_id
  ) then
    raise exception 'Destination account does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.category_id is not null and not exists (
    select 1 from public.categories where id = new.category_id and user_id = new.user_id
  ) then
    raise exception 'Category does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.payment_method_id is not null and not exists (
    select 1 from public.payment_methods where id = new.payment_method_id and user_id = new.user_id
  ) then
    raise exception 'Payment method does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.recurring_payment_id is not null and not exists (
    select 1 from public.recurring_payments where id = new.recurring_payment_id and user_id = new.user_id
  ) then
    raise exception 'Recurring payment does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.receipt_path is not null then
    if new.receipt_path like '%..%' or not (new.receipt_path like (new.user_id::text || '/%')) then
      raise exception 'Invalid or unauthorized receipt storage path' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_transaction_ownership on public.transactions;
create trigger trg_validate_transaction_ownership
  before insert or update on public.transactions
  for each row execute function public.validate_transaction_ownership();

create or replace function public.validate_budget_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories where id = new.category_id and user_id = new.user_id
  ) then
    raise exception 'Budget category does not belong to authenticated user' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_budget_ownership on public.budgets;
create trigger trg_validate_budget_ownership
  before insert or update on public.budgets
  for each row execute function public.validate_budget_ownership();

create or replace function public.validate_savings_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'savings_goals' then
    if new.linked_account_id is not null and not exists (
      select 1 from public.accounts where id = new.linked_account_id and user_id = new.user_id
    ) then
      raise exception 'Linked account does not belong to authenticated user' using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_table_name = 'savings_contributions' then
    if not exists (
      select 1 from public.savings_goals where id = new.goal_id and user_id = new.user_id
    ) then
      raise exception 'Savings goal does not belong to authenticated user' using errcode = '42501';
    end if;

    if new.source_account_id is not null and not exists (
      select 1 from public.accounts where id = new.source_account_id and user_id = new.user_id
    ) then
      raise exception 'Source account does not belong to authenticated user' using errcode = '42501';
    end if;

    if new.destination_account_id is not null and not exists (
      select 1 from public.accounts where id = new.destination_account_id and user_id = new.user_id
    ) then
      raise exception 'Destination account does not belong to authenticated user' using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_savings_goal_ownership on public.savings_goals;
create trigger trg_validate_savings_goal_ownership
  before insert or update on public.savings_goals
  for each row execute function public.validate_savings_ownership();

drop trigger if exists trg_validate_savings_contrib_ownership on public.savings_contributions;
create trigger trg_validate_savings_contrib_ownership
  before insert or update on public.savings_contributions
  for each row execute function public.validate_savings_ownership();

create or replace function public.validate_aux_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acc_id uuid;
begin
  if tg_table_name = 'recurring_payments' then
    if new.account_id is not null and not exists (
      select 1 from public.accounts where id = new.account_id and user_id = new.user_id
    ) then
      raise exception 'Bill account does not belong to authenticated user' using errcode = '42501';
    end if;
  elsif tg_table_name = 'payment_methods' then
    if new.linked_account_id is not null and not exists (
      select 1 from public.accounts where id = new.linked_account_id and user_id = new.user_id
    ) then
      raise exception 'Linked account does not belong to authenticated user' using errcode = '42501';
    end if;
  elsif tg_table_name = 'account_reservations' then
    if not exists (
      select 1 from public.accounts where id = new.account_id and user_id = new.user_id
    ) then
      raise exception 'Reservation account does not belong to authenticated user' using errcode = '42501';
    end if;
    if new.recurring_payment_id is not null and not exists (
      select 1 from public.recurring_payments where id = new.recurring_payment_id and user_id = new.user_id
    ) then
      raise exception 'Reservation bill does not belong to authenticated user' using errcode = '42501';
    end if;
  elsif tg_table_name = 'spending_settings' then
    if coalesce(array_length(new.included_account_ids, 1), 0) > 0 then
      foreach v_acc_id in array new.included_account_ids loop
        if not exists (
          select 1 from public.accounts where id = v_acc_id and user_id = new.user_id
        ) then
          raise exception 'Included account does not belong to authenticated user' using errcode = '42501';
        end if;
      end loop;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_recurring_ownership on public.recurring_payments;
create trigger trg_validate_recurring_ownership
  before insert or update on public.recurring_payments
  for each row execute function public.validate_aux_ownership();

drop trigger if exists trg_validate_pm_ownership on public.payment_methods;
create trigger trg_validate_pm_ownership
  before insert or update on public.payment_methods
  for each row execute function public.validate_aux_ownership();

drop trigger if exists trg_validate_reservation_ownership on public.account_reservations;
create trigger trg_validate_reservation_ownership
  before insert or update on public.account_reservations
  for each row execute function public.validate_aux_ownership();

drop trigger if exists trg_validate_settings_ownership on public.spending_settings;
create trigger trg_validate_settings_ownership
  before insert or update on public.spending_settings
  for each row execute function public.validate_aux_ownership();

-- 6. Harden balance reconciliation RPC (includes savings contributions & restricts execute)
create or replace function public.reconcile_user_account_balances()
returns void
language plpgsql
security definer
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

revoke all on function public.reconcile_user_account_balances() from public;
revoke all on function public.reconcile_user_account_balances() from anon;
grant execute on function public.reconcile_user_account_balances() to authenticated;

-- 7. Harden private storage bucket & per-operation storage.objects policies
update storage.buckets
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
where id = 'receipts';

drop policy if exists "Users upload own receipts" on storage.objects;
drop policy if exists "Users view own receipts" on storage.objects;
drop policy if exists "Users delete own receipts" on storage.objects;
drop policy if exists "Users update own receipts" on storage.objects;

create policy "Users upload own receipts" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and name not like '%..%'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users view own receipts" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and name not like '%..%'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users update own receipts" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'receipts'
    and name not like '%..%'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'receipts'
    and name not like '%..%'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users delete own receipts" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and name not like '%..%'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
