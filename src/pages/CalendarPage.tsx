import { useMemo, useState } from 'react'
import { CalendarDays, Plus } from 'lucide-react'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives'
import {
  formatCompactINR,
  formatDateDDMMYYYY,
  formatINR,
  formatMonthLabel,
  formatTime12h,
  getDaysInMonth,
  getTodayIST,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { useFinanceStore } from '@/store/useFinanceStore'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function CalendarPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const openTxModal = useFinanceStore((s) => s.openTxModal)

  const today = getTodayIST()
  const [selectedDate, setSelectedDate] = useState<string>(
    today.startsWith(selectedMonth) ? today : `${selectedMonth}-01`,
  )

  const calendarCells = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number)
    const daysCount = getDaysInMonth(selectedMonth)
    const firstJsDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay() // 0=Sun..6=Sat
    const mondayOffset = (firstJsDay + 6) % 7 // 0=Mon..6=Sun

    const cells: Array<{ date: string | null; dayNum?: number }> = []
    for (let i = 0; i < mondayOffset; i++) cells.push({ date: null })
    for (let d = 1; d <= daysCount; d++) {
      const date = `${selectedMonth}-${String(d).padStart(2, '0')}`
      cells.push({ date, dayNum: d })
    }
    return cells
  }, [selectedMonth])

  const dayDataMap = useMemo(() => {
    const map = new Map<
      string,
      { income: number; expense: number; billCount: number; savingsAmt: number }
    >()
    if (!dataset) return map

    const ensure = (date: string) => {
      if (!map.has(date)) map.set(date, { income: 0, expense: 0, billCount: 0, savingsAmt: 0 })
      return map.get(date)!
    }

    for (const tx of dataset.transactions) {
      if (!tx.tx_date.startsWith(selectedMonth)) continue
      const entry = ensure(tx.tx_date)
      if (tx.type === 'income') entry.income += Number(tx.amount)
      if (tx.type === 'expense') entry.expense += Number(tx.amount)
    }
    for (const bill of dataset.recurringPayments) {
      if (bill.due_date.startsWith(selectedMonth)) {
        ensure(bill.due_date).billCount += 1
      }
    }
    for (const sc of dataset.savingsContributions) {
      if (sc.contribution_date.startsWith(selectedMonth)) {
        ensure(sc.contribution_date).savingsAmt += Number(sc.amount)
      }
    }
    return map
  }, [dataset, selectedMonth])

  if (!dataset) return null

  const effectiveSelected = selectedDate.startsWith(selectedMonth)
    ? selectedDate
    : `${selectedMonth}-01`
  const dayTx = dataset.transactions.filter((t) => t.tx_date === effectiveSelected)
  const dayBills = dataset.recurringPayments.filter((b) => b.due_date === effectiveSelected)
  const daySavings = dataset.savingsContributions.filter(
    (c) => c.contribution_date === effectiveSelected,
  )
  const accountMap = new Map(dataset.accounts.map((a) => [a.id, a.name]))
  const creditCardMap = new Map(
    (dataset.creditCards ?? []).map((c) => [c.id, c.card_nickname]),
  )
  const goalMap = new Map(dataset.savingsGoals.map((g) => [g.id, g.name]))

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Calendar Grid */}
      <Card className="lg:col-span-8">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
            <CardTitle>Financial Calendar · {formatMonthLabel(selectedMonth)}</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="flex items-center gap-1 text-[#16A34A]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> Income
            </span>
            <span className="flex items-center gap-1 text-red-600">
              <span className="h-2 w-2 rounded-full bg-red-600" /> Expense
            </span>
            <span className="flex items-center gap-1 text-orange-500">
              <span className="h-2 w-2 rounded-full bg-orange-500" /> Bill Due
            </span>
            <span className="flex items-center gap-1 text-sky-600">
              <span className="h-2 w-2 rounded-full bg-sky-600" /> Savings
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-400 pb-2">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.date) {
                return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-slate-50/40 dark:bg-slate-900/20" />
              }
              const info = dayDataMap.get(cell.date)
              const isSelected = cell.date === effectiveSelected
              const isToday = cell.date === today

              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDate(cell.date!)}
                  className={cn(
                    'flex h-20 flex-col justify-between rounded-xl border p-1.5 text-left transition-all cursor-pointer',
                    isSelected
                      ? 'border-[#142C42] bg-[#142C42]/5 ring-1 ring-[#142C42] dark:border-emerald-500 dark:bg-emerald-950/30 dark:ring-emerald-500'
                      : 'border-slate-100 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50',
                  )}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={cn(
                        'text-xs font-bold',
                        isToday && 'rounded-md bg-[#16A34A] px-1.5 py-0.5 text-white',
                      )}
                    >
                      {cell.dayNum}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {info && info.billCount > 0 && (
                        <span className="h-2 w-2 rounded-full bg-orange-500" title="Bill due" />
                      )}
                      {info && info.savingsAmt > 0 && (
                        <span className="h-2 w-2 rounded-full bg-sky-500" title="Savings milestone" />
                      )}
                    </div>
                  </div>

                  <div className="space-y-0.5 text-[10px] tabular-nums leading-tight">
                    {info && info.income > 0 && (
                      <p className="truncate font-semibold text-[#16A34A]">
                        +{formatCompactINR(info.income)}
                      </p>
                    )}
                    {info && info.expense > 0 && (
                      <p className="truncate font-semibold text-red-600">
                        -{formatCompactINR(info.expense)}
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Selected Day Inspector */}
      <Card className="lg:col-span-4">
        <CardHeader>
          <div>
            <CardTitle>{formatDateDDMMYYYY(effectiveSelected)}</CardTitle>
            <p className="text-[11px] text-slate-400">Daily Activity & Milestones</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => openTxModal('expense')}>
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {dayBills.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-600">
                Bills Due
              </p>
              {dayBills.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl bg-orange-50/70 p-2.5 text-xs dark:bg-orange-950/30"
                >
                  <span className="font-semibold">{b.name}</span>
                  <span className="tabular-nums font-bold">{formatINR(b.amount)}</span>
                </div>
              ))}
            </div>
          )}

          {daySavings.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-600">
                Savings Contributions
              </p>
              {daySavings.map((sc) => (
                <div
                  key={sc.id}
                  className="flex items-center justify-between rounded-xl bg-sky-50/70 p-2.5 text-xs dark:bg-sky-950/30"
                >
                  <span className="font-semibold">{goalMap.get(sc.goal_id) ?? 'Savings Goal'}</span>
                  <span className="tabular-nums font-bold text-[#16A34A]">
                    +{formatINR(sc.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Transactions ({dayTx.length})
            </p>
            {dayTx.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No transactions on {formatDateDDMMYYYY(effectiveSelected)}.
              </p>
            ) : (
              dayTx.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => openTxModal(tx.type, tx)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-100 p-2.5 text-left text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{tx.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      <Badge variant="default" className="mr-1 px-1.5 py-0 text-[10px]">
                        {tx.category_name}
                      </Badge>
                      {formatTime12h(tx.tx_time)} ·{' '}
                      {tx.account_id
                        ? (accountMap.get(tx.account_id) ?? 'Account')
                        : tx.credit_card_id
                          ? (creditCardMap.get(tx.credit_card_id) ?? 'Credit Card')
                          : 'Account'}
                    </p>
                  </div>
                  <span
                    className={`tabular-nums shrink-0 font-bold ${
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
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
