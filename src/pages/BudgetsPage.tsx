import { useEffect, useMemo, useState } from 'react'
import { Flame, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  ProgressBar,
  Select,
} from '@/components/ui/primitives'
import {
  computeCategoryBreakdown,
  computeMonthlySummary,
  getEffectiveMonthlyBudgetConfig,
} from '@/lib/finance-engine'
import { formatINR, formatMonthLabel } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'

export function BudgetsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const saveMonthlyBudget = useFinanceStore((s) => s.saveMonthlyBudget)
  const saveCategoryBudget = useFinanceStore((s) => s.saveCategoryBudget)
  const deleteCategoryBudget = useFinanceStore((s) => s.deleteCategoryBudget)
  const saveProfile = useFinanceStore((s) => s.saveProfile)

  const summary = useMemo(
    () => (dataset ? computeMonthlySummary(dataset, selectedMonth) : null),
    [dataset, selectedMonth],
  )
  const breakdown = useMemo(
    () => (dataset ? computeCategoryBreakdown(dataset, selectedMonth) : []),
    [dataset, selectedMonth],
  )

  const [incomePlan, setIncomePlan] = useState('0')
  const [expenseBudget, setExpenseBudget] = useState('0')
  const [savingsTarget, setSavingsTarget] = useState('0')
  const [dailyOverride, setDailyOverride] = useState('')
  const [dailyMode, setDailyMode] = useState<'smart' | 'manual'>('smart')
  const [rolloverDaily, setRolloverDaily] = useState(false)

  const [catId, setCatId] = useState('')
  const [catLimit, setCatLimit] = useState('')

  useEffect(() => {
    if (!dataset) return
    const cfg = getEffectiveMonthlyBudgetConfig(dataset.budgets, dataset.profile, selectedMonth)
    setIncomePlan(String(cfg.monthlyIncomePlan))
    setExpenseBudget(String(cfg.monthlyExpenseBudget))
    setSavingsTarget(String(cfg.monthlySavingsTarget))
    setDailyOverride(
      cfg.dailyLimitOverride != null
        ? String(cfg.dailyLimitOverride)
        : dataset.profile.daily_spending_target > 0
          ? String(dataset.profile.daily_spending_target)
          : '',
    )
    setDailyMode(dataset.profile.daily_target_mode)
    setRolloverDaily(dataset.profile.rollover_unused_daily)

    const expCats = dataset.categories.filter((c) => c.kind === 'expense')
    if (expCats.length > 0 && !catId) setCatId(expCats[0].id)
  }, [dataset, selectedMonth, catId])

  if (!dataset || !summary) return null

  const expenseCategories = dataset.categories.filter((c) => c.kind === 'expense')
  const categoryBudgets = dataset.budgets.filter(
    (b) => b.month_key === selectedMonth && Boolean(b.category_id),
  )

  const handleSaveMonthlyPlan = async (e: React.FormEvent) => {
    e.preventDefault()
    const manualVal = dailyOverride ? Number(dailyOverride) : null
    await saveMonthlyBudget(selectedMonth, {
      monthly_income_plan: Number(incomePlan || 0),
      monthly_expense_limit: Number(expenseBudget || 0),
      monthly_savings_target: Number(savingsTarget || 0),
      daily_limit_override: dailyMode === 'manual' ? manualVal : null,
    })
    await saveProfile({
      monthly_income_target: Number(incomePlan || 0),
      monthly_expense_budget: Number(expenseBudget || 0),
      monthly_savings_target: Number(savingsTarget || 0),
      daily_spending_target: manualVal ?? 0,
      daily_target_mode: dailyMode,
      rollover_unused_daily: rolloverDaily,
    })
  }

  const handleAddCategoryBudget = async (e: React.FormEvent) => {
    e.preventDefault()
    const cat = expenseCategories.find((c) => c.id === catId)
    if (!cat || !catLimit || Number(catLimit) <= 0) return
    await saveCategoryBudget(selectedMonth, cat.id, cat.name, Number(catLimit))
    setCatLimit('')
  }

  const dailyTone =
    summary.dailyAlertLevel === 'exceeded'
      ? 'danger'
      : summary.dailyAlertLevel === 'approaching' || summary.dailyAlertLevel === 'reached'
        ? 'warning'
        : 'success'

  return (
    <div className="space-y-6">
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Monthly Budget</p>
          <p className="tabular-nums mt-1 text-2xl font-bold">
            {formatINR(summary.monthlyExpenseBudget)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">{formatMonthLabel(selectedMonth)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Amount Spent</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-red-600">
            {formatINR(summary.monthlyExpenses)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {Math.round(summary.budgetUtilizationPct)}% of budget utilized
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Remaining Budget</p>
          <p
            className={`tabular-nums mt-1 text-2xl font-bold ${
              summary.remainingMonthlyBudget < 0 ? 'text-red-600' : 'text-[#16A34A]'
            }`}
          >
            {formatINR(summary.remainingMonthlyBudget)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">{summary.remainingDays} days remaining</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Recommended Daily Allowance</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[#142C42] dark:text-sky-400">
            {formatINR(Math.round(summary.recommendedDailyAllowance))}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Avg daily spend: {formatINR(Math.round(summary.averageDailySpending))}
          </p>
        </Card>
      </div>

      {/* Daily Spending Target + Monthly Budget Config */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-500" />
              <CardTitle>Smart Daily Spending Target</CardTitle>
            </div>
            <Badge variant={dailyTone === 'success' ? 'success' : dailyTone}>
              {summary.dailyAlertLevel === 'exceeded'
                ? 'Budget Exceeded'
                : summary.dailyAlertLevel === 'reached'
                  ? 'Target Reached'
                  : summary.dailyAlertLevel === 'approaching'
                    ? 'Approaching Limit'
                    : 'Normal'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Active Daily Limit ({dailyMode === 'smart' ? 'Smart Auto' : 'Manual Override'})</span>
                <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                  {formatINR(Math.round(summary.effectiveDailyTarget))}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>Spent Today</span>
                <span className="tabular-nums font-bold text-red-600">
                  {formatINR(summary.todaySpent)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>Remaining Daily Allowance</span>
                <span
                  className={`tabular-nums font-bold ${
                    summary.remainingDailyAllowance < 0 ? 'text-red-600' : 'text-[#16A34A]'
                  }`}
                >
                  {formatINR(Math.round(summary.remainingDailyAllowance))}
                </span>
              </div>
              <ProgressBar
                value={summary.dailyUtilizationPct}
                tone={dailyTone}
                className="mt-3"
              />
              <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                <span>50% Normal</span>
                <span>75% Approaching</span>
                <span>100% Reached</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Formula: Remaining Monthly Budget ÷ Remaining Days
              </p>
              <p className="mt-1">
                Unused daily allowance is{' '}
                <strong>{rolloverDaily ? 'rolled over' : 'NOT carried over'}</strong> to the next
                day unless enabled below.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Configure Monthly & Daily Targets</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveMonthlyPlan} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Monthly Income Plan (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={incomePlan}
                    onChange={(e) => setIncomePlan(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Expense Budget (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={expenseBudget}
                    onChange={(e) => setExpenseBudget(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Savings Target (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={savingsTarget}
                    onChange={(e) => setSavingsTarget(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Daily Target Mode</Label>
                  <Select
                    value={dailyMode}
                    onChange={(e) => setDailyMode(e.target.value as 'smart' | 'manual')}
                  >
                    <option value="smart">Smart Auto (Remaining ÷ Days)</option>
                    <option value="manual">Manual Daily Override</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Manual Daily Limit (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    disabled={dailyMode !== 'manual'}
                    placeholder="e.g. 500"
                    value={dailyOverride}
                    onChange={(e) => setDailyOverride(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rolloverDaily}
                  onChange={(e) => setRolloverDaily(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Roll over unused daily allowance to the next day
              </label>

              <div className="flex justify-end">
                <Button type="submit" variant="accent">
                  Save Budget Plan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Category-wise Monthly Budgets */}
      <Card>
        <CardHeader>
          <CardTitle>Category-wise Monthly Budgets</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleAddCategoryBudget}
            className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900"
          >
            <div className="min-w-[200px] flex-1 space-y-1">
              <Label>Expense Category</Label>
              <Select value={catId} onChange={(e) => setCatId(e.target.value)}>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-40 space-y-1">
              <Label>Monthly Cap (₹)</Label>
              <Input
                type="number"
                min="1"
                required
                placeholder="e.g. 4000"
                value={catLimit}
                onChange={(e) => setCatLimit(e.target.value)}
              />
            </div>
            <Button type="submit" size="md">
              <Plus className="h-4 w-4" />
              Set Category Limit
            </Button>
          </form>

          {categoryBudgets.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">
              No category-specific budgets set for {formatMonthLabel(selectedMonth)}.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {categoryBudgets.map((b) => {
                const spent =
                  breakdown.find((x) => x.category === b.category_name)?.amount ?? 0
                const pct = b.category_limit > 0 ? (spent / b.category_limit) * 100 : 0
                const tone = pct > 100 ? 'danger' : pct >= 75 ? 'warning' : 'success'
                return (
                  <div
                    key={b.id}
                    className="rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{b.category_name}</span>
                        {pct > 100 && <ShieldAlert className="h-3.5 w-3.5 text-red-600" />}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-xs font-semibold">
                          {formatINR(spent)} / {formatINR(b.category_limit)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteCategoryBudget(b.id)}
                          className="text-slate-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <ProgressBar value={pct} tone={tone} className="mt-2.5" />
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                      <span>{Math.round(pct)}% used</span>
                      <span>
                        {b.category_limit - spent >= 0
                          ? `${formatINR(b.category_limit - spent)} left`
                          : `${formatINR(spent - b.category_limit)} over`}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
