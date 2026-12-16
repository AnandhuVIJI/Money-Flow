import {
  formatINR,
  getDaysInMonth,
  getMonthKey,
  getTodayIST,
  shiftMonthKey,
} from '@/lib/format'
import type {
  Account,
  BalanceAdjustment,
  Budget,
  CreditCard,
  DailyAlertLevel,
  FinanceDataset,
  FinancialInsight,
  Profile,
  RecurringPayment,
  SavingsContribution,
  Transaction,
} from '@/types/finance'

export interface MonthlySummary {
  monthKey: string
  totalBalance: number
  monthlyIncome: number
  salaryIncome: number
  additionalIncome: number
  monthlyExpenses: number
  netCashFlow: number
  actualMonthlySavings: number
  totalAllTimeGoalSavings: number
  monthlyExpenseBudget: number
  monthlySavingsTarget: number
  remainingMonthlyBudget: number
  budgetUtilizationPct: number
  savingsProgressPct: number
  savingsRatePct: number
  daysInMonth: number
  elapsedDays: number
  remainingDays: number
  averageDailySpending: number
  recommendedDailyAllowance: number
  effectiveDailyTarget: number
  todaySpent: number
  todayTransactionCount: number
  remainingDailyAllowance: number
  dailyUtilizationPct: number
  dailyAlertLevel: DailyAlertLevel
  monthlyTransactionCount: number
}

export interface CategoryBreakdownItem {
  category: string
  amount: number
  percentage: number
  budgetLimit: number
  color: string
  count: number
}

export function getEffectiveMonthlyBudgetConfig(
  budgets: Budget[],
  profile: Profile,
  monthKey: string,
): {
  monthlyIncomePlan: number
  monthlyExpenseBudget: number
  monthlySavingsTarget: number
  dailyLimitOverride: number | null
} {
  const overall = budgets.find(
    (b) => b.month_key === monthKey && !b.category_id,
  )
  return {
    monthlyIncomePlan:
      overall?.monthly_income_plan && overall.monthly_income_plan > 0
        ? Number(overall.monthly_income_plan)
        : Number(profile.monthly_income_target || 0),
    monthlyExpenseBudget:
      overall?.monthly_expense_limit && overall.monthly_expense_limit > 0
        ? Number(overall.monthly_expense_limit)
        : Number(profile.monthly_expense_budget || 0),
    monthlySavingsTarget:
      overall?.monthly_savings_target && overall.monthly_savings_target > 0
        ? Number(overall.monthly_savings_target)
        : Number(profile.monthly_savings_target || 0),
    dailyLimitOverride:
      overall?.daily_limit_override != null && overall.daily_limit_override > 0
        ? Number(overall.daily_limit_override)
        : null,
  }
}

export function getDailyAlertLevel(pct: number): DailyAlertLevel {
  if (pct > 100) return 'exceeded'
  if (pct >= 100) return 'reached'
  if (pct >= 75) return 'approaching'
  return 'normal'
}

export function computeMonthlySummary(
  dataset: FinanceDataset,
  monthKey: string = getMonthKey(),
  todayIST: string = getTodayIST(),
): MonthlySummary {
  const { accounts, transactions, budgets, profile, savingsGoals, savingsContributions } =
    dataset

  const totalBalance = accounts
    .filter((a) => !a.is_archived)
    .reduce((sum, acc) => sum + Number(acc.current_balance || 0), 0)

  const monthTx = transactions.filter((t) => t.tx_date.startsWith(monthKey))

  const monthlyIncome = monthTx
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const salaryIncome = monthTx
    .filter(
      (t) =>
        t.type === 'income' &&
        (t.income_source === 'Monthly Salary' || t.category_name === 'Monthly Salary'),
    )
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const additionalIncome = Math.max(0, monthlyIncome - salaryIncome)

  const monthlyExpenses = monthTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const netCashFlow = monthlyIncome - monthlyExpenses

  // Reconciled monthly savings from actual savings contributions in this month
  const actualMonthlySavings = savingsContributions
    .filter((c) => c.contribution_date.startsWith(monthKey))
    .reduce((sum, c) => sum + Number(c.amount), 0)

  const totalAllTimeGoalSavings = savingsGoals.reduce(
    (sum, g) => sum + Number(g.current_amount || 0),
    0,
  )

  const cfg = getEffectiveMonthlyBudgetConfig(budgets, profile, monthKey)
  const monthlyExpenseBudget = cfg.monthlyExpenseBudget
  const monthlySavingsTarget = cfg.monthlySavingsTarget

  const remainingMonthlyBudget = monthlyExpenseBudget - monthlyExpenses
  const budgetUtilizationPct =
    monthlyExpenseBudget > 0 ? (monthlyExpenses / monthlyExpenseBudget) * 100 : 0

  const savingsProgressPct =
    monthlySavingsTarget > 0 ? (actualMonthlySavings / monthlySavingsTarget) * 100 : 0

  const savingsRatePct =
    monthlyIncome > 0 ? (actualMonthlySavings / monthlyIncome) * 100 : 0

  const daysInMonth = getDaysInMonth(monthKey)
  const currentMonthKey = getMonthKey(todayIST)
  const currentDayNum = Number(todayIST.slice(8, 10))

  let elapsedDays = daysInMonth
  let remainingDays = 1
  if (monthKey === currentMonthKey) {
    elapsedDays = Math.max(1, currentDayNum)
    remainingDays = Math.max(1, daysInMonth - currentDayNum + 1)
  } else if (monthKey > currentMonthKey) {
    elapsedDays = 1
    remainingDays = daysInMonth
  }

  const averageDailySpending = elapsedDays > 0 ? monthlyExpenses / elapsedDays : 0

  // Smart recommended daily allowance: Remaining Monthly Expense Budget (as of start of day) / Remaining Days
  const todayExpenseTx = monthTx.filter(
    (t) => t.type === 'expense' && t.tx_date === todayIST,
  )
  const todaySpent = todayExpenseTx.reduce((sum, t) => sum + Number(t.amount), 0)
  const todayTransactionCount = transactions.filter((t) => t.tx_date === todayIST).length

  const spentBeforeToday = monthTx
    .filter((t) => t.type === 'expense' && t.tx_date < todayIST)
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const remainingBudgetStartOfDay = Math.max(0, monthlyExpenseBudget - spentBeforeToday)
  const recommendedDailyAllowance =
    remainingDays > 0 ? remainingBudgetStartOfDay / remainingDays : 0

  // Determine base daily target (manual override vs smart)
  const manualDaily =
    cfg.dailyLimitOverride ?? (profile.daily_spending_target > 0 ? Number(profile.daily_spending_target) : 0)

  let baseDailyTarget =
    profile.daily_target_mode === 'manual' && manualDaily > 0
      ? manualDaily
      : recommendedDailyAllowance

  // Optional rollover of yesterday's unused daily allowance ONLY when enabled in settings
  let rolloverBonus = 0
  if (profile.rollover_unused_daily && monthKey === currentMonthKey && currentDayNum > 1) {
    const yesterdayDate = `${monthKey}-${String(currentDayNum - 1).padStart(2, '0')}`
    const yesterdaySpent = monthTx
      .filter((t) => t.type === 'expense' && t.tx_date === yesterdayDate)
      .reduce((sum, t) => sum + Number(t.amount), 0)
    const dailyNominal =
      profile.daily_target_mode === 'manual' && manualDaily > 0
        ? manualDaily
        : monthlyExpenseBudget / daysInMonth
    rolloverBonus = Math.max(0, dailyNominal - yesterdaySpent)
  }

  const effectiveDailyTarget = Math.max(0, baseDailyTarget + rolloverBonus)
  const remainingDailyAllowance = effectiveDailyTarget - todaySpent
  const dailyUtilizationPct =
    effectiveDailyTarget > 0
      ? (todaySpent / effectiveDailyTarget) * 100
      : todaySpent > 0
        ? 101
        : 0

  return {
    monthKey,
    totalBalance,
    monthlyIncome,
    salaryIncome,
    additionalIncome,
    monthlyExpenses,
    netCashFlow,
    actualMonthlySavings,
    totalAllTimeGoalSavings,
    monthlyExpenseBudget,
    monthlySavingsTarget,
    remainingMonthlyBudget,
    budgetUtilizationPct,
    savingsProgressPct,
    savingsRatePct,
    daysInMonth,
    elapsedDays,
    remainingDays,
    averageDailySpending,
    recommendedDailyAllowance,
    effectiveDailyTarget,
    todaySpent,
    todayTransactionCount,
    remainingDailyAllowance,
    dailyUtilizationPct,
    dailyAlertLevel: getDailyAlertLevel(dailyUtilizationPct),
    monthlyTransactionCount: monthTx.length,
  }
}

export function computeCategoryBreakdown(
  dataset: FinanceDataset,
  monthKey: string,
): CategoryBreakdownItem[] {
  const { transactions, categories, budgets } = dataset
  const expenses = transactions.filter(
    (t) => t.type === 'expense' && t.tx_date.startsWith(monthKey),
  )
  const total = expenses.reduce((s, t) => s + Number(t.amount), 0)

  const map = new Map<string, { amount: number; count: number }>()
  for (const tx of expenses) {
    const prev = map.get(tx.category_name) ?? { amount: 0, count: 0 }
    map.set(tx.category_name, {
      amount: prev.amount + Number(tx.amount),
      count: prev.count + 1,
    })
  }

  const categoryColor = new Map(categories.map((c) => [c.name, c.color]))
  const categoryBudget = new Map(
    budgets
      .filter((b) => b.month_key === monthKey && (b.category_id || b.category_name))
      .map((b) => [b.category_name ?? '', Number(b.category_limit || 0)]),
  )

  return Array.from(map.entries())
    .map(([category, info]) => ({
      category,
      amount: info.amount,
      percentage: total > 0 ? (info.amount / total) * 100 : 0,
      budgetLimit: categoryBudget.get(category) ?? 0,
      color: categoryColor.get(category) ?? '#64748B',
      count: info.count,
    }))
    .sort((a, b) => b.amount - a.amount)
}

export function computeIncomeVsExpenseSeries(
  transactions: Transaction[],
  savingsContributions: SavingsContribution[],
  anchorMonthKey: string,
  monthsCount = 6,
): Array<{
  monthKey: string
  label: string
  income: number
  expense: number
  savings: number
}> {
  const result: Array<{
    monthKey: string
    label: string
    income: number
    expense: number
    savings: number
  }> = []

  for (let i = monthsCount - 1; i >= 0; i--) {
    const mk = shiftMonthKey(anchorMonthKey, -i)
    const [y, m] = mk.split('-').map(Number)
    const label = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, 1)))

    let income = 0
    let expense = 0
    for (const tx of transactions) {
      if (!tx.tx_date.startsWith(mk)) continue
      if (tx.type === 'income') income += Number(tx.amount)
      if (tx.type === 'expense') expense += Number(tx.amount)
    }

    const savings = savingsContributions
      .filter((c) => c.contribution_date.startsWith(mk))
      .reduce((s, c) => s + Number(c.amount), 0)

    result.push({ monthKey: mk, label, income, expense, savings })
  }

  return result
}

export function computeDailySpendingSeries(
  transactions: Transaction[],
  monthKey: string,
  dailyTarget: number,
): Array<{ day: string; date: string; spent: number; target: number }> {
  const days = getDaysInMonth(monthKey)
  const dayTotals = new Map<string, number>()

  for (const tx of transactions) {
    if (tx.type === 'expense' && tx.tx_date.startsWith(monthKey)) {
      dayTotals.set(tx.tx_date, (dayTotals.get(tx.tx_date) ?? 0) + Number(tx.amount))
    }
  }

  const series: Array<{ day: string; date: string; spent: number; target: number }> = []
  for (let d = 1; d <= days; d++) {
    const dayStr = String(d).padStart(2, '0')
    const date = `${monthKey}-${dayStr}`
    series.push({
      day: dayStr,
      date,
      spent: dayTotals.get(date) ?? 0,
      target: Math.round(dailyTarget),
    })
  }
  return series
}

export function computeWeeklyTrends(
  transactions: Transaction[],
  todayIST: string = getTodayIST(),
): Array<{ week: string; spent: number; income: number }> {
  const [y, m, d] = todayIST.split('-').map(Number)
  const todayUtc = new Date(Date.UTC(y, m - 1, d))
  const buckets = [0, 1, 2, 3].map((idx) => {
    const end = new Date(todayUtc)
    end.setUTCDate(end.getUTCDate() - (3 - idx) * 7)
    const start = new Date(end)
    start.setUTCDate(start.getUTCDate() - 6)
    return {
      label: `${String(start.getUTCDate()).padStart(2, '0')}/${String(start.getUTCMonth() + 1).padStart(2, '0')} - ${String(end.getUTCDate()).padStart(2, '0')}/${String(end.getUTCMonth() + 1).padStart(2, '0')}`,
      startStr: start.toISOString().slice(0, 10),
      endStr: end.toISOString().slice(0, 10),
      spent: 0,
      income: 0,
    }
  })

  for (const tx of transactions) {
    for (const b of buckets) {
      if (tx.tx_date >= b.startStr && tx.tx_date <= b.endStr) {
        if (tx.type === 'expense') b.spent += Number(tx.amount)
        if (tx.type === 'income') b.income += Number(tx.amount)
      }
    }
  }

  return buckets.map((b) => ({ week: b.label, spent: b.spent, income: b.income }))
}

export function computePaymentMethodAnalysis(
  transactions: Transaction[],
  monthKey: string,
): Array<{ method: string; amount: number; count: number; percentage: number }> {
  const expenses = transactions.filter(
    (t) => t.type === 'expense' && t.tx_date.startsWith(monthKey),
  )
  const total = expenses.reduce((s, t) => s + Number(t.amount), 0)
  const map = new Map<string, { amount: number; count: number }>()

  for (const tx of expenses) {
    const key = tx.payment_method_name || 'Unspecified'
    const cur = map.get(key) ?? { amount: 0, count: 0 }
    map.set(key, { amount: cur.amount + Number(tx.amount), count: cur.count + 1 })
  }

  return Array.from(map.entries())
    .map(([method, info]) => ({
      method,
      amount: info.amount,
      count: info.count,
      percentage: total > 0 ? (info.amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
}

export function generateSmartInsights(
  dataset: FinanceDataset,
  monthKey: string = getMonthKey(),
  todayIST: string = getTodayIST(),
): FinancialInsight[] {
  const insights: FinancialInsight[] = []
  const summary = computeMonthlySummary(dataset, monthKey, todayIST)
  const currentBreakdown = computeCategoryBreakdown(dataset, monthKey)
  const prevMonthKey = shiftMonthKey(monthKey, -1)
  const prevBreakdown = computeCategoryBreakdown(dataset, prevMonthKey)

  if (summary.monthlyExpenseBudget > 0) {
    const pct = Math.round(summary.budgetUtilizationPct)
    insights.push({
      id: 'budget-utilization',
      title: `Monthly budget at ${pct}%`,
      description:
        pct > 100
          ? `You have exceeded your monthly budget of ${formatINR(summary.monthlyExpenseBudget)} by ${formatINR(Math.abs(summary.remainingMonthlyBudget))}.`
          : `You have spent ${pct}% of your monthly budget (${formatINR(summary.monthlyExpenses)} of ${formatINR(summary.monthlyExpenseBudget)}).`,
      tone: pct > 100 ? 'danger' : pct >= 75 ? 'warning' : 'positive',
      metric: `${pct}%`,
    })
  }

  if (summary.monthlyExpenses > 0) {
    insights.push({
      id: 'avg-daily',
      title: 'Average daily spend',
      description: `Your average daily expense this month is ${formatINR(Math.round(summary.averageDailySpending))}. Recommended daily allowance is ${formatINR(Math.round(summary.recommendedDailyAllowance))}.`,
      tone:
        summary.averageDailySpending > summary.recommendedDailyAllowance &&
        summary.recommendedDailyAllowance > 0
          ? 'warning'
          : 'neutral',
      metric: formatINR(Math.round(summary.averageDailySpending)),
    })
  }

  if (currentBreakdown.length > 0) {
    const top = currentBreakdown[0]
    insights.push({
      id: 'top-category',
      title: `Top category: ${top.category}`,
      description: `Your highest spending category this month is ${top.category} at ${formatINR(top.amount)} (${Math.round(top.percentage)}% of expenses).`,
      tone: 'neutral',
      metric: formatINR(top.amount),
    })

    // Compare against last month for meaningful categories
    for (const cat of currentBreakdown.slice(0, 4)) {
      const prev = prevBreakdown.find((p) => p.category === cat.category)
      if (prev && prev.amount > 0) {
        const diffPct = Math.round(((cat.amount - prev.amount) / prev.amount) * 100)
        if (Math.abs(diffPct) >= 10) {
          insights.push({
            id: `cat-delta-${cat.category}`,
            title: `${cat.category} ${diffPct > 0 ? 'up' : 'down'} ${Math.abs(diffPct)}%`,
            description: `Your ${cat.category} expenses ${diffPct > 0 ? 'increased' : 'decreased'} by ${Math.abs(diffPct)}% compared with last month (${formatINR(prev.amount)} → ${formatINR(cat.amount)}).`,
            tone: diffPct > 0 ? 'warning' : 'positive',
            metric: `${diffPct > 0 ? '+' : ''}${diffPct}%`,
          })
          break
        }
      }
    }
  }

  if (summary.monthlySavingsTarget > 0) {
    const remaining = summary.monthlySavingsTarget - summary.actualMonthlySavings
    insights.push({
      id: 'savings-gap',
      title: remaining <= 0 ? 'Monthly savings target achieved' : 'Savings target progress',
      description:
        remaining <= 0
          ? `Great work! You have saved ${formatINR(summary.actualMonthlySavings)} toward your ${formatINR(summary.monthlySavingsTarget)} target.`
          : `You have ${formatINR(remaining)} remaining to reach your monthly savings target of ${formatINR(summary.monthlySavingsTarget)}.`,
      tone: remaining <= 0 ? 'positive' : 'neutral',
      metric: `${Math.min(100, Math.round(summary.savingsProgressPct))}%`,
    })
  }

  return insights
}

export function reconcileAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  contributions: SavingsContribution[],
  balanceAdjustments: BalanceAdjustment[] = [],
): Account[] {
  return accounts.map((acc) => {
    let bal = Number(acc.opening_balance || 0)
    for (const tx of transactions) {
      const amt = Number(tx.amount)
      if (tx.type === 'income' && tx.account_id === acc.id) bal += amt
      if (tx.type === 'expense' && !tx.credit_card_id && tx.account_id === acc.id) bal -= amt
      if (tx.type === 'transfer') {
        if (tx.account_id === acc.id) bal -= amt
        if (tx.to_account_id === acc.id) bal += amt
      }
      if (tx.type === 'cc_repayment' && tx.account_id === acc.id) bal -= amt
    }
    for (const c of contributions) {
      if (
        c.source_account_id &&
        c.destination_account_id &&
        c.source_account_id !== c.destination_account_id
      ) {
        if (c.source_account_id === acc.id) bal -= Number(c.amount)
        if (c.destination_account_id === acc.id) bal += Number(c.amount)
      }
    }
    for (const adj of balanceAdjustments) {
      if (adj.account_id === acc.id) bal += Number(adj.difference || 0)
    }
    return { ...acc, current_balance: Math.round(bal * 100) / 100 }
  })
}

export function reconcileCreditCardBalances(
  cards: CreditCard[],
  transactions: Transaction[],
): CreditCard[] {
  return cards.map((card) => {
    let due = 0
    // Sort chronologically so clamping at 0 mirrors sequential payments
    const ordered = [...transactions]
      .filter((t) => t.credit_card_id === card.id)
      .sort((a, b) => `${a.tx_date} ${a.tx_time}`.localeCompare(`${b.tx_date} ${b.tx_time}`))
    for (const tx of ordered) {
      if (tx.type === 'expense') due += Number(tx.amount)
      if (tx.type === 'cc_repayment') due = Math.max(0, due - Number(tx.amount))
    }
    return { ...card, outstanding_balance: Math.round(due * 100) / 100 }
  })
}

export interface AccountPeriodSummary {
  openingBalance: number
  income: number
  expenses: number
  transfersIn: number
  transfersOut: number
  ccRepayments: number
  adjustments: number
  closingBalance: number
  transactions: Transaction[]
}

export function computeAccountPeriodSummary(
  account: Account,
  transactions: Transaction[],
  balanceAdjustments: BalanceAdjustment[],
  contributions: SavingsContribution[],
  startDate: string,
  endDate: string,
): AccountPeriodSummary {
  let openingBalance = Number(account.opening_balance || 0)
  let income = 0
  let expenses = 0
  let transfersIn = 0
  let transfersOut = 0
  let ccRepayments = 0
  let adjustments = 0

  const periodTx: Transaction[] = []

  for (const tx of transactions) {
    const involvesAccount = tx.account_id === account.id || tx.to_account_id === account.id
    if (!involvesAccount) continue

    const amt = Number(tx.amount)
    if (tx.tx_date < startDate) {
      if (tx.type === 'income' && tx.account_id === account.id) openingBalance += amt
      if (tx.type === 'expense' && !tx.credit_card_id && tx.account_id === account.id) openingBalance -= amt
      if (tx.type === 'transfer') {
        if (tx.account_id === account.id) openingBalance -= amt
        if (tx.to_account_id === account.id) openingBalance += amt
      }
      if (tx.type === 'cc_repayment' && tx.account_id === account.id) openingBalance -= amt
    } else if (tx.tx_date <= endDate) {
      periodTx.push(tx)
      if (tx.type === 'income' && tx.account_id === account.id) income += amt
      if (tx.type === 'expense' && !tx.credit_card_id && tx.account_id === account.id) expenses += amt
      if (tx.type === 'transfer') {
        if (tx.account_id === account.id) transfersOut += amt
        if (tx.to_account_id === account.id) transfersIn += amt
      }
      if (tx.type === 'cc_repayment' && tx.account_id === account.id) ccRepayments += amt
    }
  }

  for (const c of contributions) {
    if (
      c.source_account_id &&
      c.destination_account_id &&
      c.source_account_id !== c.destination_account_id
    ) {
      const amt = Number(c.amount)
      if (c.contribution_date < startDate) {
        if (c.source_account_id === account.id) openingBalance -= amt
        if (c.destination_account_id === account.id) openingBalance += amt
      } else if (c.contribution_date <= endDate) {
        if (c.source_account_id === account.id) transfersOut += amt
        if (c.destination_account_id === account.id) transfersIn += amt
      }
    }
  }

  for (const adj of balanceAdjustments) {
    if (adj.account_id !== account.id) continue
    const adjDate = adj.adjusted_at.slice(0, 10)
    const diff = Number(adj.difference || 0)
    if (adjDate < startDate) openingBalance += diff
    else if (adjDate <= endDate) adjustments += diff
  }

  const closingBalance =
    openingBalance + income - expenses + transfersIn - transfersOut - ccRepayments + adjustments

  periodTx.sort((a, b) => `${b.tx_date} ${b.tx_time}`.localeCompare(`${a.tx_date} ${a.tx_time}`))

  return {
    openingBalance: Math.round(openingBalance * 100) / 100,
    income,
    expenses,
    transfersIn,
    transfersOut,
    ccRepayments,
    adjustments,
    closingBalance: Math.round(closingBalance * 100) / 100,
    transactions: periodTx,
  }
}

export function getUpcomingBills(
  recurringPayments: RecurringPayment[],
  todayIST: string = getTodayIST(),
): Array<RecurringPayment & { daysUntilDue: number; computedStatus: 'paid' | 'overdue' | 'due_soon' | 'upcoming' }> {
  const [ty, tm, td] = todayIST.split('-').map(Number)
  const todayMs = Date.UTC(ty, tm - 1, td)

  return recurringPayments
    .map((bill) => {
      const [by, bm, bd] = bill.due_date.split('-').map(Number)
      const dueMs = Date.UTC(by, bm - 1, bd)
      const daysUntilDue = Math.round((dueMs - todayMs) / 86_400_000)

      let computedStatus: 'paid' | 'overdue' | 'due_soon' | 'upcoming' = 'upcoming'
      if (bill.status === 'paid') computedStatus = 'paid'
      else if (daysUntilDue < 0) computedStatus = 'overdue'
      else if (daysUntilDue <= bill.auto_remind_days) computedStatus = 'due_soon'

      return { ...bill, daysUntilDue, computedStatus }
    })
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
}
