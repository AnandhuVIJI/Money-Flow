import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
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
  ProgressBar,
} from '@/components/ui/primitives'
import { exportMonthlyReportPDF, exportTransactionsCSV } from '@/lib/export-reports'
import {
  computeCategoryBreakdown,
  computeDailySpendingSeries,
  computeIncomeVsExpenseSeries,
  computeMonthlySummary,
  computePaymentMethodAnalysis,
  computeWeeklyTrends,
} from '@/lib/finance-engine'
import { formatCompactINR, formatINR, formatMonthLabel } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'

type ReportScope = 'daily' | 'weekly' | 'monthly' | 'yearly'

export function AnalyticsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const [scope, setScope] = useState<ReportScope>('monthly')

  const summary = useMemo(
    () => (dataset ? computeMonthlySummary(dataset, selectedMonth) : null),
    [dataset, selectedMonth],
  )
  const breakdown = useMemo(
    () => (dataset ? computeCategoryBreakdown(dataset, selectedMonth) : []),
    [dataset, selectedMonth],
  )
  const paymentMethods = useMemo(
    () => (dataset ? computePaymentMethodAnalysis(dataset.transactions, selectedMonth) : []),
    [dataset, selectedMonth],
  )
  const monthlySeries = useMemo(
    () =>
      dataset
        ? computeIncomeVsExpenseSeries(
            dataset.transactions,
            dataset.savingsContributions,
            selectedMonth,
            scope === 'yearly' ? 12 : 6,
          )
        : [],
    [dataset, selectedMonth, scope],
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
  const weeklySeries = useMemo(
    () => (dataset ? computeWeeklyTrends(dataset.transactions) : []),
    [dataset],
  )

  const yearlyTotals = useMemo(() => {
    if (!dataset) return { income: 0, expense: 0, savings: 0 }
    const year = selectedMonth.slice(0, 4)
    let income = 0
    let expense = 0
    for (const t of dataset.transactions) {
      if (!t.tx_date.startsWith(year)) continue
      if (t.type === 'income') income += Number(t.amount)
      if (t.type === 'expense') expense += Number(t.amount)
    }
    const savings = dataset.savingsContributions
      .filter((c) => c.contribution_date.startsWith(year))
      .reduce((s, c) => s + Number(c.amount), 0)
    return { income, expense, savings }
  }, [dataset, selectedMonth])

  if (!dataset || !summary) return null

  const accountMap = new Map(dataset.accounts.map((a) => [a.id, a.name]))
  const monthTx = dataset.transactions.filter((t) => t.tx_date.startsWith(selectedMonth))

  return (
    <div className="space-y-6">
      {/* Scope Switcher + Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#111B27]">
          {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setScope(sc)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                scope === sc
                  ? 'bg-[#142C42] text-white dark:bg-emerald-600'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {sc} Report
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportTransactionsCSV(monthTx, accountMap, `MoneyFlow-${selectedMonth}.csv`)
            }
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" />
            Export CSV
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={() => exportMonthlyReportPDF(dataset, selectedMonth)}
          >
            <FileText className="h-3.5 w-3.5" />
            Export PDF Statement
          </Button>
        </div>
      </div>

      {/* Period Highlights */}
      {scope === 'yearly' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs text-slate-500">Year {selectedMonth.slice(0, 4)} Income</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-[#16A34A]">
              {formatINR(yearlyTotals.income)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500">Year {selectedMonth.slice(0, 4)} Expenses</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-red-600">
              {formatINR(yearlyTotals.expense)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500">Year {selectedMonth.slice(0, 4)} Goal Savings</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-[#142C42] dark:text-sky-400">
              {formatINR(yearlyTotals.savings)}
            </p>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs text-slate-500">Period Income</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-[#16A34A]">
              {formatINR(summary.monthlyIncome)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500">Period Expenses</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-red-600">
              {formatINR(summary.monthlyExpenses)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500">Budget Performance</p>
            <p className="tabular-nums mt-1 text-xl font-bold">
              {Math.round(summary.budgetUtilizationPct)}% used
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-slate-500">Savings Target Achievement</p>
            <p className="tabular-nums mt-1 text-xl font-bold text-[#16A34A]">
              {Math.round(summary.savingsProgressPct)}%
            </p>
          </Card>
        </div>
      )}

      {/* Main Scope Chart */}
      <Card>
        <CardHeader>
          <CardTitle>
            {scope === 'daily' && `Daily Expenses (${formatMonthLabel(selectedMonth)})`}
            {scope === 'weekly' && 'Weekly Income vs Expense Trends'}
            {scope === 'monthly' && '6-Month Income, Expense & Savings Comparison'}
            {scope === 'yearly' && '12-Month Annual Cash Flow & Savings History'}
          </CardTitle>
          <Badge variant="navy">{formatMonthLabel(selectedMonth)}</Badge>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {scope === 'daily' ? (
                <BarChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Bar dataKey="spent" name="Spent" fill="#142C42" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : scope === 'weekly' ? (
                <BarChart data={weeklySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Bar dataKey="income" name="Income" fill="#16A34A" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="spent" name="Spent" fill="#DC2626" radius={[5, 5, 0, 0]} />
                </BarChart>
              ) : (
                <LineChart data={monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={64} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Line type="monotone" dataKey="income" name="Income" stroke="#16A34A" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="expense" name="Expenses" stroke="#DC2626" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="savings" name="Saved" stroke="#142C42" strokeWidth={2.5} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Category Spending & Payment Method Analysis */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Category-wise Spending & Budget Performance</CardTitle>
          </CardHeader>
          <CardContent>
            {breakdown.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No expenses recorded for {formatMonthLabel(selectedMonth)}.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={breakdown.slice(0, 8)}
                      layout="vertical"
                      margin={{ left: 20, right: 16 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                      <XAxis type="number" tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="category" width={115} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                      <Bar dataKey="amount" name="Spent" radius={[0, 6, 6, 0]}>
                        {breakdown.slice(0, 8).map((item) => (
                          <Cell key={item.category} fill={item.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {breakdown.map((b) => (
                    <div key={b.category} className="flex items-center justify-between py-2">
                      <div>
                        <span className="font-semibold">{b.category}</span>
                        <span className="ml-2 text-slate-400">({b.count} txns)</span>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="font-bold">{formatINR(b.amount)}</span>
                        <span className="ml-2 text-slate-400">{b.percentage.toFixed(1)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Payment Method Analysis</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {paymentMethods.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No payment method activity for this month.
              </p>
            ) : (
              paymentMethods.map((pm) => (
                <div key={pm.method} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {pm.method} <span className="font-normal text-slate-400">({pm.count})</span>
                    </span>
                    <span className="tabular-nums font-bold">
                      {formatINR(pm.amount)} ({pm.percentage.toFixed(0)}%)
                    </span>
                  </div>
                  <ProgressBar value={pm.percentage} tone="navy" />
                </div>
              ))
            )}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => exportMonthlyReportPDF(dataset, selectedMonth)}
              >
                <Download className="h-3.5 w-3.5" />
                Download Full Monthly PDF
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
