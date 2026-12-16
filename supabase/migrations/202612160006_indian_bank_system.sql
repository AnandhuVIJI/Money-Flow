-- MoneyFlow Indian Bank Account Management System Migration
-- Adds shared Indian bank directory (`banks`), extends `accounts` and `transactions`,
-- adds `credit_cards` and `balance_adjustments` with strict RLS & atomic accounting triggers.

-- 1. Shared Searchable Indian Bank Directory (read-only public reference)
create table if not exists public.banks (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  short_code text not null,
  bank_type text not null check (
    bank_type in (
      'public_sector',
      'private_sector',
      'small_finance',
      'payments_bank',
      'regional_rural',
      'cooperative',
      'other'
    )
  ),
  ifsc_prefix text,
  brand_color text not null default '#142C42',
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.banks enable row level security;
drop policy if exists "banks_select_all" on public.banks;
create policy "banks_select_all" on public.banks
  for select to authenticated, anon
  using (true);

grant select on public.banks to authenticated, anon;

insert into public.banks (name, short_code, bank_type, ifsc_prefix, brand_color) values
  ('State Bank of India (SBI)', 'SBI', 'public_sector', 'SBIN', '#1D4ED8'),
  ('HDFC Bank', 'HDFC', 'private_sector', 'HDFC', '#004C8F'),
  ('ICICI Bank', 'ICICI', 'private_sector', 'ICIC', '#B02A30'),
  ('Axis Bank', 'AXIS', 'private_sector', 'UTIB', '#97144D'),
  ('Kotak Mahindra Bank', 'KOTAK', 'private_sector', 'KKBK', '#ED1C24'),
  ('Punjab National Bank (PNB)', 'PNB', 'public_sector', 'PUNB', '#A20A3A'),
  ('Bank of Baroda', 'BOB', 'public_sector', 'BARB', '#F26522'),
  ('Canara Bank', 'CANARA', 'public_sector', 'CNRB', '#0072BC'),
  ('Union Bank of India', 'UBI', 'public_sector', 'UBIN', '#D71920'),
  ('Bank of India', 'BOI', 'public_sector', 'BKID', '#EA580C'),
  ('Indian Bank', 'IND', 'public_sector', 'IDIB', '#1E3A8A'),
  ('Indian Overseas Bank', 'IOB', 'public_sector', 'IOBA', '#1D4ED8'),
  ('Central Bank of India', 'CBI', 'public_sector', 'CBIN', '#0369A1'),
  ('UCO Bank', 'UCO', 'public_sector', 'UCBA', '#0284C7'),
  ('Bank of Maharashtra', 'BOM', 'public_sector', 'MAHB', '#2563EB'),
  ('IDBI Bank', 'IDBI', 'public_sector', 'IBKL', '#00836C'),
  ('Federal Bank', 'FED', 'private_sector', 'FDRL', '#005691'),
  ('South Indian Bank', 'SIB', 'private_sector', 'SIBL', '#991B1B'),
  ('CSB Bank', 'CSB', 'private_sector', 'CSBK', '#0F766E'),
  ('Karnataka Bank', 'KBL', 'private_sector', 'KARB', '#7C2D12'),
  ('Karur Vysya Bank', 'KVB', 'private_sector', 'KVBL', '#15803D'),
  ('City Union Bank', 'CUB', 'private_sector', 'CIUB', '#4338CA'),
  ('RBL Bank', 'RBL', 'private_sector', 'RATN', '#1E40AF'),
  ('YES Bank', 'YES', 'private_sector', 'YESB', '#00529B'),
  ('IndusInd Bank', 'INDUS', 'private_sector', 'INDB', '#98272A'),
  ('IDFC FIRST Bank', 'IDFC', 'private_sector', 'IDFB', '#9D1D27'),
  ('AU Small Finance Bank', 'AU', 'small_finance', 'AUBL', '#6D28D9'),
  ('Equitas Small Finance Bank', 'EQUITAS', 'small_finance', 'ESFB', '#0D9488'),
  ('Ujjivan Small Finance Bank', 'UJJIVAN', 'small_finance', 'UJVN', '#047857'),
  ('Bandhan Bank', 'BANDHAN', 'private_sector', 'BDBL', '#B91C1C'),
  ('Tamilnad Mercantile Bank', 'TMB', 'private_sector', 'TMBL', '#7E22CE'),
  ('Dhanlaxmi Bank', 'DLB', 'private_sector', 'DLXB', '#B45309'),
  ('Airtel Payments Bank', 'AIRTEL', 'payments_bank', 'AIRP', '#DC2626'),
  ('India Post Payments Bank', 'IPPB', 'payments_bank', 'IPOS', '#B91C1C'),
  ('Jio Payments Bank', 'JIOPB', 'payments_bank', 'JIOP', '#1D4ED8'),
  ('Kerala Gramin Bank', 'KGB', 'regional_rural', 'KLGB', '#15803D'),
  ('Baroda UP Bank', 'BUPB', 'regional_rural', 'BARB', '#EA580C'),
  ('Saraswat Co-operative Bank', 'SARASWAT', 'cooperative', 'SRCB', '#4F46E5'),
  ('Cosmos Co-operative Bank', 'COSMOS', 'cooperative', 'COSB', '#0369A1')
on conflict (name) do nothing;

-- 2. Extend `accounts` with Indian banking metadata
alter table public.accounts
  add column if not exists bank_id uuid references public.banks(id) on delete set null,
  add column if not exists bank_name text,
  add column if not exists account_subtype text not null default 'savings' check (
    account_subtype in ('savings', 'current', 'salary', 'joint', 'fixed_deposit', 'recurring_deposit', 'cash', 'upi_wallet', 'other')
  ),
  add column if not exists account_holder_name text,
  add column if not exists masked_account_number text,
  add column if not exists ifsc_code text check (ifsc_code is null or ifsc_code = '' or ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  add column if not exists branch_name text,
  add column if not exists allow_overdraft boolean not null default false,
  add column if not exists include_in_daily_calc boolean not null default true;

create index if not exists idx_accounts_bank_id on public.accounts(bank_id);

-- 3. Credit Cards Table (separated from spendable bank cash)
create table if not exists public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bank_name text not null,
  card_nickname text not null,
  masked_card_number text,
  credit_limit numeric(14,2) not null check (credit_limit > 0),
  outstanding_balance numeric(14,2) not null default 0 check (outstanding_balance >= 0),
  billing_day integer not null default 1 check (billing_day between 1 and 31),
  due_day integer not null default 20 check (due_day between 1 and 31),
  color text not null default '#7C3AED',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_credit_cards_user_id on public.credit_cards(user_id);

create trigger trg_credit_cards_updated_at
  before update on public.credit_cards
  for each row execute function public.set_updated_at();

alter table public.credit_cards enable row level security;
alter table public.credit_cards force row level security;
grant select, insert, update, delete on public.credit_cards to authenticated;

drop policy if exists "credit_cards_select_own" on public.credit_cards;
drop policy if exists "credit_cards_insert_own" on public.credit_cards;
drop policy if exists "credit_cards_update_own" on public.credit_cards;
drop policy if exists "credit_cards_delete_own" on public.credit_cards;

create policy "credit_cards_select_own" on public.credit_cards for select to authenticated using ((select auth.uid()) = user_id);
create policy "credit_cards_insert_own" on public.credit_cards for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "credit_cards_update_own" on public.credit_cards for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "credit_cards_delete_own" on public.credit_cards for delete to authenticated using ((select auth.uid()) = user_id);

drop trigger if exists trg_credit_cards_user_integrity on public.credit_cards;
create trigger trg_credit_cards_user_integrity
  before insert or update on public.credit_cards
  for each row execute function public.enforce_user_id_integrity();

-- 4. Balance Adjustments Table (audit trail for manual reconciliation without altering transactions)
create table if not exists public.balance_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  previous_balance numeric(14,2) not null,
  actual_balance numeric(14,2) not null,
  difference numeric(14,2) not null,
  reason text not null default 'Manual balance reconciliation',
  adjusted_at timestamptz not null default now()
);

create index if not exists idx_balance_adjustments_user_acc on public.balance_adjustments(user_id, account_id, adjusted_at desc);
create index if not exists idx_balance_adjustments_account_id on public.balance_adjustments(account_id);

alter table public.balance_adjustments enable row level security;
alter table public.balance_adjustments force row level security;
grant select, insert, update, delete on public.balance_adjustments to authenticated;

drop policy if exists "balance_adjustments_select_own" on public.balance_adjustments;
drop policy if exists "balance_adjustments_insert_own" on public.balance_adjustments;
drop policy if exists "balance_adjustments_update_own" on public.balance_adjustments;
drop policy if exists "balance_adjustments_delete_own" on public.balance_adjustments;

create policy "balance_adjustments_select_own" on public.balance_adjustments for select to authenticated using ((select auth.uid()) = user_id);
create policy "balance_adjustments_insert_own" on public.balance_adjustments for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "balance_adjustments_update_own" on public.balance_adjustments for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "balance_adjustments_delete_own" on public.balance_adjustments for delete to authenticated using ((select auth.uid()) = user_id);

drop trigger if exists trg_balance_adjustments_user_integrity on public.balance_adjustments;
create trigger trg_balance_adjustments_user_integrity
  before insert or update on public.balance_adjustments
  for each row execute function public.enforce_user_id_integrity();

-- Validate adjustment account ownership
create or replace function internal.validate_balance_adjustment_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.accounts where id = new.account_id and user_id = new.user_id
  ) then
    raise exception 'Adjustment account does not belong to authenticated user' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_balance_adjustment_ownership on public.balance_adjustments;
create trigger trg_validate_balance_adjustment_ownership
  before insert or update on public.balance_adjustments
  for each row execute function internal.validate_balance_adjustment_ownership();

create or replace function internal.sync_balance_on_adjustment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.accounts
      set current_balance = current_balance + new.difference
      where id = new.account_id and user_id = new.user_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.accounts
      set current_balance = current_balance - old.difference
      where id = old.account_id and user_id = old.user_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_sync_balance_on_adjustment on public.balance_adjustments;
create trigger trg_sync_balance_on_adjustment
  after insert or delete on public.balance_adjustments
  for each row execute function internal.sync_balance_on_adjustment();

-- 5. Extend `transactions` to support Credit Card Purchases & Repayments
alter table public.transactions
  add column if not exists credit_card_id uuid references public.credit_cards(id) on delete restrict,
  alter column account_id drop not null;

create index if not exists idx_transactions_credit_card_id on public.transactions(credit_card_id);

alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions
  add constraint transactions_type_check check (type in ('expense', 'income', 'transfer', 'cc_repayment'));

alter table public.transactions drop constraint if exists transfer_requires_distinct_accounts;
alter table public.transactions
  add constraint transfer_requires_distinct_accounts check (
    (type = 'expense' and to_account_id is null and (account_id is not null or credit_card_id is not null)) or
    (type = 'income' and account_id is not null and to_account_id is null and credit_card_id is null) or
    (type = 'transfer' and account_id is not null and to_account_id is not null and account_id <> to_account_id and credit_card_id is null) or
    (type = 'cc_repayment' and account_id is not null and credit_card_id is not null and to_account_id is null)
  );

-- Update ownership validator to allow null account_id ONLY for credit card expenses and validate credit_card_id
create or replace function internal.validate_transaction_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.account_id is not null and not exists (
    select 1 from public.accounts where id = new.account_id and user_id = new.user_id
  ) then
    raise exception 'Source account does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.to_account_id is not null and not exists (
    select 1 from public.accounts where id = new.to_account_id and user_id = new.user_id
  ) then
    raise exception 'Destination account does not belong to authenticated user' using errcode = '42501';
  end if;

  if new.credit_card_id is not null and not exists (
    select 1 from public.credit_cards where id = new.credit_card_id and user_id = new.user_id
  ) then
    raise exception 'Credit card does not belong to authenticated user' using errcode = '42501';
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

-- Update atomic balance & credit card outstanding sync trigger
create or replace function internal.sync_account_balances_on_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Reverse old transaction effect
  if (tg_op = 'UPDATE' or tg_op = 'DELETE') then
    if old.type = 'expense' then
      if old.credit_card_id is not null then
        update public.credit_cards
          set outstanding_balance = greatest(0, outstanding_balance - old.amount)
          where id = old.credit_card_id and user_id = old.user_id;
      elsif old.account_id is not null then
        update public.accounts
          set current_balance = current_balance + old.amount
          where id = old.account_id and user_id = old.user_id;
      end if;
    elsif old.type = 'income' and old.account_id is not null then
      update public.accounts
        set current_balance = current_balance - old.amount
        where id = old.account_id and user_id = old.user_id;
    elsif old.type = 'transfer' then
      if old.account_id is not null then
        update public.accounts
          set current_balance = current_balance + old.amount
          where id = old.account_id and user_id = old.user_id;
      end if;
      if old.to_account_id is not null then
        update public.accounts
          set current_balance = current_balance - old.amount
          where id = old.to_account_id and user_id = old.user_id;
      end if;
    elsif old.type = 'cc_repayment' then
      if old.account_id is not null then
        update public.accounts
          set current_balance = current_balance + old.amount
          where id = old.account_id and user_id = old.user_id;
      end if;
      if old.credit_card_id is not null then
        update public.credit_cards
          set outstanding_balance = outstanding_balance + old.amount
          where id = old.credit_card_id and user_id = old.user_id;
      end if;
    end if;
  end if;

  -- Apply new transaction effect
  if (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    if new.type = 'expense' then
      if new.credit_card_id is not null then
        update public.credit_cards
          set outstanding_balance = outstanding_balance + new.amount
          where id = new.credit_card_id and user_id = new.user_id;
      elsif new.account_id is not null then
        update public.accounts
          set current_balance = current_balance - new.amount
          where id = new.account_id and user_id = new.user_id;
      end if;
    elsif new.type = 'income' and new.account_id is not null then
      update public.accounts
        set current_balance = current_balance + new.amount
        where id = new.account_id and user_id = new.user_id;
    elsif new.type = 'transfer' then
      if new.account_id is not null then
        update public.accounts
          set current_balance = current_balance - new.amount
          where id = new.account_id and user_id = new.user_id;
      end if;
      if new.to_account_id is not null then
        update public.accounts
          set current_balance = current_balance + new.amount
          where id = new.to_account_id and user_id = new.user_id;
      end if;
    elsif new.type = 'cc_repayment' then
      if new.account_id is not null then
        update public.accounts
          set current_balance = current_balance - new.amount
          where id = new.account_id and user_id = new.user_id;
      end if;
      if new.credit_card_id is not null then
        update public.credit_cards
          set outstanding_balance = greatest(0, outstanding_balance - new.amount)
          where id = new.credit_card_id and user_id = new.user_id;
      end if;
    end if;
    return new;
  end if;

  return old;
end;
$$;

-- Update reconciliation RPC to include balance_adjustments & cc_repayments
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
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'expense' and t.credit_card_id is null and t.account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'transfer' and t.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'transfer' and t.to_account_id = a.id), 0)
    - coalesce((select sum(t.amount) from public.transactions t where t.user_id = v_uid and t.type = 'cc_repayment' and t.account_id = a.id), 0)
    - coalesce((select sum(c.amount) from public.savings_contributions c where c.user_id = v_uid and c.source_account_id = a.id and c.destination_account_id is not null and c.source_account_id <> c.destination_account_id), 0)
    + coalesce((select sum(c.amount) from public.savings_contributions c where c.user_id = v_uid and c.destination_account_id = a.id and c.source_account_id is not null and c.source_account_id <> c.destination_account_id), 0)
    + coalesce((select sum(adj.difference) from public.balance_adjustments adj where adj.user_id = v_uid and adj.account_id = a.id), 0)
  where a.user_id = v_uid;
end;
$$;

revoke all on all functions in schema internal from public, anon, authenticated;
