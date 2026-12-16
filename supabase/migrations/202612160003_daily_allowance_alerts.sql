-- MoneyFlow Upgrade: Smart Daily Spending Calculator, Account Balance Alerts & Reservations

-- 1. Spending Settings (per-user persistent calculator & alert configuration)
create table if not exists public.spending_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  calculation_mode text not null default 'automatic' check (calculation_mode in ('automatic', 'manual')),
  account_scope_mode text not null default 'combined' check (account_scope_mode in ('combined', 'individual')),
  manual_daily_limit numeric(14,2) not null default 0,
  monthly_spending_limit numeric(14,2) not null default 0,
  minimum_account_balance numeric(14,2) not null default 0,
  use_monthly_savings_target boolean not null default true,
  protected_savings_amount numeric(14,2) not null default 0,
  reserve_upcoming_bills boolean not null default true,
  included_account_ids uuid[] not null default '{}',
  alert_rules jsonb not null default '{
    "pct_50": true,
    "pct_75": true,
    "pct_90": true,
    "pct_100": true,
    "exceeded": true,
    "low_balance": true,
    "bills_impact": true,
    "savings_at_risk": true
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_spending_settings_updated_at
  before update on public.spending_settings
  for each row execute function public.set_updated_at();

-- 2. Spending Alerts (deduplicated per user, date, and alert_type)
create table if not exists public.spending_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_date date not null,
  alert_type text not null check (
    alert_type in (
      'pct_50',
      'pct_75',
      'pct_90',
      'pct_100',
      'exceeded',
      'low_balance',
      'bills_impact',
      'savings_at_risk'
    )
  ),
  severity text not null default 'info' check (severity in ('info', 'warning', 'danger')),
  title text not null,
  message text not null,
  metric_value numeric(14,2),
  is_read boolean not null default false,
  is_dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  unique(user_id, alert_date, alert_type)
);

create index if not exists idx_spending_alerts_user_date
  on public.spending_alerts(user_id, alert_date desc);

-- 3. Daily Spending Summaries (historical daily allowance snapshots)
create table if not exists public.daily_spending_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  summary_date date not null,
  selected_balance numeric(14,2) not null default 0,
  reserved_bills numeric(14,2) not null default 0,
  protected_savings numeric(14,2) not null default 0,
  available_spending_balance numeric(14,2) not null default 0,
  daily_limit numeric(14,2) not null default 0,
  spent_amount numeric(14,2) not null default 0,
  remaining_allowance numeric(14,2) not null default 0,
  utilization_pct numeric(7,2) not null default 0,
  status text not null default 'safe' check (status in ('safe', 'warning', 'exceeded', 'insufficient')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, summary_date)
);

create trigger trg_daily_spending_summaries_updated_at
  before update on public.daily_spending_summaries
  for each row execute function public.set_updated_at();

-- 4. Account Reservations (explicit bill/buffer/savings earmarks per account)
create table if not exists public.account_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  label text not null,
  amount numeric(14,2) not null check (amount >= 0),
  reservation_type text not null default 'bill' check (reservation_type in ('bill', 'savings', 'buffer', 'custom')),
  recurring_payment_id uuid references public.recurring_payments(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_account_reservations_user_acc
  on public.account_reservations(user_id, account_id);

create trigger trg_account_reservations_updated_at
  before update on public.account_reservations
  for each row execute function public.set_updated_at();

-- Enable RLS
alter table public.spending_settings enable row level security;
alter table public.spending_alerts enable row level security;
alter table public.daily_spending_summaries enable row level security;
alter table public.account_reservations enable row level security;

-- Strict User Isolation Policies
create policy "Users manage own spending settings" on public.spending_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own spending alerts" on public.spending_alerts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own daily spending summaries" on public.daily_spending_summaries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own account reservations" on public.account_reservations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Extend handle_new_user() to provision default spending_settings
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

  insert into public.spending_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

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
    (new.id, 'Monthly Salary', 'income', 'briefcase', '#16A34A', true),
    (new.id, 'Freelance Income', 'income', 'laptop', '#059669', true),
    (new.id, 'Business Income', 'income', 'building-2', '#0D9488', true),
    (new.id, 'Bonus', 'income', 'award', '#15803D', true),
    (new.id, 'Other Income', 'income', 'wallet', '#22C55E', true)
  on conflict (user_id, name, kind) do nothing;

  insert into public.accounts (user_id, name, account_type, opening_balance, current_balance, color)
  values (new.id, 'Cash Wallet', 'cash', 0, 0, '#16A34A')
  returning id into v_cash_id;

  insert into public.accounts (user_id, name, account_type, opening_balance, current_balance, color)
  values (new.id, 'Primary Bank Account', 'bank', 0, 0, '#142C42')
  returning id into v_bank_id;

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
