import { useMemo } from 'react'
import {
  Archive,
  ArrowLeftRight,
  Calculator,
  Edit3,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Trash2,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BankLogo } from '@/components/accounts/BankLogo'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
} from '@/components/ui/primitives'
import { calculateDailyAllowanceSystem } from '@/lib/daily-calculator'
import { formatDateDDMMYYYY, formatINR } from '@/lib/format'
import { ACCOUNT_SUBTYPE_LABELS, INDIAN_BANK_DIRECTORY } from '@/lib/indian-banks'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { Account } from '@/types/finance'

interface BankAccountsOverviewProps {
  onAddAccount: () => void
  onEditAccount: (account: Account) => void
  onReconcileAccount: (account: Account) => void
  onViewHistory: (accountId: string) => void
  onTransferFrom: (accountId: string) => void
  onGoToDailyAllowance: () => void
}

export function BankAccountsOverview({
  onAddAccount,
  onEditAccount,
  onReconcileAccount,
  onViewHistory,
  onTransferFrom,
  onGoToDailyAllowance,
}: BankAccountsOverviewProps) {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const openTxModal = useFinanceStore((s) => s.openTxModal)
  const updateAccount = useFinanceStore((s) => s.updateAccount)
  const deleteAccount = useFinanceStore((s) => s.deleteAccount)
  const reconcileAccounts = useFinanceStore((s) => s.reconcileAccounts)
  const pushToast = useFinanceStore((s) => s.pushToast)

  const banks = useMemo(
    () => (dataset?.banks?.length ? dataset.banks : INDIAN_BANK_DIRECTORY),
    [dataset?.banks],
  )

  const dailyCalc = useMemo(
    () => (dataset ? calculateDailyAllowanceSystem(dataset) : null),
    [dataset],
  )

  const accountStats = useMemo(() => {
    const map = new Map<
      string,
      { monthExpense: number; monthIncome: number; recentTxTitle?: string; recentTxDate?: string }
    >()
    const sorted = [...(dataset?.transactions ?? [])].sort((a, b) =>
      `${b.tx_date} ${b.tx_time}`.localeCompare(`${a.tx_date} ${a.tx_time}`),
    )
    for (const tx of sorted) {
      if (!tx.account_id) continue
      const entry = map.get(tx.account_id) ?? { monthExpense: 0, monthIncome: 0 }
      if (!entry.recentTxTitle) {
        entry.recentTxTitle = `${tx.title} (${formatINR(tx.amount)})`
        entry.recentTxDate = formatDateDDMMYYYY(tx.tx_date)
      }
      if (tx.tx_date.startsWith(selectedMonth)) {
        if (tx.type === 'expense') entry.monthExpense += Number(tx.amount)
        if (tx.type === 'income') entry.monthIncome += Number(tx.amount)
      }
      map.set(tx.account_id, entry)
    }
    return map
  }, [dataset?.transactions, selectedMonth])

  if (!dataset || !dailyCalc) return null

  const activeAccounts = dataset.accounts.filter((a) => !a.is_archived)
  const archivedAccounts = dataset.accounts.filter((a) => a.is_archived)
  const totalCashBalance = activeAccounts.reduce((s, a) => s + Number(a.current_balance), 0)
  const selectedForDailyBalance = activeAccounts
    .filter((a) => a.include_in_daily_calc !== false)
    .reduce((s, a) => s + Number(a.current_balance), 0)
  const totalCardDue = (dataset.creditCards ?? [])
    .filter((c) => !c.is_archived)
    .reduce((s, c) => s + Number(c.outstanding_balance), 0)

  const chartData = activeAccounts.map((acc) => {
    const st = accountStats.get(acc.id)
    return {
      name: acc.name.length > 14 ? `${acc.name.slice(0, 12)}…` : acc.name,
      Income: Math.round(st?.monthIncome ?? 0),
      Expenses: Math.round(st?.monthExpense ?? 0),
    }
  })

  const handleDelete = async (acc: Account) => {
    const confirmed = window.confirm(
      `Delete "${acc.name}"? Accounts with existing transactions should be archived instead.`,
    )
    if (!confirmed) return
    try {
      await deleteAccount(acc.id)
    } catch (err) {
      pushToast({
        title: 'Cannot delete account',
        description: err instanceof Error ? err.message : 'Archive this account instead.',
        variant: 'error',
      })
    }
  }

  return (
    <div className="space-y-5">
      {/* Top KPI & Daily Allowance Bridge */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5 bg-gradient-to-br from-[#142C42] to-[#1e405f] text-white border-0">
          <CardContent className="pt-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-slate-300">
                  Combined Indian Bank & Cash Balance
                </p>
                <p className="mt-1 text-3xl font-bold tabular-nums">
                  {formatINR(totalCashBalance)}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                onClick={() => void reconcileAccounts()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recalculate
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-xs">
              <div>
                <p className="text-slate-300">Selected for Daily Calc</p>
                <p className="mt-0.5 font-semibold text-emerald-300 tabular-nums">
                  {formatINR(selectedForDailyBalance)}
                </p>
              </div>
              <div>
                <p className="text-slate-300">Credit Card Dues (Separate)</p>
                <p className="mt-0.5 font-semibold text-amber-300 tabular-nums">
                  {formatINR(totalCardDue)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#16A34A]" />
                <CardTitle>Smart Daily Spending Calculator Link</CardTitle>
              </div>
              <Button variant="ghost" size="sm" onClick={onGoToDailyAllowance}>
                Open Daily Allowance →
              </Button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Uses only accounts toggled &ldquo;Include in Daily Calc&rdquo; — never counts credit card limits.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-900 text-xs">
              <div>
                <p className="text-slate-500">Selected Cash</p>
                <p className="mt-0.5 font-bold tabular-nums">{formatINR(dailyCalc.currentSelectedBalance)}</p>
              </div>
              <div>
                <p className="text-slate-500">Bills + Savings Reserve</p>
                <p className="mt-0.5 font-bold text-orange-600 tabular-nums">
                  -{formatINR(dailyCalc.reservedBills + dailyCalc.protectedSavings)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Safe Spending Pool</p>
                <p className="mt-0.5 font-bold text-[#142C42] dark:text-white tabular-nums">
                  {formatINR(dailyCalc.safeSpendingBalance)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Daily Allowance ({dailyCalc.remainingDays}d)</p>
                <p className="mt-0.5 font-bold text-[#16A34A] tabular-nums">
                  {formatINR(dailyCalc.recommendedDailyExact)}/day
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bank Account Cards Grid */}
      {activeAccounts.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={<Plus className="h-6 w-6" />}
              title="No Indian bank accounts yet"
              description="Add your SBI, HDFC, ICICI, Axis, Federal Bank, UPI wallet, or Cash wallet."
              action={
                <Button variant="accent" size="sm" onClick={onAddAccount}>
                  Add Bank Account
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeAccounts.map((acc) => {
            const st = accountStats.get(acc.id)
            const includedInDaily = acc.include_in_daily_calc !== false
            return (
              <Card key={acc.id} className="overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="h-1.5" style={{ backgroundColor: acc.color }} />
                  <CardHeader className="pb-2">
                    <div className="flex w-full min-w-0 items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <BankLogo
                          bankId={acc.bank_id}
                          bankName={acc.bank_name || acc.institution}
                          fallbackColor={acc.color}
                          banks={banks}
                        />
                        <div className="min-w-0">
                          <CardTitle className="truncate">{acc.name}</CardTitle>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {acc.bank_name || acc.institution || 'Personal Account'}
                            {acc.masked_account_number
                              ? ` · ${acc.masked_account_number}`
                              : acc.last_four
                                ? ` · XXXX${acc.last_four}`
                                : ''}
                          </p>
                        </div>
                      </div>
                      <Badge variant="default" className="shrink-0 px-2 text-[10px]">
                        {(ACCOUNT_SUBTYPE_LABELS[acc.account_subtype ?? 'savings'] ?? acc.account_type).replace(' Account', '')}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-[11px] text-slate-400">Current Balance</p>
                        <p className="text-2xl font-bold text-[#142C42] dark:text-white tabular-nums">
                          {formatINR(acc.current_balance)}
                        </p>
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includedInDaily}
                          onChange={() =>
                            void updateAccount(acc.id, {
                              include_in_daily_calc: !includedInDaily,
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#16A34A]"
                        />
                        In Daily Calc
                      </label>
                    </div>

                    {(acc.ifsc_code || acc.branch_name) && (
                      <p className="text-[11px] text-slate-500 truncate">
                        {acc.ifsc_code ? `IFSC: ${acc.ifsc_code}` : ''}
                        {acc.ifsc_code && acc.branch_name ? ' · ' : ''}
                        {acc.branch_name || ''}
                      </p>
                    )}

                    <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] dark:bg-slate-900 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Monthly Spending</span>
                        <span className="font-semibold text-red-600 tabular-nums">
                          {formatINR(st?.monthExpense ?? 0)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Recent Tx</span>
                        <span className="truncate text-slate-700 dark:text-slate-200">
                          {st?.recentTxTitle
                            ? `${st.recentTxTitle} (${st.recentTxDate})`
                            : 'No transactions yet'}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                  <Button variant="ghost" size="sm" onClick={() => onViewHistory(acc.id)}>
                    <History className="h-3.5 w-3.5" />
                    Details
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => onReconcileAccount(acc)}>
                    <Scale className="h-3.5 w-3.5" />
                    Update Bal
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openTxModal('expense')}>
                    <Plus className="h-3.5 w-3.5" />
                    Tx
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => onTransferFrom(acc.id)}>
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Transfer
                  </Button>
                  <Button variant="ghost" size="icon" title="Edit Account" onClick={() => onEditAccount(acc)}>
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Archive Account"
                    onClick={() => void updateAccount(acc.id, { is_archived: true })}
                  >
                    <Archive className="h-3.5 w-3.5 text-slate-500" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Delete Account"
                    onClick={() => void handleDelete(acc)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Account-Wise Spending Chart */}
      {chartData.length > 0 && (
        <Card>
          <CardHeader className="flex-col items-start gap-1">
            <CardTitle>Account-Wise Cash Flow ({selectedMonth})</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monthly income vs expenses tracked per bank account and wallet
            </p>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Income" fill="#16A34A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Expenses" fill="#DC2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Archived Accounts */}
      {archivedAccounts.length > 0 && (
        <Card>
          <CardHeader className="flex-col items-start gap-1">
            <CardTitle>Archived Accounts ({archivedAccounts.length})</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Historical accounts preserved for accurate transaction history
            </p>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
            {archivedAccounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <BankLogo bankId={acc.bank_id} bankName={acc.bank_name} size="sm" banks={banks} />
                  <div>
                    <p className="font-semibold">{acc.name}</p>
                    <p className="text-[11px] text-slate-500">
                      Balance: {formatINR(acc.current_balance)}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void updateAccount(acc.id, { is_archived: false })}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
