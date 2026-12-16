import {
  calculateDailyAllowanceSystem,
  createDefaultSpendingSettings,
  mergeDeduplicatedAlerts,
} from '@/lib/daily-calculator'
import { reconcileAccountBalances, reconcileCreditCardBalances } from '@/lib/finance-engine'
import { advanceDateByFrequency, getTodayIST } from '@/lib/format'
import { INDIAN_BANK_DIRECTORY, maskAccountNumber } from '@/lib/indian-banks'
import { supabase } from '@/lib/supabase'
import type {
  AccountInput,
  BalanceAdjustmentInput,
  BudgetConfigInput,
  CreditCardInput,
  RecurringPaymentInput,
  SavingsContributionInput,
  SavingsGoalInput,
  TransactionInput,
} from '@/lib/validation'
import type {
  Account,
  AccountReservation,
  AppNotification,
  BalanceAdjustment,
  Budget,
  Category,
  CreditCard,
  DailySpendingSummary,
  FinanceDataset,
  IndianBank,
  PaymentMethod,
  Profile,
  RecurringPayment,
  SavingsContribution,
  SavingsGoal,
  SpendingAlert,
  SpendingSettings,
  Transaction,
} from '@/types/finance'

export interface FinanceRepository {
  mode: 'supabase' | 'demo'
  fetchDataset(userId: string): Promise<FinanceDataset>
  updateProfile(userId: string, patch: Partial<Profile>): Promise<Profile>

  createTransaction(
    userId: string,
    input: TransactionInput & { idempotency_key: string; receiptFile?: File | null; recurring_payment_id?: string | null },
  ): Promise<Transaction>
  updateTransaction(
    userId: string,
    id: string,
    input: TransactionInput & { receiptFile?: File | null },
  ): Promise<Transaction>
  deleteTransaction(userId: string, id: string): Promise<void>
  getReceiptUrl(receiptPath: string): Promise<string | null>

  createAccount(userId: string, input: AccountInput): Promise<Account>
  updateAccount(userId: string, id: string, patch: Partial<AccountInput> & { is_archived?: boolean }): Promise<Account>
  deleteAccount(userId: string, id: string): Promise<void>
  reconcileAccounts(userId: string): Promise<void>

  createCategory(userId: string, input: { name: string; kind: 'expense' | 'income'; icon: string; color: string; subcategories?: string[] }): Promise<Category>
  deleteCategory(userId: string, id: string): Promise<void>

  createPaymentMethod(userId: string, input: { name: string; method_type: PaymentMethod['method_type']; linked_account_id?: string | null }): Promise<PaymentMethod>
  togglePaymentMethod(userId: string, id: string, is_active: boolean): Promise<void>
  updatePaymentMethodLink(userId: string, id: string, linkedAccountId: string | null): Promise<void>

  createCreditCard(userId: string, input: CreditCardInput): Promise<CreditCard>
  updateCreditCard(userId: string, id: string, patch: Partial<CreditCardInput> & { is_archived?: boolean }): Promise<CreditCard>
  deleteCreditCard(userId: string, id: string): Promise<void>
  repayCreditCard(
    userId: string,
    input: { credit_card_id: string; account_id: string; amount: number; tx_date: string; notes?: string | null; idempotency_key: string },
  ): Promise<Transaction>

  recordBalanceAdjustment(userId: string, input: BalanceAdjustmentInput): Promise<BalanceAdjustment>

  upsertMonthlyBudget(userId: string, monthKey: string, input: BudgetConfigInput): Promise<Budget>
  upsertCategoryBudget(userId: string, monthKey: string, categoryId: string, categoryName: string, limit: number): Promise<Budget>
  deleteCategoryBudget(userId: string, id: string): Promise<void>

  createSavingsGoal(userId: string, input: SavingsGoalInput): Promise<SavingsGoal>
  deleteSavingsGoal(userId: string, id: string): Promise<void>
  addSavingsContribution(userId: string, input: SavingsContributionInput): Promise<SavingsContribution>

  createRecurringPayment(userId: string, input: RecurringPaymentInput): Promise<RecurringPayment>
  markRecurringPaid(userId: string, bill: RecurringPayment, paidDate: string): Promise<void>
  deleteRecurringPayment(userId: string, id: string): Promise<void>

  markNotificationRead(userId: string, id: string): Promise<void>
  markAllNotificationsRead(userId: string): Promise<void>

  updateSpendingSettings(userId: string, patch: Partial<SpendingSettings>): Promise<SpendingSettings>
  markSpendingAlertRead(userId: string, id: string): Promise<void>
  dismissSpendingAlert(userId: string, id: string): Promise<void>
  createAccountReservation(
    userId: string,
    input: { account_id: string; label: string; amount: number; reservation_type: AccountReservation['reservation_type'] },
  ): Promise<AccountReservation>
  deleteAccountReservation(userId: string, id: string): Promise<void>
  syncDailySpendingState(userId: string, dataset: FinanceDataset): Promise<void>

  restoreDatasetBackup(userId: string, backup: FinanceDataset): Promise<void>
}

function asUuidOrNull(val?: string | null): string | null {
  if (!val) return null
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
    ? val
    : null
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const DEMO_STORAGE_KEY = 'moneyflow_demo_workspace_v1'

export class DemoFinanceRepository implements FinanceRepository {
  mode: 'demo' = 'demo'
  private state: FinanceDataset

  constructor(seed: FinanceDataset) {
    const saved = this.loadFromStorage()
    this.state = saved ?? seed
    this.persist()
  }

  private loadFromStorage(): FinanceDataset | null {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY)
      if (!raw) return null
      return JSON.parse(raw) as FinanceDataset
    } catch {
      return null
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(this.state))
    } catch {
      // Ignore storage quota issues in restricted browsers
    }
  }

  resetDemo(seed: FinanceDataset): FinanceDataset {
    this.state = seed
    this.persist()
    return structuredClone(this.state)
  }

  private reconcileAll(): void {
    this.state.accounts = reconcileAccountBalances(
      this.state.accounts,
      this.state.transactions,
      this.state.savingsContributions,
      this.state.balanceAdjustments ?? [],
    )
    this.state.creditCards = reconcileCreditCardBalances(
      this.state.creditCards ?? [],
      this.state.transactions,
    )
  }

  async fetchDataset(): Promise<FinanceDataset> {
    if (!this.state.banks || this.state.banks.length === 0) {
      this.state.banks = INDIAN_BANK_DIRECTORY
    }
    this.state.creditCards = this.state.creditCards ?? []
    this.state.balanceAdjustments = this.state.balanceAdjustments ?? []
    this.reconcileAll()
    return structuredClone(this.state)
  }

  async updateProfile(_userId: string, patch: Partial<Profile>): Promise<Profile> {
    this.state.profile = {
      ...this.state.profile,
      ...patch,
      updated_at: new Date().toISOString(),
    }
    this.persist()
    return structuredClone(this.state.profile)
  }

  async createTransaction(
    userId: string,
    input: TransactionInput & { idempotency_key: string; receiptFile?: File | null; recurring_payment_id?: string | null },
  ): Promise<Transaction> {
    const existing = this.state.transactions.find(
      (t) => t.idempotency_key && t.idempotency_key === input.idempotency_key,
    )
    if (existing) return structuredClone(existing)

    const amount = Number(input.amount)
    if ((input.type === 'transfer' || input.type === 'cc_repayment') && input.account_id) {
      const srcAcc = this.state.accounts.find((a) => a.id === input.account_id)
      if (srcAcc && !srcAcc.allow_overdraft && amount > srcAcc.current_balance) {
        throw new Error(
          `Insufficient balance in ${srcAcc.name} (Available: ₹${srcAcc.current_balance.toLocaleString('en-IN')}). Enable overdraft or lower the amount.`,
        )
      }
    }

    const now = new Date().toISOString()
    const isCardExpense = input.type === 'expense' && Boolean(input.credit_card_id)
    const tx: Transaction = {
      id: makeId('tx'),
      user_id: userId,
      type: input.type,
      amount,
      title: input.title,
      category_name: input.category_name,
      subcategory: input.subcategory ?? null,
      income_source: input.income_source ?? null,
      tx_date: input.tx_date,
      tx_time: input.tx_time.length === 5 ? `${input.tx_time}:00` : input.tx_time,
      payment_method_name: input.payment_method_name ?? null,
      account_id: isCardExpense ? null : (input.account_id ?? null),
      to_account_id: input.type === 'transfer' ? (input.to_account_id ?? null) : null,
      credit_card_id:
        input.type === 'cc_repayment' || isCardExpense ? (input.credit_card_id ?? null) : null,
      notes: input.notes ?? null,
      receipt_path: input.receiptFile ? `demo-receipt:${input.receiptFile.name}` : null,
      idempotency_key: input.idempotency_key,
      recurring_payment_id: input.recurring_payment_id ?? null,
      created_at: now,
      updated_at: now,
    }

    this.state.transactions = [tx, ...this.state.transactions]
    this.reconcileAll()
    this.persist()
    return structuredClone(tx)
  }

  async updateTransaction(
    _userId: string,
    id: string,
    input: TransactionInput & { receiptFile?: File | null },
  ): Promise<Transaction> {
    const idx = this.state.transactions.findIndex((t) => t.id === id)
    if (idx === -1) throw new Error('Transaction not found')
    const prev = this.state.transactions[idx]
    const isCardExpense = input.type === 'expense' && Boolean(input.credit_card_id)
    const updated: Transaction = {
      ...prev,
      type: input.type,
      amount: Number(input.amount),
      title: input.title,
      category_name: input.category_name,
      subcategory: input.subcategory ?? null,
      income_source: input.income_source ?? null,
      tx_date: input.tx_date,
      tx_time: input.tx_time.length === 5 ? `${input.tx_time}:00` : input.tx_time,
      payment_method_name: input.payment_method_name ?? null,
      account_id: isCardExpense ? null : (input.account_id ?? null),
      to_account_id: input.type === 'transfer' ? (input.to_account_id ?? null) : null,
      credit_card_id:
        input.type === 'cc_repayment' || isCardExpense ? (input.credit_card_id ?? null) : null,
      notes: input.notes ?? null,
      receipt_path: input.receiptFile ? `demo-receipt:${input.receiptFile.name}` : prev.receipt_path,
      updated_at: new Date().toISOString(),
    }
    this.state.transactions[idx] = updated
    this.reconcileAll()
    this.persist()
    return structuredClone(updated)
  }

  async deleteTransaction(_userId: string, id: string): Promise<void> {
    this.state.transactions = this.state.transactions.filter((t) => t.id !== id)
    this.reconcileAll()
    this.persist()
  }

  async getReceiptUrl(): Promise<string | null> {
    return null
  }

  async createAccount(userId: string, input: AccountInput): Promise<Account> {
    const now = new Date().toISOString()
    const masked =
      input.masked_account_number?.trim() || maskAccountNumber(input.last_four)
    const acc: Account = {
      id: makeId('acc'),
      user_id: userId,
      name: input.name,
      account_type: input.account_type,
      opening_balance: Number(input.opening_balance),
      current_balance: Number(input.opening_balance),
      institution: input.bank_name?.trim() || input.institution?.trim() || null,
      bank_id: input.bank_id ?? null,
      bank_name: input.bank_name?.trim() || input.institution?.trim() || null,
      account_subtype: input.account_subtype ?? 'savings',
      account_holder_name: input.account_holder_name?.trim() || null,
      last_four: input.last_four?.trim() || null,
      masked_account_number: masked,
      ifsc_code: input.ifsc_code?.trim().toUpperCase() || null,
      branch_name: input.branch_name?.trim() || null,
      allow_overdraft: Boolean(input.allow_overdraft),
      include_in_daily_calc: input.include_in_daily_calc ?? true,
      color: input.color,
      is_archived: false,
      created_at: now,
      updated_at: now,
    }
    this.state.accounts.push(acc)
    this.persist()
    return structuredClone(acc)
  }

  async updateAccount(
    _userId: string,
    id: string,
    patch: Partial<AccountInput> & { is_archived?: boolean },
  ): Promise<Account> {
    const idx = this.state.accounts.findIndex((a) => a.id === id)
    if (idx === -1) throw new Error('Account not found')
    const current = this.state.accounts[idx]
    const nextLastFour = patch.last_four !== undefined ? patch.last_four : current.last_four
    const nextMasked =
      patch.masked_account_number !== undefined
        ? patch.masked_account_number
        : patch.last_four !== undefined
          ? maskAccountNumber(nextLastFour)
          : current.masked_account_number
    this.state.accounts[idx] = {
      ...current,
      ...patch,
      institution: patch.bank_name?.trim() || patch.institution?.trim() || current.institution,
      bank_name: patch.bank_name !== undefined ? (patch.bank_name?.trim() || null) : current.bank_name,
      ifsc_code: patch.ifsc_code !== undefined ? (patch.ifsc_code?.trim().toUpperCase() || null) : current.ifsc_code,
      masked_account_number: nextMasked ?? null,
      updated_at: new Date().toISOString(),
    }
    this.reconcileAll()
    this.persist()
    return structuredClone(this.state.accounts[idx])
  }

  async deleteAccount(_userId: string, id: string): Promise<void> {
    const used = this.state.transactions.some(
      (t) => t.account_id === id || t.to_account_id === id,
    )
    if (used) {
      throw new Error('Cannot delete account with linked transactions. Archive it instead.')
    }
    this.state.accounts = this.state.accounts.filter((a) => a.id !== id)
    this.state.balanceAdjustments = (this.state.balanceAdjustments ?? []).filter(
      (adj) => adj.account_id !== id,
    )
    this.persist()
  }

  async reconcileAccounts(): Promise<void> {
    this.reconcileAll()
    this.persist()
  }

  async createCategory(
    userId: string,
    input: { name: string; kind: 'expense' | 'income'; icon: string; color: string; subcategories?: string[] },
  ): Promise<Category> {
    const cat: Category = {
      id: makeId('cat'),
      user_id: userId,
      name: input.name.trim(),
      kind: input.kind,
      icon: input.icon,
      color: input.color,
      is_default: false,
      subcategories: input.subcategories ?? [],
      created_at: new Date().toISOString(),
    }
    this.state.categories.push(cat)
    this.persist()
    return structuredClone(cat)
  }

  async deleteCategory(_userId: string, id: string): Promise<void> {
    this.state.categories = this.state.categories.filter((c) => c.id !== id)
    this.persist()
  }

  async createPaymentMethod(
    userId: string,
    input: { name: string; method_type: PaymentMethod['method_type']; linked_account_id?: string | null },
  ): Promise<PaymentMethod> {
    const pm: PaymentMethod = {
      id: makeId('pm'),
      user_id: userId,
      name: input.name.trim(),
      method_type: input.method_type,
      linked_account_id: input.linked_account_id ?? null,
      is_default: false,
      is_active: true,
      created_at: new Date().toISOString(),
    }
    this.state.paymentMethods.push(pm)
    this.persist()
    return structuredClone(pm)
  }

  async togglePaymentMethod(_userId: string, id: string, is_active: boolean): Promise<void> {
    this.state.paymentMethods = this.state.paymentMethods.map((pm) =>
      pm.id === id ? { ...pm, is_active } : pm,
    )
    this.persist()
  }

  async updatePaymentMethodLink(
    _userId: string,
    id: string,
    linkedAccountId: string | null,
  ): Promise<void> {
    this.state.paymentMethods = this.state.paymentMethods.map((pm) =>
      pm.id === id ? { ...pm, linked_account_id: linkedAccountId } : pm,
    )
    this.persist()
  }

  async createCreditCard(userId: string, input: CreditCardInput): Promise<CreditCard> {
    const now = new Date().toISOString()
    const card: CreditCard = {
      id: makeId('cc'),
      user_id: userId,
      bank_name: input.bank_name.trim(),
      card_nickname: input.card_nickname.trim(),
      masked_card_number: input.masked_card_number?.trim() || null,
      credit_limit: Number(input.credit_limit),
      outstanding_balance: Number(input.outstanding_balance ?? 0),
      billing_day: Number(input.billing_day),
      due_day: Number(input.due_day),
      color: input.color,
      is_archived: false,
      created_at: now,
      updated_at: now,
    }
    this.state.creditCards = [...(this.state.creditCards ?? []), card]
    this.reconcileAll()
    this.persist()
    return structuredClone(card)
  }

  async updateCreditCard(
    _userId: string,
    id: string,
    patch: Partial<CreditCardInput> & { is_archived?: boolean },
  ): Promise<CreditCard> {
    const cards = this.state.creditCards ?? []
    const idx = cards.findIndex((c) => c.id === id)
    if (idx === -1) throw new Error('Credit card not found')
    cards[idx] = {
      ...cards[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    }
    this.state.creditCards = cards
    this.reconcileAll()
    this.persist()
    return structuredClone(cards[idx])
  }

  async deleteCreditCard(_userId: string, id: string): Promise<void> {
    const used = this.state.transactions.some((t) => t.credit_card_id === id)
    if (used) {
      throw new Error('Cannot delete credit card with linked transactions. Archive it instead.')
    }
    this.state.creditCards = (this.state.creditCards ?? []).filter((c) => c.id !== id)
    this.persist()
  }

  async repayCreditCard(
    userId: string,
    input: {
      credit_card_id: string
      account_id: string
      amount: number
      tx_date: string
      notes?: string | null
      idempotency_key: string
    },
  ): Promise<Transaction> {
    const card = (this.state.creditCards ?? []).find((c) => c.id === input.credit_card_id)
    if (!card) throw new Error('Credit card not found')
    return this.createTransaction(userId, {
      type: 'cc_repayment',
      amount: input.amount,
      title: `Card Bill Payment - ${card.card_nickname}`,
      category_name: 'Credit Card Repayment',
      tx_date: input.tx_date,
      tx_time: '12:00',
      payment_method_name: 'Bank Transfer',
      account_id: input.account_id,
      credit_card_id: input.credit_card_id,
      notes: input.notes ?? `Bill payment for ${card.bank_name} ${card.card_nickname}`,
      idempotency_key: input.idempotency_key,
    })
  }

  async recordBalanceAdjustment(
    userId: string,
    input: BalanceAdjustmentInput,
  ): Promise<BalanceAdjustment> {
    const acc = this.state.accounts.find((a) => a.id === input.account_id)
    if (!acc) throw new Error('Account not found')
    const previous_balance = Math.round(acc.current_balance * 100) / 100
    const actual_balance = Math.round(Number(input.actual_balance) * 100) / 100
    const difference = Math.round((actual_balance - previous_balance) * 100) / 100
    const adj: BalanceAdjustment = {
      id: makeId('adj'),
      user_id: userId,
      account_id: input.account_id,
      previous_balance,
      actual_balance,
      difference,
      reason: input.reason.trim(),
      adjusted_at: new Date().toISOString(),
    }
    this.state.balanceAdjustments = [adj, ...(this.state.balanceAdjustments ?? [])]
    this.reconcileAll()
    this.persist()
    return structuredClone(adj)
  }

  async upsertMonthlyBudget(
    userId: string,
    monthKey: string,
    input: BudgetConfigInput,
  ): Promise<Budget> {
    const now = new Date().toISOString()
    const idx = this.state.budgets.findIndex(
      (b) => b.month_key === monthKey && !b.category_id,
    )
    const row: Budget = {
      id: idx >= 0 ? this.state.budgets[idx].id : makeId('bud'),
      user_id: userId,
      month_key: monthKey,
      monthly_income_plan: Number(input.monthly_income_plan),
      monthly_expense_limit: Number(input.monthly_expense_limit),
      monthly_savings_target: Number(input.monthly_savings_target),
      daily_limit_override: input.daily_limit_override ?? null,
      category_id: null,
      category_name: null,
      category_limit: 0,
      created_at: idx >= 0 ? this.state.budgets[idx].created_at : now,
      updated_at: now,
    }
    if (idx >= 0) this.state.budgets[idx] = row
    else this.state.budgets.push(row)
    this.persist()
    return structuredClone(row)
  }

  async upsertCategoryBudget(
    userId: string,
    monthKey: string,
    categoryId: string,
    categoryName: string,
    limit: number,
  ): Promise<Budget> {
    const now = new Date().toISOString()
    const idx = this.state.budgets.findIndex(
      (b) => b.month_key === monthKey && (b.category_id === categoryId || b.category_name === categoryName),
    )
    const row: Budget = {
      id: idx >= 0 ? this.state.budgets[idx].id : makeId('budcat'),
      user_id: userId,
      month_key: monthKey,
      monthly_income_plan: 0,
      monthly_expense_limit: 0,
      monthly_savings_target: 0,
      category_id: categoryId,
      category_name: categoryName,
      category_limit: Number(limit),
      created_at: idx >= 0 ? this.state.budgets[idx].created_at : now,
      updated_at: now,
    }
    if (idx >= 0) this.state.budgets[idx] = row
    else this.state.budgets.push(row)
    this.persist()
    return structuredClone(row)
  }

  async deleteCategoryBudget(_userId: string, id: string): Promise<void> {
    this.state.budgets = this.state.budgets.filter((b) => b.id !== id)
    this.persist()
  }

  async createSavingsGoal(userId: string, input: SavingsGoalInput): Promise<SavingsGoal> {
    const now = new Date().toISOString()
    const goal: SavingsGoal = {
      id: makeId('goal'),
      user_id: userId,
      name: input.name,
      category: input.category,
      target_amount: Number(input.target_amount),
      current_amount: 0,
      target_date: input.target_date || null,
      linked_account_id: input.linked_account_id || null,
      status: 'active',
      created_at: now,
      updated_at: now,
    }
    this.state.savingsGoals.push(goal)
    this.persist()
    return structuredClone(goal)
  }

  async deleteSavingsGoal(_userId: string, id: string): Promise<void> {
    this.state.savingsGoals = this.state.savingsGoals.filter((g) => g.id !== id)
    this.state.savingsContributions = this.state.savingsContributions.filter(
      (c) => c.goal_id !== id,
    )
    this.state.accounts = reconcileAccountBalances(
      this.state.accounts,
      this.state.transactions,
      this.state.savingsContributions,
    )
    this.persist()
  }

  async addSavingsContribution(
    userId: string,
    input: SavingsContributionInput,
  ): Promise<SavingsContribution> {
    const c: SavingsContribution = {
      id: makeId('sc'),
      user_id: userId,
      goal_id: input.goal_id,
      amount: Number(input.amount),
      source_account_id: input.source_account_id || null,
      destination_account_id: input.destination_account_id || null,
      contribution_date: input.contribution_date,
      notes: input.notes ?? null,
      created_at: new Date().toISOString(),
    }
    this.state.savingsContributions.unshift(c)
    this.state.savingsGoals = this.state.savingsGoals.map((g) => {
      if (g.id !== input.goal_id) return g
      const next = Number(g.current_amount) + Number(input.amount)
      return {
        ...g,
        current_amount: next,
        status: next >= g.target_amount ? 'completed' : g.status,
        updated_at: new Date().toISOString(),
      }
    })
    this.state.accounts = reconcileAccountBalances(
      this.state.accounts,
      this.state.transactions,
      this.state.savingsContributions,
    )
    this.persist()
    return structuredClone(c)
  }

  async createRecurringPayment(
    userId: string,
    input: RecurringPaymentInput,
  ): Promise<RecurringPayment> {
    const now = new Date().toISOString()
    const rec: RecurringPayment = {
      id: makeId('rec'),
      user_id: userId,
      name: input.name,
      category_name: input.category_name,
      bill_type: input.bill_type,
      amount: Number(input.amount),
      frequency: input.frequency,
      due_date: input.due_date,
      status: 'pending',
      account_id: input.account_id || null,
      payment_method_name: input.payment_method_name || null,
      auto_remind_days: Number(input.auto_remind_days ?? 3),
      notes: input.notes ?? null,
      last_paid_date: null,
      created_at: now,
      updated_at: now,
    }
    this.state.recurringPayments.push(rec)
    this.persist()
    return structuredClone(rec)
  }

  async markRecurringPaid(
    userId: string,
    bill: RecurringPayment,
    paidDate: string,
  ): Promise<void> {
    if (bill.account_id) {
      await this.createTransaction(userId, {
        type: 'expense',
        amount: bill.amount,
        title: `${bill.name} (Recurring Bill)`,
        category_name: bill.category_name,
        tx_date: paidDate,
        tx_time: '10:00:00',
        payment_method_name: bill.payment_method_name ?? 'UPI',
        account_id: bill.account_id,
        notes: `Paid recurring ${bill.bill_type}`,
        idempotency_key: `rec-pay-${bill.id}-${bill.due_date}`,
        recurring_payment_id: bill.id,
      })
    }

    const nextDue = advanceDateByFrequency(bill.due_date, bill.frequency)
    this.state.recurringPayments = this.state.recurringPayments.map((r) =>
      r.id === bill.id
        ? {
            ...r,
            last_paid_date: paidDate,
            due_date: nextDue,
            status: 'pending',
            updated_at: new Date().toISOString(),
          }
        : r,
    )
    this.persist()
  }

  async deleteRecurringPayment(_userId: string, id: string): Promise<void> {
    this.state.recurringPayments = this.state.recurringPayments.filter((r) => r.id !== id)
    this.persist()
  }

  async markNotificationRead(_userId: string, id: string): Promise<void> {
    this.state.notifications = this.state.notifications.map((n) =>
      n.id === id ? { ...n, is_read: true } : n,
    )
    this.persist()
  }

  async markAllNotificationsRead(): Promise<void> {
    this.state.notifications = this.state.notifications.map((n) => ({
      ...n,
      is_read: true,
    }))
    this.state.spendingAlerts = (this.state.spendingAlerts ?? []).map((a) => ({
      ...a,
      is_read: true,
    }))
    this.persist()
  }

  async updateSpendingSettings(
    userId: string,
    patch: Partial<SpendingSettings>,
  ): Promise<SpendingSettings> {
    const base = this.state.spendingSettings ?? createDefaultSpendingSettings(userId)
    this.state.spendingSettings = {
      ...base,
      ...patch,
      alert_rules: patch.alert_rules
        ? { ...base.alert_rules, ...patch.alert_rules }
        : base.alert_rules,
      updated_at: new Date().toISOString(),
    }
    this.persist()
    return structuredClone(this.state.spendingSettings)
  }

  async markSpendingAlertRead(_userId: string, id: string): Promise<void> {
    this.state.spendingAlerts = (this.state.spendingAlerts ?? []).map((a) =>
      a.id === id ? { ...a, is_read: true } : a,
    )
    this.persist()
  }

  async dismissSpendingAlert(_userId: string, id: string): Promise<void> {
    this.state.spendingAlerts = (this.state.spendingAlerts ?? []).map((a) =>
      a.id === id ? { ...a, is_dismissed: true, is_read: true } : a,
    )
    this.persist()
  }

  async createAccountReservation(
    userId: string,
    input: { account_id: string; label: string; amount: number; reservation_type: AccountReservation['reservation_type'] },
  ): Promise<AccountReservation> {
    const now = new Date().toISOString()
    const row: AccountReservation = {
      id: makeId('res'),
      user_id: userId,
      account_id: input.account_id,
      label: input.label.trim(),
      amount: Number(input.amount),
      reservation_type: input.reservation_type,
      recurring_payment_id: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    }
    this.state.accountReservations = [row, ...(this.state.accountReservations ?? [])]
    this.persist()
    return structuredClone(row)
  }

  async deleteAccountReservation(_userId: string, id: string): Promise<void> {
    this.state.accountReservations = (this.state.accountReservations ?? []).filter(
      (r) => r.id !== id,
    )
    this.persist()
  }

  async syncDailySpendingState(userId: string, dataset: FinanceDataset): Promise<void> {
    const todayIST = getTodayIST()
    const calc = calculateDailyAllowanceSystem(dataset, todayIST)
    const now = new Date().toISOString()

    // Deduplicated alerts per (alert_date, alert_type)
    this.state.spendingAlerts = mergeDeduplicatedAlerts(
      this.state.spendingAlerts ?? [],
      calc.alertCandidates,
      userId,
    )

    // Upsert today's daily spending summary
    const status: DailySpendingSummary['status'] = calc.isInsufficientBalance
      ? 'insufficient'
      : calc.zoneStatus === 'red'
        ? 'exceeded'
        : calc.zoneStatus === 'orange'
          ? 'warning'
          : 'safe'

    const summaryRow: DailySpendingSummary = {
      id: `sum-${todayIST}`,
      user_id: userId,
      summary_date: todayIST,
      selected_balance: calc.currentSelectedBalance,
      reserved_bills: calc.reservedBills,
      protected_savings: calc.protectedSavings,
      available_spending_balance: calc.safeSpendingBalance,
      daily_limit: calc.dailySpendingLimit,
      spent_amount: calc.spentToday,
      remaining_allowance: calc.remainingDailyAllowance,
      utilization_pct: Math.round(calc.dailyUtilizationPct * 100) / 100,
      status,
      created_at: now,
      updated_at: now,
    }

    const existingIdx = (this.state.dailySpendingSummaries ?? []).findIndex(
      (s) => s.summary_date === todayIST,
    )
    if (existingIdx >= 0) {
      this.state.dailySpendingSummaries[existingIdx] = summaryRow
    } else {
      this.state.dailySpendingSummaries = [
        summaryRow,
        ...(this.state.dailySpendingSummaries ?? []),
      ]
    }
    this.persist()
  }

  async restoreDatasetBackup(_userId: string, backup: FinanceDataset): Promise<void> {
    const nextAdjustments = backup.balanceAdjustments ?? []
    this.state = {
      ...backup,
      banks: backup.banks?.length ? backup.banks : INDIAN_BANK_DIRECTORY,
      balanceAdjustments: nextAdjustments,
      accounts: reconcileAccountBalances(
        backup.accounts,
        backup.transactions,
        backup.savingsContributions,
        nextAdjustments,
      ),
      creditCards: reconcileCreditCardBalances(
        backup.creditCards ?? [],
        backup.transactions,
      ),
    }
    this.persist()
  }
}

export class SupabaseFinanceRepository implements FinanceRepository {
  mode: 'supabase' = 'supabase'

  private get client() {
    if (!supabase) throw new Error('Supabase client is not configured.')
    return supabase
  }

  /**
   * Always verifies the authenticated JWT with Supabase Auth and rejects
   * any mismatched or spoofed userId supplied by client state.
   */
  private async requireAuthUid(expectedUserId?: string): Promise<string> {
    const { data, error } = await this.client.auth.getUser()
    if (error || !data.user) {
      throw new Error('Authentication required: session is missing or expired.')
    }
    if (expectedUserId && expectedUserId !== data.user.id) {
      throw new Error('Forbidden: requested user_id does not match authenticated user.')
    }
    return data.user.id
  }

  async fetchDataset(userId: string): Promise<FinanceDataset> {
    const authUid = await this.requireAuthUid(userId)
    const db = this.client
    const [
      profileRes,
      banksRes,
      accountsRes,
      pmRes,
      catRes,
      txRes,
      budgetRes,
      goalRes,
      contribRes,
      recRes,
      notifRes,
      settingsRes,
      alertsRes,
      summariesRes,
      reservationsRes,
      creditCardsRes,
      adjustmentsRes,
    ] = await Promise.all([
      db.from('profiles').select('*').eq('id', authUid).single(),
      db.from('banks').select('*').order('is_popular', { ascending: false }).order('name', { ascending: true }),
      db.from('accounts').select('*').eq('user_id', authUid).order('created_at', { ascending: true }),
      db.from('payment_methods').select('*').eq('user_id', authUid).order('created_at', { ascending: true }),
      db.from('categories').select('*').eq('user_id', authUid).order('name', { ascending: true }),
      db.from('transactions').select('*').eq('user_id', authUid).order('tx_date', { ascending: false }).order('tx_time', { ascending: false }),
      db.from('budgets').select('*').eq('user_id', authUid),
      db.from('savings_goals').select('*').eq('user_id', authUid).order('created_at', { ascending: true }),
      db.from('savings_contributions').select('*').eq('user_id', authUid).order('contribution_date', { ascending: false }),
      db.from('recurring_payments').select('*').eq('user_id', authUid).order('due_date', { ascending: true }),
      db.from('notifications').select('*').eq('user_id', authUid).order('created_at', { ascending: false }).limit(25),
      db.from('spending_settings').select('*').eq('user_id', authUid).maybeSingle(),
      db.from('spending_alerts').select('*').eq('user_id', authUid).order('alert_date', { ascending: false }).order('created_at', { ascending: false }).limit(50),
      db.from('daily_spending_summaries').select('*').eq('user_id', authUid).order('summary_date', { ascending: false }).limit(31),
      db.from('account_reservations').select('*').eq('user_id', authUid).order('created_at', { ascending: false }),
      db.from('credit_cards').select('*').eq('user_id', authUid).order('created_at', { ascending: true }),
      db.from('balance_adjustments').select('*').eq('user_id', authUid).order('adjusted_at', { ascending: false }),
    ])

    if (profileRes.error) throw profileRes.error

    const banksData = (banksRes.data ?? []) as IndianBank[]
    return {
      profile: profileRes.data as Profile,
      banks: banksData.length > 0 ? banksData : INDIAN_BANK_DIRECTORY,
      accounts: (accountsRes.data ?? []) as Account[],
      creditCards: (creditCardsRes.data ?? []) as CreditCard[],
      balanceAdjustments: (adjustmentsRes.data ?? []) as BalanceAdjustment[],
      paymentMethods: (pmRes.data ?? []) as PaymentMethod[],
      categories: (catRes.data ?? []) as Category[],
      transactions: (txRes.data ?? []) as Transaction[],
      budgets: (budgetRes.data ?? []) as Budget[],
      savingsGoals: (goalRes.data ?? []) as SavingsGoal[],
      savingsContributions: (contribRes.data ?? []) as SavingsContribution[],
      recurringPayments: (recRes.data ?? []) as RecurringPayment[],
      notifications: (notifRes.data ?? []) as AppNotification[],
      spendingSettings: (settingsRes.data as SpendingSettings | null) ?? createDefaultSpendingSettings(authUid),
      spendingAlerts: (alertsRes.data ?? []) as SpendingAlert[],
      dailySpendingSummaries: (summariesRes.data ?? []) as DailySpendingSummary[],
      accountReservations: (reservationsRes.data ?? []) as AccountReservation[],
    }
  }

  async updateProfile(userId: string, patch: Partial<Profile>): Promise<Profile> {
    const authUid = await this.requireAuthUid(userId)
    const { id: _ignoredId, email: _ignoredEmail, ...safePatch } = patch
    const { data, error } = await this.client
      .from('profiles')
      .update(safePatch)
      .eq('id', authUid)
      .select('*')
      .single()
    if (error) throw error
    return data as Profile
  }

  private async uploadReceipt(authUid: string, file: File): Promise<string> {
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    if (!allowedTypes.has(file.type)) {
      throw new Error('Unsupported receipt file type. Allowed: JPEG, PNG, WebP, PDF.')
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Receipt file exceeds 5 MB limit.')
    }
    const ext = (file.name.split('.').pop() || 'bin').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
    const path = `${authUid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    const { error } = await this.client.storage.from('receipts').upload(path, file, {
      upsert: false,
      contentType: file.type,
    })
    if (error) throw error
    return path
  }

  async createTransaction(
    userId: string,
    input: TransactionInput & { idempotency_key: string; receiptFile?: File | null; recurring_payment_id?: string | null },
  ): Promise<Transaction> {
    const authUid = await this.requireAuthUid(userId)
    const amount = Number(input.amount)
    if ((input.type === 'transfer' || input.type === 'cc_repayment') && input.account_id) {
      const { data: srcAcc, error: srcErr } = await this.client
        .from('accounts')
        .select('name, current_balance, allow_overdraft')
        .eq('id', input.account_id)
        .eq('user_id', authUid)
        .single()
      if (srcErr) throw srcErr
      if (srcAcc && !srcAcc.allow_overdraft && amount > Number(srcAcc.current_balance)) {
        throw new Error(
          `Insufficient balance in ${srcAcc.name} (Available: ₹${Number(srcAcc.current_balance).toLocaleString('en-IN')}). Enable overdraft or lower the amount.`,
        )
      }
    }

    let receipt_path: string | null = null
    if (input.receiptFile) {
      receipt_path = await this.uploadReceipt(authUid, input.receiptFile)
    }
    const isCardExpense = input.type === 'expense' && Boolean(input.credit_card_id)
    const payload = {
      user_id: authUid,
      type: input.type,
      amount,
      title: input.title,
      category_name: input.category_name,
      subcategory: input.subcategory ?? null,
      income_source: input.income_source ?? null,
      tx_date: input.tx_date,
      tx_time: input.tx_time.length === 5 ? `${input.tx_time}:00` : input.tx_time,
      payment_method_name: input.payment_method_name ?? null,
      account_id: isCardExpense ? null : (input.account_id ?? null),
      to_account_id: input.type === 'transfer' ? (input.to_account_id ?? null) : null,
      credit_card_id:
        input.type === 'cc_repayment' || isCardExpense ? (input.credit_card_id ?? null) : null,
      notes: input.notes ?? null,
      receipt_path,
      idempotency_key: input.idempotency_key,
      recurring_payment_id: input.recurring_payment_id ?? null,
    }
    const { data, error } = await this.client
      .from('transactions')
      .insert(payload)
      .select('*')
      .single()
    if (error) throw error
    return data as Transaction
  }

  async updateTransaction(
    userId: string,
    id: string,
    input: TransactionInput & { receiptFile?: File | null },
  ): Promise<Transaction> {
    const authUid = await this.requireAuthUid(userId)
    const isCardExpense = input.type === 'expense' && Boolean(input.credit_card_id)
    const patch: Record<string, unknown> = {
      type: input.type,
      amount: Number(input.amount),
      title: input.title,
      category_name: input.category_name,
      subcategory: input.subcategory ?? null,
      income_source: input.income_source ?? null,
      tx_date: input.tx_date,
      tx_time: input.tx_time.length === 5 ? `${input.tx_time}:00` : input.tx_time,
      payment_method_name: input.payment_method_name ?? null,
      account_id: isCardExpense ? null : (input.account_id ?? null),
      to_account_id: input.type === 'transfer' ? (input.to_account_id ?? null) : null,
      credit_card_id:
        input.type === 'cc_repayment' || isCardExpense ? (input.credit_card_id ?? null) : null,
      notes: input.notes ?? null,
    }
    if (input.receiptFile) {
      patch.receipt_path = await this.uploadReceipt(authUid, input.receiptFile)
    }
    const { data, error } = await this.client
      .from('transactions')
      .update(patch)
      .eq('id', id)
      .eq('user_id', authUid)
      .select('*')
      .single()
    if (error) throw error
    return data as Transaction
  }

  async deleteTransaction(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async getReceiptUrl(receiptPath: string): Promise<string | null> {
    if (!receiptPath || receiptPath.startsWith('demo-receipt:')) return null
    const authUid = await this.requireAuthUid()
    if (receiptPath.includes('..') || !receiptPath.startsWith(`${authUid}/`)) {
      throw new Error('Forbidden: receipt does not belong to authenticated user.')
    }
    const { data, error } = await this.client.storage
      .from('receipts')
      .createSignedUrl(receiptPath, 60)
    if (error) return null
    return data.signedUrl
  }

  async createAccount(userId: string, input: AccountInput): Promise<Account> {
    const authUid = await this.requireAuthUid(userId)
    const masked =
      input.masked_account_number?.trim() || maskAccountNumber(input.last_four)
    const { data, error } = await this.client
      .from('accounts')
      .insert({
        user_id: authUid,
        name: input.name,
        account_type: input.account_type,
        opening_balance: Number(input.opening_balance),
        current_balance: Number(input.opening_balance),
        institution: input.bank_name?.trim() || input.institution?.trim() || null,
        bank_id: asUuidOrNull(input.bank_id),
        bank_name: input.bank_name?.trim() || input.institution?.trim() || null,
        account_subtype: input.account_subtype ?? 'savings',
        account_holder_name: input.account_holder_name?.trim() || null,
        last_four: input.last_four?.trim() || null,
        masked_account_number: masked,
        ifsc_code: input.ifsc_code?.trim().toUpperCase() || null,
        branch_name: input.branch_name?.trim() || null,
        allow_overdraft: Boolean(input.allow_overdraft),
        include_in_daily_calc: input.include_in_daily_calc ?? true,
        color: input.color,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as Account
  }

  async updateAccount(
    userId: string,
    id: string,
    patch: Partial<AccountInput> & { is_archived?: boolean },
  ): Promise<Account> {
    const authUid = await this.requireAuthUid(userId)
    const cleanPatch: Record<string, unknown> = { ...patch }
    if (patch.bank_id !== undefined) {
      cleanPatch.bank_id = asUuidOrNull(patch.bank_id)
    }
    if (patch.bank_name !== undefined) {
      cleanPatch.bank_name = patch.bank_name?.trim() || null
      cleanPatch.institution = patch.bank_name?.trim() || patch.institution?.trim() || null
    }
    if (patch.ifsc_code !== undefined) {
      cleanPatch.ifsc_code = patch.ifsc_code?.trim().toUpperCase() || null
    }
    if (patch.last_four !== undefined && patch.masked_account_number === undefined) {
      cleanPatch.masked_account_number = maskAccountNumber(patch.last_four)
    }
    const { data, error } = await this.client
      .from('accounts')
      .update(cleanPatch)
      .eq('id', id)
      .eq('user_id', authUid)
      .select('*')
      .single()
    if (error) throw error
    if (patch.opening_balance !== undefined) {
      await this.reconcileAccounts()
    }
    return data as Account
  }

  async deleteAccount(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('accounts')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async reconcileAccounts(): Promise<void> {
    await this.requireAuthUid()
    const { error } = await this.client.rpc('reconcile_user_account_balances')
    if (error) throw error
  }

  async createCategory(
    userId: string,
    input: { name: string; kind: 'expense' | 'income'; icon: string; color: string; subcategories?: string[] },
  ): Promise<Category> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('categories')
      .insert({
        user_id: authUid,
        name: input.name.trim(),
        kind: input.kind,
        icon: input.icon,
        color: input.color,
        is_default: false,
        subcategories: input.subcategories ?? [],
      })
      .select('*')
      .single()
    if (error) throw error
    return data as Category
  }

  async deleteCategory(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('categories')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async createPaymentMethod(
    userId: string,
    input: { name: string; method_type: PaymentMethod['method_type']; linked_account_id?: string | null },
  ): Promise<PaymentMethod> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('payment_methods')
      .insert({
        user_id: authUid,
        name: input.name.trim(),
        method_type: input.method_type,
        linked_account_id: input.linked_account_id ?? null,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as PaymentMethod
  }

  async togglePaymentMethod(userId: string, id: string, is_active: boolean): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('payment_methods')
      .update({ is_active })
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async updatePaymentMethodLink(
    userId: string,
    id: string,
    linkedAccountId: string | null,
  ): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('payment_methods')
      .update({ linked_account_id: linkedAccountId })
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async createCreditCard(userId: string, input: CreditCardInput): Promise<CreditCard> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('credit_cards')
      .insert({
        user_id: authUid,
        bank_name: input.bank_name.trim(),
        card_nickname: input.card_nickname.trim(),
        masked_card_number: input.masked_card_number?.trim() || null,
        credit_limit: Number(input.credit_limit),
        outstanding_balance: Number(input.outstanding_balance ?? 0),
        billing_day: Number(input.billing_day),
        due_day: Number(input.due_day),
        color: input.color,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as CreditCard
  }

  async updateCreditCard(
    userId: string,
    id: string,
    patch: Partial<CreditCardInput> & { is_archived?: boolean },
  ): Promise<CreditCard> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('credit_cards')
      .update(patch)
      .eq('id', id)
      .eq('user_id', authUid)
      .select('*')
      .single()
    if (error) throw error
    return data as CreditCard
  }

  async deleteCreditCard(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('credit_cards')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async repayCreditCard(
    userId: string,
    input: {
      credit_card_id: string
      account_id: string
      amount: number
      tx_date: string
      notes?: string | null
      idempotency_key: string
    },
  ): Promise<Transaction> {
    const authUid = await this.requireAuthUid(userId)
    const { data: card, error: cardErr } = await this.client
      .from('credit_cards')
      .select('bank_name, card_nickname')
      .eq('id', input.credit_card_id)
      .eq('user_id', authUid)
      .single()
    if (cardErr) throw cardErr
    return this.createTransaction(authUid, {
      type: 'cc_repayment',
      amount: input.amount,
      title: `Card Bill Payment - ${card.card_nickname}`,
      category_name: 'Credit Card Repayment',
      tx_date: input.tx_date,
      tx_time: '12:00',
      payment_method_name: 'Bank Transfer',
      account_id: input.account_id,
      credit_card_id: input.credit_card_id,
      notes: input.notes ?? `Bill payment for ${card.bank_name} ${card.card_nickname}`,
      idempotency_key: input.idempotency_key,
    })
  }

  async recordBalanceAdjustment(
    userId: string,
    input: BalanceAdjustmentInput,
  ): Promise<BalanceAdjustment> {
    const authUid = await this.requireAuthUid(userId)
    const { data: acc, error: accErr } = await this.client
      .from('accounts')
      .select('current_balance')
      .eq('id', input.account_id)
      .eq('user_id', authUid)
      .single()
    if (accErr) throw accErr

    const previous_balance = Math.round(Number(acc.current_balance) * 100) / 100
    const actual_balance = Math.round(Number(input.actual_balance) * 100) / 100
    const difference = Math.round((actual_balance - previous_balance) * 100) / 100

    const { data, error } = await this.client
      .from('balance_adjustments')
      .insert({
        user_id: authUid,
        account_id: input.account_id,
        previous_balance,
        actual_balance,
        difference,
        reason: input.reason.trim(),
      })
      .select('*')
      .single()
    if (error) throw error
    await this.reconcileAccounts()
    return data as BalanceAdjustment
  }

  async upsertMonthlyBudget(
    userId: string,
    monthKey: string,
    input: BudgetConfigInput,
  ): Promise<Budget> {
    const authUid = await this.requireAuthUid(userId)
    const existing = await this.client
      .from('budgets')
      .select('id')
      .eq('user_id', authUid)
      .eq('month_key', monthKey)
      .is('category_id', null)
      .maybeSingle()

    const payload = {
      user_id: authUid,
      month_key: monthKey,
      monthly_income_plan: Number(input.monthly_income_plan),
      monthly_expense_limit: Number(input.monthly_expense_limit),
      monthly_savings_target: Number(input.monthly_savings_target),
      daily_limit_override: input.daily_limit_override ?? null,
      category_id: null,
      category_name: null,
      category_limit: 0,
    }

    if (existing.data?.id) {
      const { data, error } = await this.client
        .from('budgets')
        .update(payload)
        .eq('id', existing.data.id)
        .eq('user_id', authUid)
        .select('*')
        .single()
      if (error) throw error
      return data as Budget
    }
    const { data, error } = await this.client
      .from('budgets')
      .insert(payload)
      .select('*')
      .single()
    if (error) throw error
    return data as Budget
  }

  async upsertCategoryBudget(
    userId: string,
    monthKey: string,
    categoryId: string,
    categoryName: string,
    limit: number,
  ): Promise<Budget> {
    const authUid = await this.requireAuthUid(userId)
    const existing = await this.client
      .from('budgets')
      .select('id')
      .eq('user_id', authUid)
      .eq('month_key', monthKey)
      .eq('category_id', categoryId)
      .maybeSingle()

    const payload = {
      user_id: authUid,
      month_key: monthKey,
      category_id: categoryId,
      category_name: categoryName,
      category_limit: Number(limit),
    }

    if (existing.data?.id) {
      const { data, error } = await this.client
        .from('budgets')
        .update(payload)
        .eq('id', existing.data.id)
        .eq('user_id', authUid)
        .select('*')
        .single()
      if (error) throw error
      return data as Budget
    }
    const { data, error } = await this.client
      .from('budgets')
      .insert(payload)
      .select('*')
      .single()
    if (error) throw error
    return data as Budget
  }

  async deleteCategoryBudget(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('budgets')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async createSavingsGoal(userId: string, input: SavingsGoalInput): Promise<SavingsGoal> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('savings_goals')
      .insert({
        user_id: authUid,
        name: input.name,
        category: input.category,
        target_amount: Number(input.target_amount),
        target_date: input.target_date || null,
        linked_account_id: input.linked_account_id || null,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as SavingsGoal
  }

  async deleteSavingsGoal(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('savings_goals')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async addSavingsContribution(
    userId: string,
    input: SavingsContributionInput,
  ): Promise<SavingsContribution> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('savings_contributions')
      .insert({
        user_id: authUid,
        goal_id: input.goal_id,
        amount: Number(input.amount),
        source_account_id: input.source_account_id || null,
        destination_account_id: input.destination_account_id || null,
        contribution_date: input.contribution_date,
        notes: input.notes ?? null,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as SavingsContribution
  }

  async createRecurringPayment(
    userId: string,
    input: RecurringPaymentInput,
  ): Promise<RecurringPayment> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('recurring_payments')
      .insert({
        user_id: authUid,
        name: input.name,
        category_name: input.category_name,
        bill_type: input.bill_type,
        amount: Number(input.amount),
        frequency: input.frequency,
        due_date: input.due_date,
        account_id: input.account_id || null,
        payment_method_name: input.payment_method_name || null,
        auto_remind_days: Number(input.auto_remind_days ?? 3),
        notes: input.notes ?? null,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as RecurringPayment
  }

  async markRecurringPaid(
    userId: string,
    bill: RecurringPayment,
    paidDate: string,
  ): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    if (bill.account_id) {
      await this.createTransaction(authUid, {
        type: 'expense',
        amount: bill.amount,
        title: `${bill.name} (Recurring Bill)`,
        category_name: bill.category_name,
        tx_date: paidDate,
        tx_time: '10:00:00',
        payment_method_name: bill.payment_method_name ?? 'UPI',
        account_id: bill.account_id,
        notes: `Paid recurring ${bill.bill_type}`,
        idempotency_key: `rec-pay-${bill.id}-${bill.due_date}`,
        recurring_payment_id: bill.id,
      })
    }

    const nextDue = advanceDateByFrequency(bill.due_date, bill.frequency)
    const { error } = await this.client
      .from('recurring_payments')
      .update({
        last_paid_date: paidDate,
        due_date: nextDue,
        status: 'pending',
      })
      .eq('id', bill.id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async deleteRecurringPayment(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('recurring_payments')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async markNotificationRead(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const [{ error }, { error: alertErr }] = await Promise.all([
      this.client.from('notifications').update({ is_read: true }).eq('user_id', authUid),
      this.client.from('spending_alerts').update({ is_read: true }).eq('user_id', authUid),
    ])
    if (error) throw error
    if (alertErr) throw alertErr
  }

  async updateSpendingSettings(
    userId: string,
    patch: Partial<SpendingSettings>,
  ): Promise<SpendingSettings> {
    const authUid = await this.requireAuthUid(userId)
    const { id: _ignoredId, user_id: _ignoredUid, ...safePatch } = patch
    const payload = { ...safePatch, user_id: authUid }
    const { data, error } = await this.client
      .from('spending_settings')
      .upsert(payload, { onConflict: 'user_id' })
      .select('*')
      .single()
    if (error) throw error
    return data as SpendingSettings
  }

  async markSpendingAlertRead(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('spending_alerts')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async dismissSpendingAlert(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('spending_alerts')
      .update({ is_dismissed: true, is_read: true })
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async createAccountReservation(
    userId: string,
    input: { account_id: string; label: string; amount: number; reservation_type: AccountReservation['reservation_type'] },
  ): Promise<AccountReservation> {
    const authUid = await this.requireAuthUid(userId)
    const { data, error } = await this.client
      .from('account_reservations')
      .insert({
        user_id: authUid,
        account_id: input.account_id,
        label: input.label.trim(),
        amount: Number(input.amount),
        reservation_type: input.reservation_type,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as AccountReservation
  }

  async deleteAccountReservation(userId: string, id: string): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const { error } = await this.client
      .from('account_reservations')
      .delete()
      .eq('id', id)
      .eq('user_id', authUid)
    if (error) throw error
  }

  async syncDailySpendingState(userId: string, dataset: FinanceDataset): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const todayIST = getTodayIST()
    const calc = calculateDailyAllowanceSystem(dataset, todayIST)

    const status: DailySpendingSummary['status'] = calc.isInsufficientBalance
      ? 'insufficient'
      : calc.zoneStatus === 'red'
        ? 'exceeded'
        : calc.zoneStatus === 'orange'
          ? 'warning'
          : 'safe'

    await this.client.from('daily_spending_summaries').upsert(
      {
        user_id: authUid,
        summary_date: todayIST,
        selected_balance: calc.currentSelectedBalance,
        reserved_bills: calc.reservedBills,
        protected_savings: calc.protectedSavings,
        available_spending_balance: calc.safeSpendingBalance,
        daily_limit: calc.dailySpendingLimit,
        spent_amount: calc.spentToday,
        remaining_allowance: calc.remainingDailyAllowance,
        utilization_pct: Math.round(calc.dailyUtilizationPct * 100) / 100,
        status,
      },
      { onConflict: 'user_id,summary_date' },
    )

    if (calc.alertCandidates.length > 0) {
      await this.client.from('spending_alerts').upsert(
        calc.alertCandidates.map((c) => ({
          user_id: authUid,
          alert_date: c.alert_date,
          alert_type: c.alert_type,
          severity: c.severity,
          title: c.title,
          message: c.message,
          metric_value: c.metric_value,
        })),
        { onConflict: 'user_id,alert_date,alert_type', ignoreDuplicates: true },
      )
    }
  }

  async restoreDatasetBackup(userId: string, backup: FinanceDataset): Promise<void> {
    const authUid = await this.requireAuthUid(userId)
    const db = this.client
    await db
      .from('profiles')
      .update({
        full_name: backup.profile.full_name,
        monthly_income_target: backup.profile.monthly_income_target,
        monthly_expense_budget: backup.profile.monthly_expense_budget,
        monthly_savings_target: backup.profile.monthly_savings_target,
        daily_spending_target: backup.profile.daily_spending_target,
        daily_target_mode: backup.profile.daily_target_mode,
        rollover_unused_daily: backup.profile.rollover_unused_daily,
      })
      .eq('id', authUid)

    for (const acc of backup.accounts) {
      const { user_id: _u, ...rest } = acc
      await db
        .from('accounts')
        .upsert({ ...rest, user_id: authUid }, { onConflict: 'id' })
    }
    for (const cat of backup.categories) {
      const { user_id: _u, ...rest } = cat
      await db
        .from('categories')
        .upsert({ ...rest, user_id: authUid }, { onConflict: 'user_id,name,kind' })
    }
    for (const tx of backup.transactions) {
      const safeReceipt =
        tx.receipt_path &&
        !tx.receipt_path.includes('..') &&
        tx.receipt_path.startsWith(`${authUid}/`)
          ? tx.receipt_path
          : null
      const { user_id: _u, ...rest } = tx
      await db
        .from('transactions')
        .upsert({ ...rest, user_id: authUid, receipt_path: safeReceipt }, { onConflict: 'id' })
    }
    await this.reconcileAccounts()
  }
}
