import { useEffect, useMemo, useState } from 'react'
import { Download, History, Scale } from 'lucide-react'
import { BankLogo } from '@/components/accounts/BankLogo'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives'
import { exportTransactionsCSV } from '@/lib/export-reports'
import { computeAccountPeriodSummary } from '@/lib/finance-engine'
import {
  formatDateDDMMYYYY,
  formatINR,
  formatTime12h,
  getDaysInMonth,
  getMonthKey,
  getTodayIST,
  shiftMonthKey,
} from '@/lib/format'
import { INDIAN_BANK_DIRECTORY } from '@/lib/indian-banks'
import { useFinanceStore } from '@/store/useFinanceStore'

type RangePreset = 'today' | 'week' | 'this_month' | 'prev_month' | 'custom'

interface AccountHistoryPanelProps {
  initialAccountId?: string
  onOpenReconcile?: (accountId: string) => void
}

function getMondayOfWeek(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const day = dt.getUTCDay()
  const diff = (day + 6) % 7
  dt.setUTCDate(dt.getUTCDate() - diff)
  return dt.toISOString().slice(0, 10)
}

export function AccountHistoryPanel({
  initialAccountId,
  onOpenReconcile,
}: AccountHistoryPanelProps) {
  const dataset = useFinanceStore((s) => s.dataset)
  const openTxModal = useFinanceStore((s) => s.openTxModal)

  const accounts = useMemo(
    () => (dataset?.accounts ?? []).filter((a) => a.account_type !== 'credit_card'),
    [dataset?.accounts],
  )

  const [selectedAccountId, setSelectedAccountId] = useState(
    initialAccountId || accounts[0]?.id || '',
  )
  const [preset, setPreset] = useState<RangePreset>('this_month')
  const today = getTodayIST()
  const currentMonth = getMonthKey(today)
  const [customFrom, setCustomFrom] = useState(`${currentMonth}-01`)
  const [customTo, setCustomTo] = useState(today)

  useEffect(() => {
    if (initialAccountId) setSelectedAccountId(initialAccountId)
  }, [initialAccountId])

  useEffect(() => {
    if (!selectedAccountId && accounts[0]?.id) {
      setSelectedAccountId(accounts[0].id)
    }
  }, [accounts, selectedAccountId])

  const { startDate, endDate } = useMemo(() => {
    if (preset === 'today') return { startDate: today, endDate: today }
    if (preset === 'week') return { startDate: getMondayOfWeek(today), endDate: today }
    if (preset === 'this_month') {
      const days = getDaysInMonth(currentMonth)
      return {
        startDate: `${currentMonth}-01`,
        endDate: `${currentMonth}-${String(days).padStart(2, '0')}`,
      }
    }
    if (preset === 'prev_month') {
      const prev = shiftMonthKey(currentMonth, -1)
      const days = getDaysInMonth(prev)
      return {
        startDate: `${prev}-01`,
        endDate: `${prev}-${String(days).padStart(2, '0')}`,
      }
    }
    return {
      startDate: customFrom || '2000-01-01',
      endDate: customTo || '2099-12-31',
    }
  }, [preset, today, currentMonth, customFrom, customTo])

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0]
  const banks = useMemo(
    () => (dataset?.banks?.length ? dataset.banks : INDIAN_BANK_DIRECTORY),
    [dataset?.banks],
  )
  const accountMap = useMemo(
    () => new Map((dataset?.accounts ?? []).map((a) => [a.id, a.name])),
    [dataset?.accounts],
  )
  const creditCardMap = useMemo(
    () =>
      new Map(
        (dataset?.creditCards ?? []).map((c) => [c.id, `${c.card_nickname} (${c.bank_name})`]),
      ),
    [dataset?.creditCards],
  )

  const summary = useMemo(() => {
    if (!dataset || !selectedAccount) return null
    return computeAccountPeriodSummary(
      selectedAccount,
      dataset.transactions,
      dataset.balanceAdjustments ?? [],
      dataset.savingsContributions,
      startDate,
      endDate,
    )
  }, [dataset, selectedAccount, startDate, endDate])

  const accountAdjustments = useMemo(
    () =>
      (dataset?.balanceAdjustments ?? [])
        .filter((a) => a.account_id === selectedAccount?.id)
        .sort((a, b) => b.adjusted_at.localeCompare(a.adjusted_at)),
    [dataset?.balanceAdjustments, selectedAccount?.id],
  )

  if (!dataset || !selectedAccount || !summary) {
    return (
      <Card>
        <CardContent className="pt-6">
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="No bank account found"
            description="Create a bank account or wallet first to view its statement and adjustment ledger."
          />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <Card>
        <CardContent className="pt-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
              <div className="space-y-1.5 min-w-60">
                <Label>Bank Account</Label>
                <Select
                  value={selectedAccount.id}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatINR(acc.current_balance)})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Date Range</Label>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['today', 'Today'],
                      ['week', 'This Week'],
                      ['this_month', 'This Month'],
                      ['prev_month', 'Previous Month'],
                      ['custom', 'Custom'],
                    ] as Array<[RangePreset, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreset(id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        preset === id
                          ? 'bg-[#142C42] text-white dark:bg-emerald-600'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenReconcile && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenReconcile(selectedAccount.id)}
                >
                  <Scale className="h-3.5 w-3.5" />
                  Reconcile Balance
                </Button>
              )}
              <Button
                variant="accent"
                size="sm"
                onClick={() =>
                  exportTransactionsCSV(
                    summary.transactions,
                    accountMap,
                    `${selectedAccount.name.toLowerCase().replace(/\s+/g, '-')}-statement.csv`,
                    creditCardMap,
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </div>
          </div>

          {preset === 'custom' && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-md">
              <div className="space-y-1">
                <Label className="text-[11px]">From</Label>
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">To</Label>
                <Input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Account Statement KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="pt-4">
            <p className="text-[11px] text-slate-500">Opening Balance</p>
            <p className="mt-1 text-base font-bold tabular-nums">
              {formatINR(summary.openingBalance)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-[11px] text-slate-500">Income (+)</p>
            <p className="mt-1 text-base font-bold text-[#16A34A] tabular-nums">
              +{formatINR(summary.income)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-[11px] text-slate-500">Expenses (-)</p>
            <p className="mt-1 text-base font-bold text-red-600 tabular-nums">
              -{formatINR(summary.expenses)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-[11px] text-slate-500">Net Transfers</p>
            <p className="mt-1 text-base font-bold text-[#142C42] dark:text-sky-400 tabular-nums">
              {formatINR(summary.transfersIn - summary.transfersOut)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-[11px] text-slate-500">Adjustments</p>
            <p className="mt-1 text-base font-bold tabular-nums">
              {summary.adjustments >= 0 ? '+' : ''}
              {formatINR(summary.adjustments)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#16A34A]/40">
          <CardContent className="pt-4">
            <p className="text-[11px] text-slate-500">Closing Balance</p>
            <p className="mt-1 text-base font-bold text-[#142C42] dark:text-emerald-400 tabular-nums">
              {formatINR(summary.closingBalance)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Transactions Statement */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <BankLogo
              bankId={selectedAccount.bank_id}
              bankName={selectedAccount.bank_name || selectedAccount.institution}
              fallbackColor={selectedAccount.color}
              banks={banks}
              size="sm"
            />
            <div>
              <CardTitle>
                {selectedAccount.name} Statement ({summary.transactions.length})
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatDateDDMMYYYY(startDate)} to {formatDateDDMMYYYY(endDate)}
                {selectedAccount.masked_account_number
                  ? ` · ${selectedAccount.masked_account_number}`
                  : ''}
                {selectedAccount.ifsc_code ? ` · IFSC ${selectedAccount.ifsc_code}` : ''}
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {summary.transactions.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No transactions in selected period"
              description="Try expanding the date range or add a transaction to this account."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.transactions.map((tx) => {
                const isCredit =
                  tx.type === 'income' ||
                  (tx.type === 'transfer' && tx.to_account_id === selectedAccount.id)
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => openTxModal(tx.type, tx)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg px-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {tx.title}
                        </span>
                        <Badge variant="default" className="text-[10px]">
                          {tx.category_name}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatDateDDMMYYYY(tx.tx_date)} · {formatTime12h(tx.tx_time)} ·{' '}
                        {tx.payment_method_name || tx.type.toUpperCase()}
                      </p>
                    </div>
                    <span
                      className={`tabular-nums shrink-0 font-bold ${
                        isCredit ? 'text-[#16A34A]' : 'text-red-600'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatINR(tx.amount)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reconciliation / Adjustment History */}
      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
            <CardTitle>Balance Reconciliation History ({accountAdjustments.length})</CardTitle>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Audit log of manual balance reconciliations — existing transactions are never silently edited.
          </p>
        </CardHeader>
        <CardContent>
          {accountAdjustments.length === 0 ? (
            <p className="text-xs text-slate-500">
              No manual balance adjustments recorded for this account.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {accountAdjustments.map((adj) => (
                <div
                  key={adj.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {adj.reason}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Calculated {formatINR(adj.previous_balance)} → Actual{' '}
                      {formatINR(adj.actual_balance)} ·{' '}
                      {formatDateDDMMYYYY(adj.adjusted_at.slice(0, 10))}
                    </p>
                  </div>
                  <Badge variant={adj.difference >= 0 ? 'success' : 'danger'}>
                    {adj.difference >= 0 ? '+' : ''}
                    {formatINR(adj.difference)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
