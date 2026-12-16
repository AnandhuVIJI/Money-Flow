import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowLeftRight, CheckCircle2, Trash2 } from 'lucide-react'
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
import { formatDateDDMMYYYY, formatINR, getNowTimeIST, getTodayIST } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'

interface TransfersPanelProps {
  initialFromAccountId?: string
}

export function TransfersPanel({ initialFromAccountId }: TransfersPanelProps) {
  const dataset = useFinanceStore((s) => s.dataset)
  const saveTransaction = useFinanceStore((s) => s.saveTransaction)
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction)

  const activeAccounts = useMemo(
    () => (dataset?.accounts ?? []).filter((a) => !a.is_archived && a.account_type !== 'credit_card'),
    [dataset?.accounts],
  )
  const accountMap = useMemo(
    () => new Map((dataset?.accounts ?? []).map((a) => [a.id, a])),
    [dataset?.accounts],
  )

  const [fromId, setFromId] = useState(initialFromAccountId || activeAccounts[0]?.id || '')
  const [toId, setToId] = useState(
    activeAccounts.find((a) => a.id !== (initialFromAccountId || activeAccounts[0]?.id))?.id || '',
  )
  const [amount, setAmount] = useState('')
  const [txDate, setTxDate] = useState(getTodayIST())
  const [title, setTitle] = useState('Self Account Transfer')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (initialFromAccountId) {
      setFromId(initialFromAccountId)
      if (toId === initialFromAccountId) {
        const nextTo = activeAccounts.find((a) => a.id !== initialFromAccountId)?.id || ''
        setToId(nextTo)
      }
    }
  }, [initialFromAccountId, activeAccounts, toId])

  const transfers = useMemo(
    () =>
      (dataset?.transactions ?? [])
        .filter((t) => t.type === 'transfer')
        .sort((a, b) => `${b.tx_date} ${b.tx_time}`.localeCompare(`${a.tx_date} ${a.tx_time}`)),
    [dataset?.transactions],
  )

  const fromAcc = accountMap.get(fromId)
  const toAcc = accountMap.get(toId)
  const numericAmount = Number(amount) || 0
  const overdraftBlocked =
    Boolean(fromAcc) && !fromAcc?.allow_overdraft && numericAmount > (fromAcc?.current_balance ?? 0)

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!fromId || !toId || fromId === toId) {
      setErrorMsg('Select two different accounts to transfer money.')
      return
    }
    if (numericAmount <= 0) {
      setErrorMsg('Transfer amount must be greater than ₹0.')
      return
    }
    if (overdraftBlocked) {
      setErrorMsg(
        `Insufficient balance in ${fromAcc?.name}. Available: ${formatINR(fromAcc?.current_balance ?? 0)}.`,
      )
      return
    }

    setSubmitting(true)
    try {
      await saveTransaction({
        type: 'transfer',
        amount: numericAmount,
        title: title.trim() || `${fromAcc?.name ?? 'Account'} → ${toAcc?.name ?? 'Account'}`,
        category_name: 'Account Transfer',
        subcategory: null,
        income_source: null,
        tx_date: txDate,
        tx_time: getNowTimeIST().slice(0, 5),
        payment_method_name: 'Bank Transfer',
        account_id: fromId,
        to_account_id: toId,
        credit_card_id: null,
        notes: notes.trim() || null,
        idempotency_key: `tr-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      })
      setAmount('')
      setNotes('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transfer failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader className="flex-col items-start gap-1">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
            <CardTitle>Transfer Between Personal Accounts</CardTitle>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adjusts both account balances without inflating income or expenses.
          </p>
        </CardHeader>
        <CardContent>
          {activeAccounts.length < 2 ? (
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" />}
              title="Add at least 2 accounts"
              description="You need two active bank or cash accounts to record internal transfers."
            />
          ) : (
            <form onSubmit={handleTransfer} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="tr-from">From Account</Label>
                <Select
                  id="tr-from"
                  value={fromId}
                  onChange={(e) => {
                    const val = e.target.value
                    setFromId(val)
                    if (val === toId) {
                      setToId(activeAccounts.find((a) => a.id !== val)?.id ?? '')
                    }
                  }}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatINR(acc.current_balance)})
                    </option>
                  ))}
                </Select>
                {fromAcc && (
                  <p className="text-[11px] text-slate-500">
                    Available: <span className="font-semibold">{formatINR(fromAcc.current_balance)}</span>{' '}
                    {fromAcc.allow_overdraft ? '· Overdraft enabled' : '· Overdraft protected'}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tr-to">To Account</Label>
                <Select id="tr-to" value={toId} onChange={(e) => setToId(e.target.value)}>
                  {activeAccounts
                    .filter((a) => a.id !== fromId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({formatINR(acc.current_balance)})
                      </option>
                    ))}
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tr-amt">Amount (₹)</Label>
                  <Input
                    id="tr-amt"
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="5000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="tabular-nums font-semibold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tr-date">Transfer Date</Label>
                  <Input
                    id="tr-date"
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tr-title">Description</Label>
                <Input
                  id="tr-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Move emergency funds to HDFC"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tr-notes">Notes (Optional)</Label>
                <Input
                  id="tr-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="NEFT / IMPS / UPI self transfer"
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                <span>Not counted as income or expense in budgets or analytics.</span>
              </div>

              {(errorMsg || overdraftBlocked) && (
                <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    {errorMsg ||
                      `Insufficient balance in ${fromAcc?.name} (Avail: ${formatINR(fromAcc?.current_balance ?? 0)}).`}
                  </span>
                </div>
              )}

              <Button
                type="submit"
                variant="accent"
                className="w-full"
                disabled={submitting || overdraftBlocked}
              >
                {submitting ? 'Transferring...' : 'Transfer Money'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle>Transfer History ({transfers.length})</CardTitle>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All self-transfers across your bank accounts & cash wallets
          </p>
        </CardHeader>
        <CardContent>
          {transfers.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" />}
              title="No transfers yet"
              description="Move money between your SBI, HDFC, UPI wallets, or Cash Wallet without skewing expenses."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {transfers.map((tr) => {
                const src = tr.account_id ? accountMap.get(tr.account_id)?.name : 'Source'
                const dst = tr.to_account_id ? accountMap.get(tr.to_account_id)?.name : 'Destination'
                return (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {tr.title}
                        </span>
                        <Badge variant="navy">Transfer</Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {src ?? 'Account'} → {dst ?? 'Account'} · {formatDateDDMMYYYY(tr.tx_date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#142C42] dark:text-sky-400 tabular-nums">
                        ⇄ {formatINR(tr.amount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Delete Transfer"
                        onClick={() => void deleteTransaction(tr.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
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
