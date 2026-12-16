-- MoneyFlow Database Schema
-- Currency: INR (₹) | Timezone: Asia/Kolkata | Date Format: DD/MM/YYYY (stored as ISO date in PostgreSQL)

create extension if not exists pgcrypto;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  avatar_url text,
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  monthly_income_target numeric(14,2) not null default 0,
  monthly_expense_budget numeric(14,2) not null default 0,
  monthly_savings_target numeric(14,2) not null default 0,
  daily_spending_target numeric(14,2) not null default 0,
  daily_target_mode text not null default 'smart' check (daily_target_mode in ('smart', 'manual')),
  rollover_unused_daily boolean not null default false,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notification_preferences jsonb not null default '{"daily_limit_alerts":true,"bill_reminders":true,"savings_milestones":true,"weekly_summary":true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Accounts (Cash, UPI wallets, Bank Accounts, Cards)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  account_type text not null check (account_type in ('cash', 'bank', 'upi_wallet', 'credit_card', 'debit_card', 'savings')),
  opening_balance numeric(14,2) not null default 0,
  current_balance numeric(14,2) not null default 0,
  institution text,
  last_four text check (last_four is null or char_length(last_four) <= 4),
  color text not null default '#142C42',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_accounts_user_id on public.accounts(user_id);

-- 3. Payment Methods
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  method_type text not null check (method_type in ('cash', 'upi', 'gpay', 'phonepe', 'paytm', 'debit_card', 'credit_card', 'bank_transfer', 'other')),
  linked_account_id uuid references public.accounts(id) on delete set null,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(user_id, name)
);

create index if not exists idx_payment_methods_user_id on public.payment_methods(user_id);

-- 4. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('expense', 'income')),
  icon text not null default 'tag',
  color text not null default '#142C42',
  is_default boolean not null default false,
  subcategories text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique(user_id, name, kind)
);

create index if not exists idx_categories_user_id on public.categories(user_id);

-- 5. Recurring Payments / Bills & Subscriptions
create table if not exists public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category_name text not null,
  bill_type text not null,
  amount numeric(14,2) not null check (amount > 0),
  frequency text not null check (frequency in ('weekly', 'monthly', 'quarterly', 'yearly')),
  due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'overdue')),
  account_id uuid references public.accounts(id) on delete set null,
  payment_method_name text,
  auto_remind_days integer not null default 3,
  notes text,
  last_paid_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recurring_payments_user_due on public.recurring_payments(user_id, due_date);

-- 6. Transactions (Expenses, Income, Transfers)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount numeric(14,2) not null check (amount > 0),
  title text not null,
  category_id uuid references public.categories(id) on delete set null,
  category_name text not null,
  subcategory text,
  income_source text,
  tx_date date not null,
  tx_time time not null default '12:00:00',
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  payment_method_name text,
  account_id uuid not null references public.accounts(id) on delete restrict,
  to_account_id uuid references public.accounts(id) on delete restrict,
  notes text,
  receipt_path text,
  idempotency_key text,
  recurring_payment_id uuid references public.recurring_payments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transfer_requires_distinct_accounts check (
    (type <> 'transfer' and to_account_id is null) or
    (type = 'transfer' and to_account_id is not null and account_id <> to_account_id)
  ),
  unique(user_id, idempotency_key)
);

create index if not exists idx_transactions_user_date on public.transactions(user_id, tx_date desc, tx_time desc);
create index if not exists idx_transactions_user_type on public.transactions(user_id, type);
create index if not exists idx_transactions_account on public.transactions(account_id);

-- 7. Monthly & Category Budgets
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  monthly_income_plan numeric(14,2) not null default 0,
  monthly_expense_limit numeric(14,2) not null default 0,
  monthly_savings_target numeric(14,2) not null default 0,
  daily_limit_override numeric(14,2),
  category_id uuid references public.categories(id) on delete cascade,
  category_name text,
  category_limit numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_budgets_overall_unique
  on public.budgets(user_id, month_key)
  where category_id is null;

create unique index if not exists idx_budgets_category_unique
  on public.budgets(user_id, month_key, category_id)
  where category_id is not null;

-- 8. Savings Goals
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Personal Savings',
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  target_date date,
  linked_account_id uuid references public.accounts(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_savings_goals_user_id on public.savings_goals(user_id);

-- 9. Savings Contributions
create table if not exists public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  source_account_id uuid references public.accounts(id) on delete set null,
  destination_account_id uuid references public.accounts(id) on delete set null,
  contribution_date date not null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_savings_contributions_goal on public.savings_contributions(goal_id, contribution_date desc);

-- 10. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  level text not null default 'info' check (level in ('info', 'warning', 'danger', 'success')),
  category text not null default 'system',
  is_read boolean not null default false,
  action_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_created on public.notifications(user_id, created_at desc);

-- Enable Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.payment_methods enable row level security;
alter table public.categories enable row level security;
alter table public.recurring_payments enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_contributions enable row level security;
alter table public.notifications enable row level security;

-- RLS Policies: strict user isolation via auth.uid()
create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own accounts" on public.accounts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own payment methods" on public.payment_methods
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own categories" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own recurring payments" on public.recurring_payments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own transactions" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own budgets" on public.budgets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own savings goals" on public.savings_goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own savings contributions" on public.savings_contributions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own notifications" on public.notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
