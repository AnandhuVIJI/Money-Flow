-- MoneyFlow Database Triggers, Balance Reconciliation, Seeding & Receipt Storage Policies

-- Generic updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trg_accounts_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();
create trigger trg_transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();
create trigger trg_budgets_updated_at before update on public.budgets
  for each row execute function public.set_updated_at();
create trigger trg_savings_goals_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();
create trigger trg_recurring_payments_updated_at before update on public.recurring_payments
  for each row execute function public.set_updated_at();

-- Atomic account balance maintenance for transactions (INSERT, UPDATE, DELETE)
create or replace function public.sync_account_balances_on_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Reverse previous transaction impact on UPDATE or DELETE
  if (tg_op = 'UPDATE' or tg_op = 'DELETE') then
    if old.type = 'expense' then
      update public.accounts
        set current_balance = current_balance + old.amount
        where id = old.account_id and user_id = old.user_id;
    elsif old.type = 'income' then
      update public.accounts
        set current_balance = current_balance - old.amount
        where id = old.account_id and user_id = old.user_id;
    elsif old.type = 'transfer' then
      update public.accounts
        set current_balance = current_balance + old.amount
        where id = old.account_id and user_id = old.user_id;
      if old.to_account_id is not null then
        update public.accounts
          set current_balance = current_balance - old.amount
          where id = old.to_account_id and user_id = old.user_id;
      end if;
    end if;
  end if;

  -- Apply new transaction impact on INSERT or UPDATE
  if (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    if new.type = 'expense' then
      update public.accounts
        set current_balance = current_balance - new.amount
        where id = new.account_id and user_id = new.user_id;
    elsif new.type = 'income' then
      update public.accounts
        set current_balance = current_balance + new.amount
        where id = new.account_id and user_id = new.user_id;
    elsif new.type = 'transfer' then
      update public.accounts
        set current_balance = current_balance - new.amount
        where id = new.account_id and user_id = new.user_id;
      if new.to_account_id is not null then
        update public.accounts
          set current_balance = current_balance + new.amount
          where id = new.to_account_id and user_id = new.user_id;
      end if;
    end if;
    return new;
  end if;

  return old;
end;
$$;

drop trigger if exists trg_sync_account_balances on public.transactions;
create trigger trg_sync_account_balances
  after insert or update or delete on public.transactions
  for each row execute function public.sync_account_balances_on_transaction();

-- Atomic savings goal progress + optional internal account transfer on contribution
create or replace function public.sync_savings_on_contribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_goal public.savings_goals%rowtype;
begin
  if (tg_op = 'INSERT') then
    update public.savings_goals
      set current_amount = current_amount + new.amount,
          status = case when current_amount + new.amount >= target_amount then 'completed' else status end
      where id = new.goal_id and user_id = new.user_id
      returning * into v_goal;

    if new.source_account_id is not null and new.destination_account_id is not null
       and new.source_account_id <> new.destination_account_id then
      update public.accounts set current_balance = current_balance - new.amount
        where id = new.source_account_id and user_id = new.user_id;
      update public.accounts set current_balance = current_balance + new.amount
        where id = new.destination_account_id and user_id = new.user_id;
    end if;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.savings_goals
      set current_amount = greatest(0, current_amount - old.amount),
          status = case when greatest(0, current_amount - old.amount) < target_amount and status = 'completed' then 'active' else status end
      where id = old.goal_id and user_id = old.user_id;

    if old.source_account_id is not null and old.destination_account_id is not null
       and old.source_account_id <> old.destination_account_id then
      update public.accounts set current_balance = current_balance + old.amount
        where id = old.source_account_id and user_id = old.user_id;
      update public.accounts set current_balance = current_balance - old.amount
        where id = old.destination_account_id and user_id = old.user_id;
    end if;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_sync_savings_contribution on public.savings_contributions;
create trigger trg_sync_savings_contribution
  after insert or delete on public.savings_contributions
  for each row execute function public.sync_savings_on_contribution();

-- Seed defaults for newly registered users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cash_id uuid;
  v_bank_id uuid;
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, ''), '@', 1), 'MoneyFlow User'),
    new.email
  )
  on conflict (id) do nothing;

  -- Default Expense Categories (18 categories)
  insert into public.categories (user_id, name, kind, icon, color, is_default) values
    (new.id, 'Food & Dining', 'expense', 'utensils', '#EA580C', true),
    (new.id, 'Groceries', 'expense', 'shopping-basket', '#16A34A', true),
    (new.id, 'Transportation', 'expense', 'bus', '#2563EB', true),
    (new.id, 'Fuel', 'expense', 'fuel', '#D97706', true),
    (new.id, 'Shopping', 'expense', 'shopping-bag', '#DB2777', true),
    (new.id, 'Entertainment', 'expense', 'film', '#7C3AED', true),
    (new.id, 'Bills & Utilities', 'expense', 'zap', '#0891B2', true),
    (new.id, 'Rent', 'expense', 'home', '#4F46E5', true),
    (new.id, 'Mobile & Internet', 'expense', 'wifi', '#0284C7', true),
    (new.id, 'Health & Medical', 'expense', 'heart-pulse', '#DC2626', true),
    (new.id, 'Education', 'expense', 'graduation-cap', '#0D9488', true),
    (new.id, 'Travel', 'expense', 'plane', '#0369A1', true),
    (new.id, 'Personal Care', 'expense', 'sparkles', '#C026D3', true),
    (new.id, 'Subscriptions', 'expense', 'repeat', '#6D28D9', true),
    (new.id, 'EMI & Loans', 'expense', 'landmark', '#B91C1C', true),
    (new.id, 'Family', 'expense', 'users', '#E11D48', true),
    (new.id, 'Gifts', 'expense', 'gift', '#EC4899', true),
    (new.id, 'Other Expenses', 'expense', 'circle-ellipsis', '#64748B', true),
    -- Income categories
    (new.id, 'Monthly Salary', 'income', 'briefcase', '#16A34A', true),
    (new.id, 'Freelance Income', 'income', 'laptop', '#059669', true),
    (new.id, 'Business Income', 'income', 'building-2', '#0D9488', true),
    (new.id, 'Bonus', 'income', 'award', '#15803D', true),
    (new.id, 'Other Income', 'income', 'wallet', '#22C55E', true)
  on conflict (user_id, name, kind) do nothing;

  -- Starter accounts
  insert into public.accounts (user_id, name, account_type, opening_balance, current_balance, color)
  values (new.id, 'Cash Wallet', 'cash', 0, 0, '#16A34A')
  returning id into v_cash_id;

  insert into public.accounts (user_id, name, account_type, opening_balance, current_balance, color)
  values (new.id, 'Primary Bank Account', 'bank', 0, 0, '#142C42')
  returning id into v_bank_id;

  -- Default payment methods
  insert into public.payment_methods (user_id, name, method_type, linked_account_id, is_default) values
    (new.id, 'UPI', 'upi', v_bank_id, true),
    (new.id, 'Google Pay', 'gpay', v_bank_id, false),
    (new.id, 'PhonePe', 'phonepe', v_bank_id, false),
    (new.id, 'Paytm', 'paytm', v_bank_id, false),
    (new.id, 'Cash', 'cash', v_cash_id, false),
    (new.id, 'Debit Card', 'debit_card', v_bank_id, false),
    (new.id, 'Credit Card', 'credit_card', null, false),
    (new.id, 'Bank Transfer', 'bank_transfer', v_bank_id, false)
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Reconciliation RPC: recalculates every account's current_balance from opening_balance + transactions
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
    raise exception 'Not authenticated';
  end if;

  update public.accounts a
  set current_balance = a.opening_balance
    + coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'income' and t.account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'expense' and t.account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'transfer' and t.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'transfer' and t.to_account_id = a.id), 0)
  where a.user_id = v_uid;
end;
$$;

-- Private storage bucket for transaction receipts
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

create policy "Users upload own receipts" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users view own receipts" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users delete own receipts" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
