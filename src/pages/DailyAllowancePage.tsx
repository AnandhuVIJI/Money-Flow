import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  Calculator,
  CheckCircle2,
  Flame,
  Landmark,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  Input,
  Label,
  ProgressBar,
  Select,
} from '@/components/ui/primitives'
import {
  calculateDailyAllowanceSystem,
  DEFAULT_ALERT_RULES,
} from '@/lib/daily-calculator'
import { computeDailySpendingSeries } from '@/lib/finance-engine'
import {
  formatCompactINR,
  formatDateDDMMYYYY,
  formatINR,
  getTodayIST,
} from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { AccountReservation, SpendingAlertType } from '@/types/finance'

const ALERT_RULE_LABELS: Array<{ key: SpendingAlertType; label: string }> = [
  { key: 'pct_50', label: '50% of daily allowance used' },
  { key: 'pct_75', label: '75% of daily allowance used' },
  { key: 'pct_90', label: '90% of daily allowance used' },
  { key: 'pct_100', label: '100% of daily allowance reached' },
  { key: 'exceeded', label: 'Daily allowance exceeded' },
  { key: 'low_balance', label: 'Account balance becomes low' },
  { key: 'bills_impact', label: 'Upcoming bills impact spending money' },
  { key: 'savings_at_risk', label: 'Monthly savings target at risk' },
]

export function DailyAllowancePage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const updateSpendingSettings = useFinanceStore((s) => s.updateSpendingSettings)
  const dismissSpendingAlert = useFinanceStore((s) => s.dismissSpendingAlert)
  const createAccountReservation = useFinanceStore((s) => s.createAccountReservation)
  const deleteAccountReservation = useFinanceStore((s) => s.deleteAccountReservation)
  const openTxModal = useFinanceStore((s) => s.openTxModal)

  const todayIST = getTodayIST()
  const calc = useMemo(
    () =>
      dataset
        ? calculateDailyAllowanceSystem(dataset, todayIST, selectedMonth)
        : null,
    [dataset, todayIST, selectedMonth],
  )

  const dailyHistory = useMemo(
    () =>
      dataset && calc
        ? computeDailySpendingSeries(
            dataset.transactions,
            selectedMonth,
            calc.dailySpendingLimit,
          )
        : [],
    [dataset, selectedMonth, calc],
  )

  // Settings form state
  const [calcMode, setCalcMode] = useState<'automatic' | 'manual'>('automatic')
  const [scopeMode, setScopeMode] = useState<'combined' | 'individual'>('combined')
  const [manualLimit, setManualLimit] = useState('0')
  const [monthlyLimit, setMonthlyLimit] = useState('0')
  const [minBalance, setMinBalance] = useState('0')
  const [useSavingsTarget, setUseSavingsTarget] = useState(true)
  const [protectedOverride, setProtectedOverride] = useState('0')
  const [reserveBills, setReserveBills] = useState(true)
  const [includedIds, setIncludedIds] = useState<string[]>([])
  const [alertRules, setAlertRules] = useState(DEFAULT_ALERT_RULES)

  // Account reservation mini-form
  const [resAccountId, setResAccountId] = useState('')
  const [resLabel, setResLabel] = useState('')
  const [resAmount, setResAmount] = useState('')
  const [resType, setResType] = useState<AccountReservation['reservation_type']>('buffer')

  useEffect(() => {
    if (!dataset) return
    const s = dataset.spendingSettings
    setCalcMode(s.calculation_mode)
    setScopeMode(s.account_scope_mode)
    setManualLimit(String(s.manual_daily_limit ?? 0))
    setMonthlyLimit(String(s.monthly_spending_limit ?? 0))
    setMinBalance(String(s.minimum_account_balance ?? 0))
    setUseSavingsTarget(s.use_monthly_savings_target)
    setProtectedOverride(String(s.protected_savings_amount ?? 0))
    setReserveBills(s.reserve_upcoming_bills)
    setIncludedIds(s.included_account_ids ?? [])
    setAlertRules({ ...DEFAULT_ALERT_RULES, ...(s.alert_rules ?? {}) })

    const activeAccs = dataset.accounts.filter((a) => !a.is_archived)
    if (activeAccs.length > 0 && !resAccountId) {
      setResAccountId(activeAccs[0].id)
    }
  }, [dataset, resAccountId])

  if (!dataset || !calc) return null

  const activeAccounts = dataset.accounts.filter((a) => !a.is_archived)
  const activeAlerts = (dataset.spendingAlerts ?? []).filter((a) => !a.is_dismissed)

  const zoneColors = {
    green: {
      ring: '#16A34A',
      badge: 'success' as const,
      tone: 'success' as const,
      text: 'text-[#16A34A]',
      bg: 'bg-emerald-50 dark:bg-emerald-950/30',
    },
    orange: {
      ring: '#EA580C',
      badge: 'warning' as const,
      tone: 'warning' as const,
      text: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-50 dark:bg-orange-950/30',
    },
    red: {
      ring: '#DC2626',
      badge: 'danger' as const,
      tone: 'danger' as const,
      text: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-50 dark:bg-red-950/30',
    },
  }[calc.zoneStatus]

  const clampedRingPct = Math.max(0, Math.min(100, calc.dailyUtilizationPct))
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (clampedRingPct / 100) * circumference

  const handleToggleAccountInclusion = async (accId: string) => {
    const base =
      includedIds.length > 0
        ? includedIds
        : activeAccounts
            .filter((a) => a.account_type !== 'credit_card')
            .map((a) => a.id)
    const next = base.includes(accId)
      ? base.filter((id) => id !== accId)
      : [...base, accId]
    if (next.length === 0) return
    setIncludedIds(next)
    await updateSpendingSettings({ included_account_ids: next })
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    await updateSpendingSettings({
      calculation_mode: calcMode,
      account_scope_mode: scopeMode,
      manual_daily_limit: Number(manualLimit || 0),
      monthly_spending_limit: Number(monthlyLimit || 0),
      minimum_account_balance: Number(minBalance || 0),
      use_monthly_savings_target: useSavingsTarget,
      protected_savings_amount: Number(protectedOverride || 0),
      reserve_upcoming_bills: reserveBills,
      included_account_ids: includedIds,
      alert_rules: alertRules,
    })
  }

  const handleAddReservation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resAccountId || !resLabel.trim() || !resAmount) return
    await createAccountReservation({
      account_id: resAccountId,
      label: resLabel.trim(),
      amount: Number(resAmount),
      reservation_type: resType,
    })
    setResLabel('')
    setResAmount('')
  }

  return (
    <div className="space-y-6">
      {/* Insufficient Balance Warning Banner */}
      {calc.isInsufficientBalance && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-bold">Insufficient Spendable Balance (₹0 Safe Daily Allowance)</p>
            <p className="mt-0.5">
              After reserving {formatINR(calc.reservedBills)} in upcoming bills,{' '}
              {formatINR(calc.protectedSavings)} in protected savings, and{' '}
              {formatINR(calc.minimumAccountBalance)} minimum buffer from your{' '}
              {formatINR(calc.startOfDaySelectedBalance)} selected balance, no safe spending surplus
              remains.
            </p>
          </div>
        </div>
      )}

      {/* Hero Section: MY DAILY ALLOWANCE + Balance-Based Calculator */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 1-3: Today's Allowance, Spent Today, Remaining Allowance + Circular Progress */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex-wrap">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-orange-500" />
              <CardTitle>MY DAILY ALLOWANCE</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={zoneColors.badge}>{calc.zoneLabel}</Badge>
              <Button size="sm" variant="accent" onClick={() => openTxModal('expense')}>
                <Plus className="h-3.5 w-3.5" /> Log Expense
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              {/* Circular Gauge */}
              <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 124 124">
                  <circle
                    cx="62"
                    cy="62"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    className="text-slate-100 dark:text-slate-800"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r={radius}
                    fill="none"
                    stroke={zoneColors.ring}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute text-center">
                  <p className={`tabular-nums text-xl font-extrabold ${zoneColors.text}`}>
                    {Math.round(calc.dailyUtilizationPct)}%
                  </p>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Used Today
                  </p>
                </div>
              </div>

              {/* Core Numbers */}
              <div className="grid w-full flex-1 grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500">Today&apos;s Allowance</p>
                  <p className="tabular-nums mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                    {formatINR(calc.dailySpendingLimit)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {calc.calculationMode === 'automatic' ? 'Auto Balance Mode' : 'Manual Mode'}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500">Spent Today</p>
                  <p className="tabular-nums mt-0.5 text-xl font-bold text-red-600">
                    {formatINR(calc.spentToday)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Excludes internal transfers
                  </p>
                </div>

                <div className={`rounded-xl p-3 ${zoneColors.bg}`}>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {calc.overspentAmount > 0 ? 'Overspent Today' : 'Remaining Today'}
                  </p>
                  <p className={`tabular-nums mt-0.5 text-xl font-bold ${zoneColors.text}`}>
                    {calc.overspentAmount > 0
                      ? `-${formatINR(calc.overspentAmount)}`
                      : formatINR(calc.remainingDailyAllowance)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500">Recommended / Day</p>
                  <p className="tabular-nums mt-0.5 text-xl font-bold text-[#142C42] dark:text-sky-400">
                    {formatINR(calc.recommendedDailyExact, calc.recommendedDailyExact % 1 !== 0)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {calc.remainingDays} remaining days
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <ProgressBar value={calc.dailyUtilizationPct} tone={zoneColors.tone} />
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                <span>Green: Safe (&lt;75%)</span>
                <span>Orange: Warning (75–100%)</span>
                <span>Red: Exceeded (&gt;100%)</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 4-7: Account Balance-Based Calculator Breakdown */}
        <Card className="lg:col-span-5 bg-[#142C42] text-white border-[#142C42]">
          <CardHeader className="flex-wrap">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-emerald-400" />
              <CardTitle className="text-white">Balance-Based Daily Calculator</CardTitle>
            </div>
            <Badge variant="success">Live DB Sync</Badge>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-slate-300">Selected Account Balance (Start of Day)</span>
              <span className="tabular-nums font-bold text-white">
                {formatINR(calc.startOfDaySelectedBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-slate-300">− Reserved Unpaid Bills</span>
              <span className="tabular-nums font-semibold text-orange-300">
                −{formatINR(calc.reservedBills)}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-slate-300">− Protected Savings Target</span>
              <span className="tabular-nums font-semibold text-emerald-300">
                −{formatINR(calc.protectedSavings)}
              </span>
            </div>
            {calc.minimumAccountBalance > 0 && (
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-slate-300">− Minimum Balance Buffer</span>
                <span className="tabular-nums font-semibold text-slate-200">
                  −{formatINR(calc.minimumAccountBalance)}
                </span>
              </div>
            )}

            <div className="rounded-xl bg-white/10 p-3">
              <div className="flex items-center justify-between">
                <span className="text-slate-200">Safe Spending Balance</span>
                <span className="tabular-nums text-base font-bold text-emerald-400">
                  {formatINR(calc.safeSpendingBalance)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
                <span>÷ {calc.remainingDays} Remaining Days in Month</span>
                <span className="tabular-nums font-bold text-white">
                  {formatINR(calc.recommendedDailyExact, calc.recommendedDailyExact % 1 !== 0)} / day
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 text-[11px] text-slate-300">
              <span>Current Live Selected Balance</span>
              <span className="tabular-nums font-semibold text-white">
                {formatINR(calc.currentSelectedBalance)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Section: Account-Wise Balance Monitoring */}
      <Card>
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
            <CardTitle>Account-Wise Balance Monitoring</CardTitle>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(['combined', 'individual'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setScopeMode(mode)
                  void updateSpendingSettings({ account_scope_mode: mode })
                }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize cursor-pointer ${
                  scopeMode === mode
                    ? 'bg-[#142C42] text-white dark:bg-emerald-600'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {mode === 'combined' ? 'Combined Balance Mode' : 'Individual Account Mode'}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {calc.accountMonitors.map((item) => (
              <div
                key={item.account.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  item.includedInCalculation
                    ? 'border-[#142C42]/30 bg-white dark:border-emerald-700/50 dark:bg-slate-900/60'
                    : 'border-slate-200/70 bg-slate-50/50 opacity-80 dark:border-slate-800 dark:bg-slate-900/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: item.account.color }}
                    />
                    <div>
                      <p className="text-sm font-bold">{item.account.name}</p>
                      <p className="text-[11px] capitalize text-slate-400">
                        {item.account.account_type.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.includedInCalculation}
                      onChange={() => void handleToggleAccountInclusion(item.account.id)}
                    />
                    Include
                  </label>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                    <p className="text-[10px] text-slate-400">Current</p>
                    <p className="tabular-nums font-bold">{formatINR(item.currentBalance)}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                    <p className="text-[10px] text-slate-400">Reserved Bills</p>
                    <p className="tabular-nums font-semibold text-orange-600">
                      {formatINR(item.reservedBillAmount)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50/70 p-2 dark:bg-emerald-950/30">
                    <p className="text-[10px] text-slate-500">Available</p>
                    <p className="tabular-nums font-bold text-[#16A34A]">
                      {formatINR(item.availableBalance)}
                    </p>
                  </div>
                </div>

                {scopeMode === 'individual' && (
                  <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[#142C42]/5 px-2.5 py-1.5 text-[11px] dark:bg-sky-950/30">
                    <span>Individual Daily Allowance:</span>
                    <strong className="tabular-nums">
                      {formatINR(Math.round(item.recommendedDailyForAccount))}/day (Spent today:{' '}
                      {formatINR(item.todaySpent)})
                    </strong>
                  </div>
                )}

                <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent Transactions
                  </p>
                  {item.recentTransactions.length === 0 ? (
                    <p className="mt-1 text-[11px] text-slate-400">No recent activity</p>
                  ) : (
                    <div className="mt-1.5 space-y-1">
                      {item.recentTransactions.slice(0, 3).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between text-[11px]">
                          <span className="truncate pr-2 text-slate-600 dark:text-slate-300">
                            {tx.title}
                          </span>
                          <span
                            className={`tabular-nums shrink-0 font-semibold ${
                              tx.type === 'income'
                                ? 'text-[#16A34A]'
                                : tx.type === 'expense'
                                  ? 'text-red-600'
                                  : 'text-slate-500'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}
                            {formatINR(tx.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Section: Monthly Spending Forecast & Smart Recommendations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#142C42] dark:text-sky-400" />
              <CardTitle>Monthly Spending Forecast</CardTitle>
            </div>
            <Badge variant="navy">Actual vs Estimated</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Current Monthly Spend</span>
                  <Badge variant="default">Actual</Badge>
                </div>
                <p className="tabular-nums mt-1.5 text-lg font-bold text-red-600">
                  {formatINR(calc.forecast.currentMonthlySpending)}
                </p>
                <p className="text-[11px] text-slate-400">
                  Avg daily: {formatINR(Math.round(calc.forecast.averageDailySpending))}/day
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Est. Month-End Spend</span>
                  <Badge variant="warning">Estimated</Badge>
                </div>
                <p className="tabular-nums mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                  {formatINR(Math.round(calc.forecast.estimatedMonthEndExpenses))}
                </p>
                <p className="text-[11px] text-slate-400">
                  Projected next {calc.remainingDays}d:{' '}
                  {formatINR(Math.round(calc.forecast.projectedRemainingSpending))}
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Est. Month-End Balance</span>
                  <Badge variant="navy">Estimated</Badge>
                </div>
                <p
                  className={`tabular-nums mt-1.5 text-lg font-bold ${
                    calc.forecast.estimatedMonthEndBalance < 0 ? 'text-red-600' : 'text-[#16A34A]'
                  }`}
                >
                  {formatINR(Math.round(calc.forecast.estimatedMonthEndBalance))}
                </p>
                <p className="text-[11px] text-slate-400">
                  From {formatINR(calc.forecast.currentSelectedBalance)} actual
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Est. Monthly Savings</span>
                  <Badge variant="success">Estimated</Badge>
                </div>
                <p className="tabular-nums mt-1.5 text-lg font-bold text-[#16A34A]">
                  {formatINR(Math.round(calc.forecast.estimatedMonthlySavings))}
                </p>
                <p className="text-[11px] text-slate-400">
                  Safe spend left: {formatINR(Math.round(calc.forecast.remainingSafeSpendingAmount))}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#16A34A]" />
              <CardTitle>Smart Spending Recommendations</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {calc.recommendations.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Record transactions and budgets to generate real-data recommendations.
              </p>
            ) : (
              calc.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">{rec.title}</p>
                    <Badge
                      variant={
                        rec.tone === 'positive'
                          ? 'success'
                          : rec.tone === 'danger'
                            ? 'danger'
                            : rec.tone === 'warning'
                              ? 'warning'
                              : 'navy'
                      }
                    >
                      {rec.tone === 'positive'
                        ? 'Safe'
                        : rec.tone === 'danger'
                          ? 'Action'
                          : rec.tone === 'warning'
                            ? 'Watch'
                            : 'Info'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    {rec.detail}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section: Daily Spending History & Smart Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Daily Spending History vs Daily Allowance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} interval={2} />
                  <YAxis
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                    tick={{ fontSize: 11 }}
                    width={58}
                  />
                  <Tooltip
                    labelFormatter={(d) => `Day ${d}`}
                    formatter={(val) => formatINR(Number(val ?? 0))}
                  />
                  {calc.dailySpendingLimit > 0 && (
                    <ReferenceLine
                      y={calc.dailySpendingLimit}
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

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-orange-500" />
              <CardTitle>Spending Alerts ({activeAlerts.length})</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="max-h-64 space-y-2.5 overflow-y-auto">
            {activeAlerts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
                No active spending alerts. Your spending is on track!
              </div>
            ) : (
              activeAlerts.map((al) => (
                <div
                  key={al.id}
                  className={`rounded-xl border p-3 text-xs ${
                    al.severity === 'danger'
                      ? 'border-red-200 bg-red-50/70 dark:border-red-900 dark:bg-red-950/30'
                      : al.severity === 'warning'
                        ? 'border-orange-200 bg-orange-50/70 dark:border-orange-900 dark:bg-orange-950/30'
                        : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{al.title}</p>
                      <p className="mt-0.5 text-[11px] opacity-85">{al.message}</p>
                      <p className="mt-1 text-[10px] opacity-60">
                        {formatDateDDMMYYYY(al.alert_date)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void dismissSpendingAlert(al.id)}
                      className="text-[11px] font-semibold underline opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section: Upcoming Bills & Account Reservations + Custom Spending Settings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-orange-500" />
              <CardTitle>Reserved Unpaid Bills & Earmarks</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-xs">
              {calc.unpaidBillsList.length === 0 && (dataset.accountReservations ?? []).length === 0 ? (
                <p className="text-slate-400">No unpaid bills reserved for this month.</p>
              ) : (
                <>
                  {calc.unpaidBillsList.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold">{b.name}</p>
                        <p className="text-[11px] text-slate-400">
                          Due {formatDateDDMMYYYY(b.due_date)} · Unpaid Bill
                        </p>
                      </div>
                      <span className="tabular-nums font-bold text-orange-600">
                        {formatINR(b.amount)}
                      </span>
                    </div>
                  ))}
                  {(dataset.accountReservations ?? []).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold">{r.label}</p>
                        <p className="text-[11px] capitalize text-slate-400">
                          {r.reservation_type} reservation
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-bold">{formatINR(r.amount)}</span>
                        <button
                          type="button"
                          onClick={() => void deleteAccountReservation(r.id)}
                          className="text-slate-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>

            <form
              onSubmit={handleAddReservation}
              className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900"
            >
              <p className="text-xs font-semibold">Add Account Reservation / Buffer</p>
              <div className="grid grid-cols-2 gap-2">
                <Select value={resAccountId} onChange={(e) => setResAccountId(e.target.value)}>
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
                <Select
                  value={resType}
                  onChange={(e) =>
                    setResType(e.target.value as AccountReservation['reservation_type'])
                  }
                >
                  <option value="buffer">Emergency Buffer</option>
                  <option value="bill">Bill Reservation</option>
                  <option value="savings">Savings Lock</option>
                  <option value="custom">Custom Hold</option>
                </Select>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Label (e.g. Weekend travel hold)"
                  value={resLabel}
                  onChange={(e) => setResLabel(e.target.value)}
                  className="flex-1"
                />
                <Input
                  type="number"
                  min="1"
                  placeholder="₹"
                  value={resAmount}
                  onChange={(e) => setResAmount(e.target.value)}
                  className="w-24"
                />
                <Button type="submit" size="md">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Custom Spending Settings & Alert Thresholds */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
              <CardTitle>Custom Spending Settings & Alert Thresholds</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Daily Calculation Mode</Label>
                  <Select
                    value={calcMode}
                    onChange={(e) => setCalcMode(e.target.value as 'automatic' | 'manual')}
                  >
                    <option value="automatic">Automatic (Balance ÷ Days)</option>
                    <option value="manual">Manual Fixed Limit</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Manual Daily Limit (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    disabled={calcMode !== 'manual'}
                    value={manualLimit}
                    onChange={(e) => setManualLimit(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Monthly Spending Limit (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={monthlyLimit}
                    onChange={(e) => setMonthlyLimit(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Min Account Balance Buffer (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={minBalance}
                    onChange={(e) => setMinBalance(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Protected Savings Source</Label>
                  <Select
                    value={useSavingsTarget ? 'target' : 'custom'}
                    onChange={(e) => setUseSavingsTarget(e.target.value === 'target')}
                  >
                    <option value="target">Sync Monthly Savings Target</option>
                    <option value="custom">Custom Protected Amount</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Protected Savings Amount (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    disabled={useSavingsTarget}
                    value={useSavingsTarget ? String(calc.protectedSavings) : protectedOverride}
                    onChange={(e) => setProtectedOverride(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reserveBills}
                  onChange={(e) => setReserveBills(e.target.checked)}
                />
                Automatically reserve unpaid upcoming bills from available spending balance
              </label>

              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Enable / Disable Spending Alerts
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {ALERT_RULE_LABELS.map((rule) => (
                    <label
                      key={rule.key}
                      className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800 cursor-pointer"
                    >
                      <span>{rule.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(alertRules[rule.key])}
                        onChange={(e) =>
                          setAlertRules((prev) => ({
                            ...prev,
                            [rule.key]: e.target.checked,
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="accent">
                  Save Daily Calculator Settings
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
