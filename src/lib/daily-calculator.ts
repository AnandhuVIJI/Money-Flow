import { getEffectiveMonthlyBudgetConfig } from '@/lib/finance-engine'
import {
  formatINR,
  getDaysInMonth,
  getMonthKey,
  getTodayIST,
} from '@/lib/format'
import type {
  Account,
  FinanceDataset,
  RecurringPayment,
  SpendingAlert,
  SpendingAlertRules,
  SpendingAlertType,
  SpendingSettings,
  Transaction,
} from '@/types/finance'

export type DailyZoneStatus = 'green' | 'orange' | 'red'

export interface AccountBalanceMonitorItem {
  account: Account
  includedInCalculation: boolean
  currentBalance: number
  reservedBillAmount: number
  availableBalance: number
  todaySpent: number
  recommendedDailyForAccount: number
  recentTransactions: Transaction[]
}

export interface MonthlyForecastResult {
  averageDailySpending: number
  currentMonthlySpending: number
  estimatedMonthEndExpenses: number
  projectedRemainingSpending: number
  currentSelectedBalance: number
  estimatedMonthEndBalance: number
  estimatedMonthlySavings: number
  remainingSafeSpendingAmount: number
}

export interface SmartRecommendation {
  id: string
  title: string
  detail: string
  tone: 'positive' | 'warning' | 'danger' | 'neutral'
}

export interface GeneratedAlertCandidate {
  alert_date: string
  alert_type: SpendingAlertType
  severity: 'info' | 'warning' | 'danger'
  title: string
  message: string
  metric_value: number
}

export interface DailyAllowanceCalculation {
  todayIST: string
  monthKey: string
  daysInMonth: number
  elapsedDays: number
  remainingDays: number
  calculationMode: 'automatic' | 'manual'
  accountScopeMode: 'combined' | 'individual'

  // Core Balances
  currentSelectedBalance: number
  startOfDaySelectedBalance: number
  reservedBills: number
  unpaidBillsList: RecurringPayment[]
  protectedSavings: number
  minimumAccountBalance: number
  rawAvailableBalance: number
  safeSpendingBalance: number
  isInsufficientBalance: boolean

  // Daily Allowance
  recommendedDailyExact: number
  recommendedDailyRounded: number
  dailySpendingLimit: number
  spentToday: number
  remainingDailyAllowance: number
  overspentAmount: number
  dailyUtilizationPct: number
  zoneStatus: DailyZoneStatus
  zoneLabel: string

  // Totals for context
  monthlyIncome: number
  currentMonthlyExpenses: number
  monthlyExpenseBudget: number
  monthlySavingsTarget: number
  actualMonthlySavings: number

  // Breakdowns
  accountMonitors: AccountBalanceMonitorItem[]
  forecast: MonthlyForecastResult
  recommendations: SmartRecommendation[]
  alertCandidates: GeneratedAlertCandidate[]
}

export const DEFAULT_ALERT_RULES: SpendingAlertRules = {
  pct_50: true,
  pct_75: true,
  pct_90: true,
  pct_100: true,
  exceeded: true,
  low_balance: true,
  bills_impact: true,
  savings_at_risk: true,
}

export function createDefaultSpendingSettings(userId: string): SpendingSettings {
  const now = new Date().toISOString()
  return {
    id: 'default-spending-settings',
    user_id: userId,
    calculation_mode: 'automatic',
    account_scope_mode: 'combined',
    manual_daily_limit: 0,
    monthly_spending_limit: 0,
    minimum_account_balance: 0,
    use_monthly_savings_target: true,
    protected_savings_amount: 0,
    reserve_upcoming_bills: true,
    included_account_ids: [],
    alert_rules: { ...DEFAULT_ALERT_RULES },
    created_at: now,
    updated_at: now,
  }
}

export function getRemainingDaysInclusive(monthKey: string, todayIST: string): {
  daysInMonth: number
  elapsedDays: number
  remainingDays: number
} {
  const daysInMonth = getDaysInMonth(monthKey)
  const currentMonthKey = getMonthKey(todayIST)
  const dayNum = Number(todayIST.slice(8, 10))

  if (monthKey === currentMonthKey) {
    const elapsedDays = Math.max(1, dayNum)
    const remainingDays = Math.max(1, daysInMonth - dayNum + 1)
    return { daysInMonth, elapsedDays, remainingDays }
  }
  if (monthKey > currentMonthKey) {
    return { daysInMonth, elapsedDays: 1, remainingDays: daysInMonth }
  }
  return { daysInMonth, elapsedDays: daysInMonth, remainingDays: 1 }
}

export function getSelectedAccounts(
  accounts: Account[],
  settings: SpendingSettings,
): Account[] {
  const active = accounts.filter((a) => !a.is_archived && a.account_type !== 'credit_card')
  if (settings.included_account_ids && settings.included_account_ids.length > 0) {
    const picked = active.filter((a) => settings.included_account_ids.includes(a.id))
    if (picked.length > 0) return picked
  }
  return active.filter((a) => a.include_in_daily_calc !== false)
}

export function calculateDailyAllowanceSystem(
  dataset: FinanceDataset,
  todayIST: string = getTodayIST(),
  monthKeyOverride?: string,
): DailyAllowanceCalculation {
  const monthKey = monthKeyOverride ?? getMonthKey(todayIST)
  const settings = dataset.spendingSettings ?? createDefaultSpendingSettings(dataset.profile.id)
  const { daysInMonth, elapsedDays, remainingDays } = getRemainingDaysInclusive(
    monthKey,
    todayIST,
  )

  const monthEndDate = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`
  const selectedAccounts = getSelectedAccounts(dataset.accounts, settings)
  const selectedIds = new Set(selectedAccounts.map((a) => a.id))

  // Transfers are strictly excluded from expenses & income
  const monthTx = dataset.transactions.filter((t) => t.tx_date.startsWith(monthKey))
  const monthlyIncome = monthTx
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const currentMonthlyExpenses = monthTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const todayExpensesAll = dataset.transactions
    .filter((t) => t.type === 'expense' && t.tx_date === todayIST)
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const todayExpensesSelected = dataset.transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        !t.credit_card_id &&
        t.tx_date === todayIST &&
        Boolean(t.account_id) &&
        selectedIds.has(t.account_id!),
    )
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const currentSelectedBalance = selectedAccounts.reduce(
    (sum, a) => sum + Number(a.current_balance || 0),
    0,
  )

  // Restore start-of-day balance before today's expenses from selected accounts so
  // today's expenses are NOT subtracted twice (once from balance and once from daily allowance)
  const startOfDaySelectedBalance = currentSelectedBalance + todayExpensesSelected

  // Unpaid upcoming bills in the current month only (already paid or advanced bills excluded)
  const unpaidBillsList = settings.reserve_upcoming_bills
    ? dataset.recurringPayments.filter(
        (b) => b.status !== 'paid' && b.due_date <= monthEndDate,
      )
    : []

  const unpaidRecurringTotal = unpaidBillsList.reduce(
    (sum, b) => sum + Number(b.amount || 0),
    0,
  )

  const manualReservationsTotal = (dataset.accountReservations ?? [])
    .filter((r) => r.is_active && selectedIds.has(r.account_id))
    .reduce((sum, r) => sum + Number(r.amount || 0), 0)

  const reservedBills = unpaidRecurringTotal + manualReservationsTotal

  // Budget & Savings target resolution
  const budgetCfg = getEffectiveMonthlyBudgetConfig(
    dataset.budgets,
    dataset.profile,
    monthKey,
  )
  const monthlyExpenseBudget =
    settings.monthly_spending_limit > 0
      ? Number(settings.monthly_spending_limit)
      : budgetCfg.monthlyExpenseBudget
  const monthlySavingsTarget = budgetCfg.monthlySavingsTarget

  const actualMonthlySavings = dataset.savingsContributions
    .filter((c) => c.contribution_date.startsWith(monthKey))
    .reduce((sum, c) => sum + Number(c.amount || 0), 0)

  // Savings contributions transferred OUT of selected accounts into non-selected vaults
  // should not be protected twice against the selected accounts' remaining balance.
  const savingsMovedOutOfSelected = dataset.savingsContributions
    .filter(
      (c) =>
        c.contribution_date.startsWith(monthKey) &&
        c.source_account_id &&
        selectedIds.has(c.source_account_id) &&
        (!c.destination_account_id || !selectedIds.has(c.destination_account_id)),
    )
    .reduce((sum, c) => sum + Number(c.amount || 0), 0)

  const protectedSavings = settings.use_monthly_savings_target
    ? Math.max(0, monthlySavingsTarget - savingsMovedOutOfSelected)
    : Number(settings.protected_savings_amount || 0)

  const minimumAccountBalance = Number(settings.minimum_account_balance || 0)

  // Core Formula: Available Spending Balance = Selected Balance - Reserved Bills - Protected Savings (- Min Balance)
  const rawAvailableBalance =
    startOfDaySelectedBalance - reservedBills - protectedSavings - minimumAccountBalance

  const safeSpendingBalance = Math.max(0, rawAvailableBalance)
  const isInsufficientBalance =
    rawAvailableBalance <= 0 || currentSelectedBalance < minimumAccountBalance

  const recommendedDailyExact =
    safeSpendingBalance > 0 && remainingDays > 0
      ? Math.round((safeSpendingBalance / remainingDays) * 100) / 100
      : 0

  const recommendedDailyRounded = Math.round(recommendedDailyExact)

  const dailySpendingLimit =
    settings.calculation_mode === 'manual'
      ? Math.max(0, Number(settings.manual_daily_limit || 0))
      : recommendedDailyRounded

  const remainingDailyAllowance = dailySpendingLimit - todayExpensesAll
  const overspentAmount = Math.max(0, todayExpensesAll - dailySpendingLimit)

  const dailyUtilizationPct =
    dailySpendingLimit > 0
      ? (todayExpensesAll / dailySpendingLimit) * 100
      : todayExpensesAll > 0
        ? 100
        : 0

  let zoneStatus: DailyZoneStatus = 'green'
  let zoneLabel = 'Within Daily Limit'
  if (overspentAmount > 0 || (isInsufficientBalance && todayExpensesAll > 0)) {
    zoneStatus = 'red'
    zoneLabel = 'Daily Limit Exceeded'
  } else if (dailyUtilizationPct >= 75) {
    zoneStatus = 'orange'
    zoneLabel = dailyUtilizationPct >= 100 ? 'Daily Limit Reached' : '75%+ Daily Limit Used'
  }

  // Individual Account Mode Monitoring
  const accountMonitors: AccountBalanceMonitorItem[] = dataset.accounts
    .filter((a) => !a.is_archived)
    .map((acc) => {
      const accBills = settings.reserve_upcoming_bills
        ? unpaidBillsList
            .filter((b) => b.account_id === acc.id)
            .reduce((s, b) => s + Number(b.amount), 0)
        : 0
      const accManualRes = (dataset.accountReservations ?? [])
        .filter((r) => r.is_active && r.account_id === acc.id)
        .reduce((s, r) => s + Number(r.amount), 0)

      const reservedForAcc = accBills + accManualRes
      const currentBal = Number(acc.current_balance || 0)
      const availForAcc = Math.max(0, currentBal - reservedForAcc)
      const todayAccSpent = dataset.transactions
        .filter(
          (t) =>
            t.type === 'expense' &&
            t.tx_date === todayIST &&
            t.account_id === acc.id,
        )
        .reduce((s, t) => s + Number(t.amount), 0)

      const recentTx = dataset.transactions
        .filter((t) => t.account_id === acc.id || t.to_account_id === acc.id)
        .sort((a, b) => `${b.tx_date} ${b.tx_time}`.localeCompare(`${a.tx_date} ${a.tx_time}`))
        .slice(0, 4)

      return {
        account: acc,
        includedInCalculation: selectedIds.has(acc.id),
        currentBalance: currentBal,
        reservedBillAmount: reservedForAcc,
        availableBalance: availForAcc,
        todaySpent: todayAccSpent,
        recommendedDailyForAccount:
          remainingDays > 0
            ? Math.round(((availForAcc + todayAccSpent) / remainingDays) * 100) / 100
            : 0,
        recentTransactions: recentTx,
      }
    })

  // Monthly Spending Forecast
  const averageDailySpending = elapsedDays > 0 ? currentMonthlyExpenses / elapsedDays : 0
  const projectedRemainingSpending = averageDailySpending * remainingDays
  const estimatedMonthEndExpenses = currentMonthlyExpenses + projectedRemainingSpending
  const estimatedMonthEndBalance = currentSelectedBalance - projectedRemainingSpending
  const estimatedMonthlySavings = Math.max(0, monthlyIncome - estimatedMonthEndExpenses)
  const remainingSafeSpendingAmount = Math.max(
    0,
    currentSelectedBalance - reservedBills - protectedSavings - minimumAccountBalance,
  )

  const forecast: MonthlyForecastResult = {
    averageDailySpending,
    currentMonthlySpending: currentMonthlyExpenses,
    estimatedMonthEndExpenses,
    projectedRemainingSpending,
    currentSelectedBalance,
    estimatedMonthEndBalance,
    estimatedMonthlySavings,
    remainingSafeSpendingAmount,
  }

  // Smart Recommendations strictly from actual records
  const recommendations = buildRecommendations({
    recommendedDailyRounded,
    isInsufficientBalance,
    reservedBills,
    unpaidCount: unpaidBillsList.length,
    monthlyExpenseBudget,
    estimatedMonthEndExpenses,
    protectedSavings,
    estimatedMonthEndBalance,
    dataset,
    todayIST,
    monthKey,
  })

  // Smart Spending Alerts (evaluated against user alert rules)
  const alertCandidates = evaluateAlertCandidates({
    todayIST,
    rules: settings.alert_rules ?? DEFAULT_ALERT_RULES,
    dailySpendingLimit,
    spentToday: todayExpensesAll,
    remainingDailyAllowance,
    overspentAmount,
    dailyUtilizationPct,
    currentSelectedBalance,
    minimumAccountBalance,
    isInsufficientBalance,
    reservedBills,
    protectedSavings,
    estimatedMonthEndBalance,
  })

  return {
    todayIST,
    monthKey,
    daysInMonth,
    elapsedDays,
    remainingDays,
    calculationMode: settings.calculation_mode,
    accountScopeMode: settings.account_scope_mode,
    currentSelectedBalance,
    startOfDaySelectedBalance,
    reservedBills,
    unpaidBillsList,
    protectedSavings,
    minimumAccountBalance,
    rawAvailableBalance,
    safeSpendingBalance,
    isInsufficientBalance,
    recommendedDailyExact,
    recommendedDailyRounded,
    dailySpendingLimit,
    spentToday: todayExpensesAll,
    remainingDailyAllowance,
    overspentAmount,
    dailyUtilizationPct,
    zoneStatus,
    zoneLabel,
    monthlyIncome,
    currentMonthlyExpenses,
    monthlyExpenseBudget,
    monthlySavingsTarget,
    actualMonthlySavings,
    accountMonitors,
    forecast,
    recommendations,
    alertCandidates,
  }
}

function buildRecommendations(params: {
  recommendedDailyRounded: number
  isInsufficientBalance: boolean
  reservedBills: number
  unpaidCount: number
  monthlyExpenseBudget: number
  estimatedMonthEndExpenses: number
  protectedSavings: number
  estimatedMonthEndBalance: number
  dataset: FinanceDataset
  todayIST: string
  monthKey: string
}): SmartRecommendation[] {
  const {
    recommendedDailyRounded,
    isInsufficientBalance,
    reservedBills,
    unpaidCount,
    monthlyExpenseBudget,
    estimatedMonthEndExpenses,
    protectedSavings,
    estimatedMonthEndBalance,
    dataset,
    todayIST,
    monthKey,
  } = params
  const recs: SmartRecommendation[] = []

  if (isInsufficientBalance) {
    recs.push({
      id: 'rec-insufficient',
      title: 'Available spending balance depleted',
      detail:
        'After reserving upcoming bills and protected savings, your available spending balance is ₹0. Pause discretionary expenses or adjust your savings buffer.',
      tone: 'danger',
    })
  } else if (recommendedDailyRounded > 0) {
    recs.push({
      id: 'rec-safe-daily',
      title: `Safe daily allowance: ${formatINR(recommendedDailyRounded)}`,
      detail: `You can safely spend ${formatINR(recommendedDailyRounded)} per day for the rest of the month without affecting bills or savings.`,
      tone: 'positive',
    })
  }

  if (reservedBills > 0) {
    recs.push({
      id: 'rec-upcoming-bills',
      title: `${formatINR(reservedBills)} reserved for ${unpaidCount} upcoming bill${unpaidCount === 1 ? '' : 's'}`,
      detail: `Unpaid recurring bills due this month are automatically excluded from your daily spendable cash.`,
      tone: 'neutral',
    })
  }

  if (
    monthlyExpenseBudget > 0 &&
    estimatedMonthEndExpenses > monthlyExpenseBudget
  ) {
    const overPace = Math.round(estimatedMonthEndExpenses - monthlyExpenseBudget)
    recs.push({
      id: 'rec-pace-warning',
      title: 'Spending faster than monthly budget',
      detail: `At your current daily average, estimated month-end expenses (${formatINR(Math.round(estimatedMonthEndExpenses))}) exceed your monthly budget by ${formatINR(overPace)}.`,
      tone: 'warning',
    })
  }

  if (protectedSavings > 0 && estimatedMonthEndBalance < protectedSavings) {
    recs.push({
      id: 'rec-savings-risk',
      title: 'Monthly savings goal at risk',
      detail: `Projected month-end balance (${formatINR(Math.round(estimatedMonthEndBalance))}) is below your protected savings target of ${formatINR(protectedSavings)}.`,
      tone: 'warning',
    })
  }

  // Top expense category this week vs previous week
  const [y, m, d] = todayIST.split('-').map(Number)
  const todayUtc = new Date(Date.UTC(y, m - 1, d))
  const weekStart = new Date(todayUtc)
  weekStart.setUTCDate(weekStart.getUTCDate() - 6)
  const prevWeekStart = new Date(weekStart)
  prevWeekStart.setUTCDate(prevWeekStart.getUTCDate() - 7)

  const weekStartStr = weekStart.toISOString().slice(0, 10)
  const prevWeekStartStr = prevWeekStart.toISOString().slice(0, 10)

  const thisWeekByCat = new Map<string, number>()
  const prevWeekByCat = new Map<string, number>()

  for (const tx of dataset.transactions) {
    if (tx.type !== 'expense') continue
    if (tx.tx_date >= weekStartStr && tx.tx_date <= todayIST) {
      thisWeekByCat.set(
        tx.category_name,
        (thisWeekByCat.get(tx.category_name) ?? 0) + Number(tx.amount),
      )
    } else if (tx.tx_date >= prevWeekStartStr && tx.tx_date < weekStartStr) {
      prevWeekByCat.set(
        tx.category_name,
        (prevWeekByCat.get(tx.category_name) ?? 0) + Number(tx.amount),
      )
    }
  }

  const topWeekCat = Array.from(thisWeekByCat.entries()).sort((a, b) => b[1] - a[1])[0]
  if (topWeekCat) {
    const [catName, amt] = topWeekCat
    const prevAmt = prevWeekByCat.get(catName) ?? 0
    if (prevAmt > 0 && amt > prevAmt * 1.15) {
      recs.push({
        id: 'rec-week-cat',
        title: `${catName} expenses are higher this week`,
        detail: `You spent ${formatINR(amt)} on ${catName} in the last 7 days compared to ${formatINR(prevAmt)} the week before.`,
        tone: 'warning',
      })
    } else {
      const monthTop = dataset.transactions
        .filter((t) => t.type === 'expense' && t.tx_date.startsWith(monthKey))
        .reduce((map, t) => {
          map.set(t.category_name, (map.get(t.category_name) ?? 0) + Number(t.amount))
          return map
        }, new Map<string, number>())
      const topMonthEntry = Array.from(monthTop.entries()).sort((a, b) => b[1] - a[1])[0]
      if (topMonthEntry) {
        recs.push({
          id: 'rec-top-cat',
          title: `Watch ${topMonthEntry[0]} spending`,
          detail: `${topMonthEntry[0]} is your largest expense category this month at ${formatINR(topMonthEntry[1])}. Trimming it helps protect your savings goal.`,
          tone: 'neutral',
        })
      }
    }
  }

  return recs
}

function evaluateAlertCandidates(params: {
  todayIST: string
  rules: SpendingAlertRules
  dailySpendingLimit: number
  spentToday: number
  remainingDailyAllowance: number
  overspentAmount: number
  dailyUtilizationPct: number
  currentSelectedBalance: number
  minimumAccountBalance: number
  isInsufficientBalance: boolean
  reservedBills: number
  protectedSavings: number
  estimatedMonthEndBalance: number
}): GeneratedAlertCandidate[] {
  const {
    todayIST,
    rules,
    dailySpendingLimit,
    spentToday,
    remainingDailyAllowance,
    overspentAmount,
    dailyUtilizationPct,
    currentSelectedBalance,
    minimumAccountBalance,
    isInsufficientBalance,
    reservedBills,
    protectedSavings,
    estimatedMonthEndBalance,
  } = params

  const list: GeneratedAlertCandidate[] = []

  if (dailySpendingLimit > 0) {
    if (rules.exceeded && overspentAmount > 0) {
      list.push({
        alert_date: todayIST,
        alert_type: 'exceeded',
        severity: 'danger',
        title: 'Daily spending limit exceeded',
        message: `Warning! You have exceeded your daily spending limit by ${formatINR(Math.round(overspentAmount))}.`,
        metric_value: Math.round(overspentAmount),
      })
    } else if (rules.pct_100 && dailyUtilizationPct >= 100) {
      list.push({
        alert_date: todayIST,
        alert_type: 'pct_100',
        severity: 'warning',
        title: '100% of daily allowance reached',
        message: `You have used your full ${formatINR(Math.round(dailySpendingLimit))} daily allowance (${formatINR(spentToday)} spent).`,
        metric_value: Math.round(dailyUtilizationPct),
      })
    } else if (rules.pct_90 && dailyUtilizationPct >= 90) {
      list.push({
        alert_date: todayIST,
        alert_type: 'pct_90',
        severity: 'warning',
        title: '90% of daily allowance used',
        message: `You have spent ${formatINR(spentToday)} of your ${formatINR(Math.round(dailySpendingLimit))} daily allowance. ${formatINR(Math.max(0, Math.round(remainingDailyAllowance)))} remaining.`,
        metric_value: Math.round(dailyUtilizationPct),
      })
    } else if (rules.pct_75 && dailyUtilizationPct >= 75) {
      list.push({
        alert_date: todayIST,
        alert_type: 'pct_75',
        severity: 'warning',
        title: '75% of daily allowance used',
        message: `You have spent ${formatINR(spentToday)} of your ${formatINR(Math.round(dailySpendingLimit))} daily allowance. ${formatINR(Math.max(0, Math.round(remainingDailyAllowance)))} remaining.`,
        metric_value: Math.round(dailyUtilizationPct),
      })
    } else if (rules.pct_50 && dailyUtilizationPct >= 50) {
      list.push({
        alert_date: todayIST,
        alert_type: 'pct_50',
        severity: 'info',
        title: '50% of daily allowance used',
        message: `You have used ${Math.round(dailyUtilizationPct)}% (${formatINR(spentToday)}) of today's ${formatINR(Math.round(dailySpendingLimit))} allowance.`,
        metric_value: Math.round(dailyUtilizationPct),
      })
    }
  }

  if (
    rules.low_balance &&
    (isInsufficientBalance ||
      (minimumAccountBalance > 0 && currentSelectedBalance <= minimumAccountBalance))
  ) {
    list.push({
      alert_date: todayIST,
      alert_type: 'low_balance',
      severity: 'danger',
      title: 'Low available balance',
      message: 'Your account balance is getting low. Review your spending.',
      metric_value: Math.round(currentSelectedBalance),
    })
  }

  if (
    rules.bills_impact &&
    reservedBills > 0 &&
    currentSelectedBalance > 0 &&
    reservedBills / currentSelectedBalance >= 0.25
  ) {
    list.push({
      alert_date: todayIST,
      alert_type: 'bills_impact',
      severity: 'warning',
      title: 'Upcoming bills impact spendable cash',
      message: `${formatINR(reservedBills)} in unpaid upcoming bills is reserved from your ${formatINR(currentSelectedBalance)} balance.`,
      metric_value: Math.round(reservedBills),
    })
  }

  if (
    rules.savings_at_risk &&
    protectedSavings > 0 &&
    (isInsufficientBalance || estimatedMonthEndBalance < protectedSavings)
  ) {
    list.push({
      alert_date: todayIST,
      alert_type: 'savings_at_risk',
      severity: 'warning',
      title: 'Monthly savings target at risk',
      message: 'Your monthly savings target may be affected by your current spending.',
      metric_value: Math.round(protectedSavings),
    })
  }

  return list
}

export function mergeDeduplicatedAlerts(
  existing: SpendingAlert[],
  candidates: GeneratedAlertCandidate[],
  userId: string,
): SpendingAlert[] {
  const existingKeys = new Set(existing.map((a) => `${a.alert_date}::${a.alert_type}`))
  const now = new Date().toISOString()
  const additions: SpendingAlert[] = []

  for (const c of candidates) {
    const key = `${c.alert_date}::${c.alert_type}`
    if (existingKeys.has(key)) continue
    existingKeys.add(key)
    additions.push({
      id: `alert-${c.alert_date}-${c.alert_type}`,
      user_id: userId,
      alert_date: c.alert_date,
      alert_type: c.alert_type,
      severity: c.severity,
      title: c.title,
      message: c.message,
      metric_value: c.metric_value,
      is_read: false,
      is_dismissed: false,
      created_at: now,
    })
  }

  return [...additions, ...existing]
}
