import { useMemo } from 'react'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Flame,
  PiggyBank,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ProgressBar,
} from '@/components/ui/primitives'
import {
  computeCategoryBreakdown,
  computeDailySpendingSeries,
  computeIncomeVsExpenseSeries,
  computeMonthlySummary,
  computeWeeklyTrends,
  generateSmartInsights,
  getUpcomingBills,
} from '@/lib/finance-engine'
import { calculateDailyAllowanceSystem } from '@/lib/daily-calculator'
import { formatCompactINR, formatDateDDMMYYYY, formatINR, formatTime12h, getTodayIST } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'

export function DashboardPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const setActiveTab = useFinanceStore((s) => s.setActiveTab)
  const openTxModal = useFinanceStore((s) => s.openTxModal)
  const markRecurringPaid = useFinanceStore((s) => s.markRecurringPaid)

  const summary = useMemo(
    () => (dataset ? computeMonthlySummary(dataset, selectedMonth) : null),
    [dataset, selectedMonth],
  )
  const dailyCalc = useMemo(
    () =>
      dataset
        ? calculateDailyAllowanceSystem(dataset, getTodayIST(), selectedMonth)
        : null,
    [dataset, selectedMonth],
  )
  const breakdown = useMemo(
    () => (dataset ? computeCategoryBreakdown(dataset, selectedMonth) : []),
    [dataset, selectedMonth],
  )
  const incomeVsExpense = useMemo(
    () =>
      dataset
        ? computeIncomeVsExpenseSeries(
            dataset.transactions,
            dataset.savingsContributions,
            selectedMonth,
            6,
          )
        : [],
    [dataset, selectedMonth],
  )
  const dailySeries = useMemo(
    () =>
      dataset && summary
        ? computeDailySpendingSeries(
            dataset.transactions,
            selectedMonth,
            summary.effectiveDailyTarget,
          )
        : [],
    [dataset, selectedMonth, summary],
  )
  const weeklyTrends = useMemo(
    () => (dataset ? computeWeeklyTrends(dataset.transactions) : []),
    [dataset],
  )
  const insights = useMemo(
    () => (dataset ? generateSmartInsights(dataset, selectedMonth) : []),
    [dataset, selectedMonth],
  )
  const upcomingBills = useMemo(
    () =>
      dataset
        ? getUpcomingBills(dataset.recurringPayments)
            .filter((b) => b.computedStatus !== 'paid')
            .slice(0, 4)
        : [],
    [dataset],
  )

  if (!dataset || !summary || !dailyCalc) return null

  const accountMap = new Map(dataset.accounts.map((a) => [a.id, a.name]))
  const creditCardMap = new Map(
    (dataset.creditCards ?? []).map((c) => [c.id, c.card_nickname]),
  )
  const recentTx = [...dataset.transactions]
    .sort((a, b) => `${b.tx_date} ${b.tx_time}`.localeCompare(`${a.tx_date} ${a.tx_time}`))
    .slice(0, 6)

  const zoneMeta = {
    green: { label: 'Within Daily Limit', variant: 'success' as const, tone: 'success' as const, ring: '#16A34A', text: 'text-[#16A34A]' },
    orange: { label: '75%+ Daily Limit Used', variant: 'warning' as const, tone: 'warning' as const, ring: '#EA580C', text: 'text-orange-600' },
    red: { label: 'Daily Limit Exceeded', variant: 'danger' as const, tone: 'danger' as const, ring: '#DC2626', text: 'text-red-600' },
  }[dailyCalc.zoneStatus]

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Track Every Rupee. Control Your Spending. Grow Your Savings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => openTxModal('transfer')}>
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Transfer
          </Button>
          <Button size="sm" variant="accent" onClick={() => openTxModal('income')}>
            <Plus className="h-3.5 w-3.5" />
            Add Income
          </Button>
          <Button size="sm" onClick={() => openTxModal('expense')}>
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Financial Summary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="bg-[#142C42] text-white border-[#142C42] dark:bg-[#142C42]">
          <CardContent className="pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">Total Balance</span>
              <Wallet className="h-4 w-4 shrink-0 text-emerald-400" />
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold">{formatINR(summary.totalBalance)}</p>
            <p className="mt-1 text-[11px] text-slate-300">
              Across {dataset.accounts.filter((a) => !a.is_archived).length} active accounts
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Monthly Income
              </span>
              <ArrowDownLeft className="h-4 w-4 shrink-0 text-[#16A34A]" />
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-[#16A34A]">
              {formatINR(summary.monthlyIncome)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Extra income: {formatINR(summary.additionalIncome)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Monthly Expenses
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-red-600" />
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-red-600">
              {formatINR(summary.monthlyExpenses)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {summary.monthlyTransactionCount} txns this month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Savings
              </span>
              <PiggyBank className="h-4 w-4 shrink-0 text-[#16A34A]" />
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {formatINR(summary.totalAllTimeGoalSavings)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
              This month: {formatINR(summary.actualMonthlySavings)} ({summary.savingsRatePct.toFixed(1)}% rate)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Remaining Budget
              </span>
              <TrendingUp className="h-4 w-4 shrink-0 text-[#142C42] dark:text-sky-400" />
            </div>
            <p
              className={`tabular-nums mt-2 text-2xl font-bold ${
                summary.remainingMonthlyBudget < 0
                  ? 'text-red-600'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatINR(summary.remainingMonthlyBudget)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Of {formatINR(summary.monthlyExpenseBudget)} limit ({Math.round(summary.budgetUtilizationPct)}% used)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Daily Summary & Monthly Summary Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* MY DAILY ALLOWANCE Card */}
        <Card className="lg:col-span-6">
          <CardHeader className="flex-wrap">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-500" />
              <CardTitle>MY DAILY ALLOWANCE</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={zoneMeta.variant}>{zoneMeta.label}</Badge>
              <Button variant="ghost" size="sm" onClick={() => setActiveTab('daily-allowance')}>
                Calculator
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Today&apos;s Spending Limit</p>
                <p className="tabular-nums mt-1 text-base font-bold">
                  {formatINR(dailyCalc.dailySpendingLimit)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Spent Today</p>
                <p className="tabular-nums mt-1 text-base font-bold text-red-600">
                  {formatINR(dailyCalc.spentToday)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">
                  {dailyCalc.overspentAmount > 0 ? 'Overspent Today' : 'Remaining Today'}
                </p>
                <p className={`tabular-nums mt-1 text-base font-bold ${zoneMeta.text}`}>
                  {dailyCalc.overspentAmount > 0
                    ? `-${formatINR(dailyCalc.overspentAmount)}`
                    : formatINR(dailyCalc.remainingDailyAllowance)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Recommended / Day</p>
                <p className="tabular-nums mt-1 text-base font-bold text-[#142C42] dark:text-sky-400">
                  {formatINR(dailyCalc.recommendedDailyRounded)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Remaining Days</p>
                <p className="tabular-nums mt-1 text-base font-bold">
                  {dailyCalc.remainingDays} days
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Safe Spend Balance</p>
                <p className="tabular-nums mt-1 text-base font-bold text-[#16A34A]">
                  {formatINR(dailyCalc.safeSpendingBalance)}
                </p>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Daily Utilization ({Math.round(dailyCalc.dailyUtilizationPct)}%)
                </span>
                <span className="text-[11px] text-slate-500">
                  Selected Balance: {formatINR(dailyCalc.currentSelectedBalance)}
                </span>
              </div>
              <ProgressBar value={dailyCalc.dailyUtilizationPct} tone={zoneMeta.tone} />
            </div>
          </CardContent>
        </Card>

        {/* Monthly Summary & Savings Target Progress */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Monthly Budget & Savings Progress</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('budgets')}>
              Manage Budget
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium">
                  Expense Budget Utilization ({Math.round(summary.budgetUtilizationPct)}%)
                </span>
                <span className="tabular-nums text-slate-600 dark:text-slate-300">
                  {formatINR(summary.monthlyExpenses)} / {formatINR(summary.monthlyExpenseBudget)}
                </span>
              </div>
              <ProgressBar
                value={summary.budgetUtilizationPct}
                tone={
                  summary.budgetUtilizationPct > 100
                    ? 'danger'
                    : summary.budgetUtilizationPct >= 75
                      ? 'warning'
                      : 'navy'
                }
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium">
                  Monthly Savings Target ({Math.round(summary.savingsProgressPct)}%)
                </span>
                <span className="tabular-nums text-[#16A34A] font-semibold">
                  {formatINR(summary.actualMonthlySavings)} / {formatINR(summary.monthlySavingsTarget)}
                </span>
              </div>
              <ProgressBar value={summary.savingsProgressPct} tone="success" />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div className="rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">Net Cash Flow</span>
                <p
                  className={`tabular-nums font-bold ${
                    summary.netCashFlow >= 0 ? 'text-[#16A34A]' : 'text-red-600'
                  }`}
                >
                  {formatINR(summary.netCashFlow)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">Avg Daily Spend</span>
                <p className="tabular-nums font-bold">
                  {formatINR(Math.round(summary.averageDailySpending))}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800">
                <span className="text-[11px] text-slate-500">Days Left</span>
                <p className="tabular-nums font-bold">{summary.remainingDays} days</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 1: Income vs Expense & Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Income vs Expense & Savings (6 Months)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={incomeVsExpense} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={64} />
                  <Tooltip
                    formatter={(val) => formatINR(Number(val ?? 0))}
                    contentStyle={{ borderRadius: 12, fontSize: 12 }}
                  />
                  <Bar dataKey="income" name="Income" fill="#16A34A" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name="Expenses" fill="#DC2626" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="savings" name="Saved" fill="#142C42" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Category-wise Expense Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {breakdown.length === 0 ? (
              <EmptyState
                icon={<Wallet className="h-5 w-5" />}
                title="No expenses yet"
                description="Record your first expense in this month to view category distribution."
              />
            ) : (
              <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={breakdown.slice(0, 6)}
                        dataKey="amount"
                        nameKey="category"
                        innerRadius={48}
                        outerRadius={76}
                        paddingAngle={3}
                      >
                        {breakdown.slice(0, 6).map((item) => (
                          <Cell key={item.category} fill={item.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2 text-xs">
                  {breakdown.slice(0, 6).map((item) => (
                    <div key={item.category} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate text-slate-700 dark:text-slate-300">
                          {item.category}
                        </span>
                      </div>
                      <span className="tabular-nums font-semibold">
                        {formatINR(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: Daily Monthly Spending Chart & Weekly Trends + Savings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Monthly Daily Spending vs Target</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} interval={2} />
                  <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={58} />
                  <Tooltip
                    labelFormatter={(d) => `Day ${d}`}
                    formatter={(val) => formatINR(Number(val ?? 0))}
                  />
                  {summary.effectiveDailyTarget > 0 && (
                    <ReferenceLine
                      y={Math.round(summary.effectiveDailyTarget)}
                      stroke="#EA580C"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Bar dataKey="spent" name="Daily Spent" fill="#142C42" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Weekly Spending & Income Trends</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={58} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#16A34A"
                    fill="#16A34A"
                    fillOpacity={0.14}
                  />
                  <Area
                    type="monotone"
                    dataKey="spent"
                    name="Spent"
                    stroke="#DC2626"
                    fill="#DC2626"
                    fillOpacity={0.14}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Grid: Recent Transactions, Upcoming Bills, Smart Insights */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Recent Transactions */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Recent Transactions</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('transactions')}>
              View All
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentTx.length === 0 ? (
              <EmptyState
                icon={<ArrowLeftRight className="h-5 w-5" />}
                title="No transactions recorded"
                description="Start tracking your income and expenses with one click."
                action={
                  <Button size="sm" onClick={() => openTxModal('expense')}>
                    Add Expense
                  </Button>
                }
              />
            ) : (
              recentTx.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => openTxModal(tx.type, tx)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 p-2.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {tx.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {tx.category_name} · {formatDateDDMMYYYY(tx.tx_date)} · {formatTime12h(tx.tx_time)} ·{' '}
                      {tx.account_id
                        ? (accountMap.get(tx.account_id) ?? 'Account')
                        : tx.credit_card_id
                          ? (creditCardMap.get(tx.credit_card_id) ?? 'Credit Card')
                          : 'Account'}
                    </p>
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-xs font-bold ${
                      tx.type === 'income'
                        ? 'text-[#16A34A]'
                        : tx.type === 'expense'
                          ? 'text-red-600'
                          : 'text-[#142C42] dark:text-sky-400'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}
                    {formatINR(tx.amount)}
                  </span>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Upcoming Bills & Savings Goals Snapshot */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-orange-500" />
              <CardTitle>Upcoming Bills</CardTitle>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('bills')}>
              All
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {upcomingBills.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No pending bills due soon.
              </p>
            ) : (
              upcomingBills.map((bill) => (
                <div
                  key={bill.id}
                  className="rounded-xl border border-slate-100 p-2.5 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold">{bill.name}</p>
                    <span className="tabular-nums text-xs font-bold">{formatINR(bill.amount)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <Badge
                      variant={
                        bill.computedStatus === 'overdue'
                          ? 'danger'
                          : bill.computedStatus === 'due_soon'
                            ? 'warning'
                            : 'default'
                      }
                    >
                      Due {formatDateDDMMYYYY(bill.due_date)}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => void markRecurringPaid(bill)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] hover:underline cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Pay
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Smart Financial Insights */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#16A34A]" />
              <CardTitle>Smart Financial Insights</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {insights.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Add transactions and set budgets to unlock data-backed insights.
              </p>
            ) : (
              insights.map((ins) => (
                <div
                  key={ins.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {ins.title}
                    </p>
                    {ins.metric && (
                      <Badge
                        variant={
                          ins.tone === 'positive'
                            ? 'success'
                            : ins.tone === 'danger'
                              ? 'danger'
                              : ins.tone === 'warning'
                                ? 'warning'
                                : 'navy'
                        }
                      >
                        {ins.metric}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {ins.description}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
