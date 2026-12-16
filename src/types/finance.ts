export type TransactionType = 'expense' | 'income' | 'transfer' | 'cc_repayment'

export type AccountType =
  | 'cash'
  | 'bank'
  | 'upi_wallet'
  | 'credit_card'
  | 'debit_card'
  | 'savings'

export type AccountSubtype =
  | 'savings'
  | 'current'
  | 'salary'
  | 'joint'
  | 'fixed_deposit'
  | 'recurring_deposit'
  | 'cash'
  | 'upi_wallet'
  | 'other'

export type IndianBankType =
  | 'public_sector'
  | 'private_sector'
  | 'small_finance'
  | 'payments_bank'
  | 'regional_rural'
  | 'cooperative'
  | 'other'

export interface IndianBank {
  id: string
  name: string
  short_code: string
  bank_type: IndianBankType
  ifsc_prefix?: string | null
  brand_color: string
}

export type PaymentMethodType =
  | 'cash'
  | 'upi'
  | 'gpay'
  | 'phonepe'
  | 'paytm'
  | 'debit_card'
  | 'credit_card'
  | 'bank_transfer'
  | 'other'

export type IncomeSource =
  | 'Monthly Salary'
  | 'Freelance Income'
  | 'Business Income'
  | 'Bonus'
  | 'Other Income'

export type SavingsGoalCategory =
  | 'Emergency Fund'
  | 'New Smartphone'
  | 'Travel'
  | 'Vehicle'
  | 'Personal Savings'
  | 'Other Goals'

export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly'
export type RecurringStatus = 'pending' | 'paid' | 'overdue'

export interface NotificationPreferences {
  daily_limit_alerts: boolean
  bill_reminders: boolean
  savings_milestones: boolean
  weekly_summary: boolean
}

export interface Profile {
  id: string
  full_name: string
  email: string
  avatar_url?: string | null
  currency: 'INR'
  timezone: string
  monthly_income_target: number
  monthly_expense_budget: number
  monthly_savings_target: number
  daily_spending_target: number
  daily_target_mode: 'smart' | 'manual'
  rollover_unused_daily: boolean
  theme: 'light' | 'dark' | 'system'
  notification_preferences: NotificationPreferences
  created_at: string
  updated_at: string
}

export interface Account {
  id: string
  user_id: string
  name: string
  account_type: AccountType
  account_subtype?: AccountSubtype
  bank_id?: string | null
  bank_name?: string | null
  account_holder_name?: string | null
  masked_account_number?: string | null
  ifsc_code?: string | null
  branch_name?: string | null
  allow_overdraft?: boolean
  include_in_daily_calc?: boolean
  opening_balance: number
  current_balance: number
  institution?: string | null
  last_four?: string | null
  color: string
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface CreditCard {
  id: string
  user_id: string
  bank_name: string
  card_nickname: string
  masked_card_number?: string | null
  credit_limit: number
  outstanding_balance: number
  billing_day: number
  due_day: number
  color: string
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface BalanceAdjustment {
  id: string
  user_id: string
  account_id: string
  previous_balance: number
  actual_balance: number
  difference: number
  reason: string
  adjusted_at: string
}

export interface PaymentMethod {
  id: string
  user_id: string
  name: string
  method_type: PaymentMethodType
  linked_account_id?: string | null
  is_default: boolean
  is_active: boolean
  created_at: string
}

export interface Category {
  id: string
  user_id: string
  name: string
  kind: 'expense' | 'income'
  icon: string
  color: string
  is_default: boolean
  subcategories: string[]
  created_at: string
}

export interface Transaction {
  id: string
  user_id: string
  type: TransactionType
  amount: number
  title: string
  category_id?: string | null
  category_name: string
  subcategory?: string | null
  income_source?: string | null
  tx_date: string // YYYY-MM-DD in Asia/Kolkata
  tx_time: string // HH:mm:ss
  payment_method_id?: string | null
  payment_method_name?: string | null
  account_id: string | null
  to_account_id?: string | null
  credit_card_id?: string | null
  notes?: string | null
  receipt_path?: string | null
  idempotency_key?: string | null
  recurring_payment_id?: string | null
  created_at: string
  updated_at: string
}

export interface Budget {
  id: string
  user_id: string
  month_key: string // YYYY-MM
  monthly_income_plan: number
  monthly_expense_limit: number
  monthly_savings_target: number
  daily_limit_override?: number | null
  category_id?: string | null
  category_name?: string | null
  category_limit: number
  created_at: string
  updated_at: string
}

export interface SavingsGoal {
  id: string
  user_id: string
  name: string
  category: SavingsGoalCategory | string
  target_amount: number
  current_amount: number
  target_date?: string | null
  linked_account_id?: string | null
  status: 'active' | 'completed' | 'paused'
  created_at: string
  updated_at: string
}

export interface SavingsContribution {
  id: string
  user_id: string
  goal_id: string
  amount: number
  source_account_id?: string | null
  destination_account_id?: string | null
  contribution_date: string
  notes?: string | null
  created_at: string
}

export interface RecurringPayment {
  id: string
  user_id: string
  name: string
  category_name: string
  bill_type: string
  amount: number
  frequency: RecurringFrequency
  due_date: string // YYYY-MM-DD
  status: RecurringStatus
  account_id?: string | null
  payment_method_name?: string | null
  auto_remind_days: number
  notes?: string | null
  last_paid_date?: string | null
  created_at: string
  updated_at: string
}

export interface AppNotification {
  id: string
  user_id: string
  title: string
  message: string
  level: 'info' | 'warning' | 'danger' | 'success'
  category: string
  is_read: boolean
  action_url?: string | null
  created_at: string
}

export type SpendingAlertType =
  | 'pct_50'
  | 'pct_75'
  | 'pct_90'
  | 'pct_100'
  | 'exceeded'
  | 'low_balance'
  | 'bills_impact'
  | 'savings_at_risk'

export type SpendingAlertRules = Record<SpendingAlertType, boolean>

export interface SpendingSettings {
  id: string
  user_id: string
  calculation_mode: 'automatic' | 'manual'
  account_scope_mode: 'combined' | 'individual'
  manual_daily_limit: number
  monthly_spending_limit: number
  minimum_account_balance: number
  use_monthly_savings_target: boolean
  protected_savings_amount: number
  reserve_upcoming_bills: boolean
  included_account_ids: string[]
  alert_rules: SpendingAlertRules
  created_at: string
  updated_at: string
}

export interface SpendingAlert {
  id: string
  user_id: string
  alert_date: string // YYYY-MM-DD
  alert_type: SpendingAlertType
  severity: 'info' | 'warning' | 'danger'
  title: string
  message: string
  metric_value?: number | null
  is_read: boolean
  is_dismissed: boolean
  created_at: string
}

export interface DailySpendingSummary {
  id: string
  user_id: string
  summary_date: string
  selected_balance: number
  reserved_bills: number
  protected_savings: number
  available_spending_balance: number
  daily_limit: number
  spent_amount: number
  remaining_allowance: number
  utilization_pct: number
  status: 'safe' | 'warning' | 'exceeded' | 'insufficient'
  created_at: string
  updated_at: string
}

export interface AccountReservation {
  id: string
  user_id: string
  account_id: string
  label: string
  amount: number
  reservation_type: 'bill' | 'savings' | 'buffer' | 'custom'
  recurring_payment_id?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface FinanceDataset {
  profile: Profile
  banks: IndianBank[]
  accounts: Account[]
  creditCards: CreditCard[]
  balanceAdjustments: BalanceAdjustment[]
  paymentMethods: PaymentMethod[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
  savingsGoals: SavingsGoal[]
  savingsContributions: SavingsContribution[]
  recurringPayments: RecurringPayment[]
  notifications: AppNotification[]
  spendingSettings: SpendingSettings
  spendingAlerts: SpendingAlert[]
  dailySpendingSummaries: DailySpendingSummary[]
  accountReservations: AccountReservation[]
}

export type DailyAlertLevel = 'normal' | 'approaching' | 'reached' | 'exceeded'

export interface FinancialInsight {
  id: string
  title: string
  description: string
  tone: 'positive' | 'warning' | 'danger' | 'neutral'
  metric?: string
}
