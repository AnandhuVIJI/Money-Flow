import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives'
import { exportTransactionsCSV } from '@/lib/export-reports'
import { formatDateDDMMYYYY, formatINR, formatTime12h } from '@/lib/format'
import { getActiveRepository, useFinanceStore } from '@/store/useFinanceStore'
import type { Transaction, TransactionType } from '@/types/finance'

export function TransactionsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const openTxModal = useFinanceStore((s) => s.openTxModal)
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction)

  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all')
  const [scope, setScope] = useState<'month' | 'all'>('month')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>(
    'date_desc',
  )
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null)

  const accountMap = useMemo(
    () => new Map((dataset?.accounts ?? []).map((a) => [a.id, a.name])),
    [dataset?.accounts],
  )
  const creditCardMap = useMemo(
    () => new Map((dataset?.creditCards ?? []).map((c) => [c.id, `${c.card_nickname} (${c.bank_name})`])),
    [dataset?.creditCards],
  )

  const categoryOptions = useMemo(() => {
    const names = new Set((dataset?.transactions ?? []).map((t) => t.category_name))
    return Array.from(names).sort()
  }, [dataset?.transactions])

  const methodOptions = useMemo(() => {
    const names = new Set(
      (dataset?.transactions ?? [])
        .map((t) => t.payment_method_name)
        .filter(Boolean) as string[],
    )
    return Array.from(names).sort()
  }, [dataset?.transactions])

  const filtered = useMemo(() => {
    const list = (dataset?.transactions ?? []).filter((t) => {
      if (scope === 'month' && !dateFrom && !dateTo && !t.tx_date.startsWith(selectedMonth)) {
        return false
      }
      if (typeFilter !== 'all' && t.type !== typeFilter) return false
      if (categoryFilter !== 'all' && t.category_name !== categoryFilter) return false
      if (methodFilter !== 'all' && t.payment_method_name !== methodFilter) return false
      if (dateFrom && t.tx_date < dateFrom) return false
      if (dateTo && t.tx_date > dateTo) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const hay = `${t.title} ${t.category_name} ${t.subcategory ?? ''} ${t.notes ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'amount_desc') return Number(b.amount) - Number(a.amount)
      if (sortBy === 'amount_asc') return Number(a.amount) - Number(b.amount)
      const cmp = `${a.tx_date} ${a.tx_time}`.localeCompare(`${b.tx_date} ${b.tx_time}`)
      return sortBy === 'date_asc' ? cmp : -cmp
    })
  }, [
    dataset?.transactions,
    scope,
    selectedMonth,
    typeFilter,
    categoryFilter,
    methodFilter,
    dateFrom,
    dateTo,
    search,
    sortBy,
  ])

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    let transfer = 0
    for (const t of filtered) {
      if (t.type === 'income') income += Number(t.amount)
      else if (t.type === 'expense') expense += Number(t.amount)
      else transfer += Number(t.amount)
    }
    return { income, expense, transfer, net: income - expense }
  }, [filtered])

  const handleOpenDetail = async (tx: Transaction) => {
    setDetailTx(tx)
    setReceiptUrl(null)
    if (tx.receipt_path) {
      const repo = getActiveRepository()
      const url = await repo?.getReceiptUrl(tx.receipt_path)
      setReceiptUrl(url ?? null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white p-1 border border-slate-200 dark:border-slate-800 dark:bg-[#111B27]">
          {(['all', 'expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#142C42] text-white dark:bg-emerald-600'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t === 'all' ? 'All Transactions' : `${t}s`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportTransactionsCSV(filtered, accountMap, 'moneyflow-transactions.csv', creditCardMap)}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="accent" size="sm" onClick={() => openTxModal('expense')}>
            <Plus className="h-3.5 w-3.5" />
            New Transaction
          </Button>
        </div>
      </div>

      {/* Filters Card */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search title, category, notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <Select value={scope} onChange={(e) => setScope(e.target.value as 'month' | 'all')}>
              <option value="month">Selected Month</option>
              <option value="all">All Months</option>
            </Select>

            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All Categories</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
              <option value="all">All Payment Methods</option>
              {methodOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>

            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            >
              <option value="date_desc">Date: Newest First</option>
              <option value="date_asc">Date: Oldest First</option>
              <option value="amount_desc">Amount: High to Low</option>
              <option value="amount_asc">Amount: Low to High</option>
            </Select>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>From Date</Label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 w-40"
              />
            </div>
            <div className="space-y-1">
              <Label>To Date</Label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 w-40"
              />
            </div>
            {(dateFrom || dateTo || search || categoryFilter !== 'all' || methodFilter !== 'all') && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFrom('')
                  setDateTo('')
                  setSearch('')
                  setCategoryFilter('all')
                  setMethodFilter('all')
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Matching Entries</p>
          <p className="tabular-nums mt-0.5 text-lg font-bold">{filtered.length}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Income</p>
          <p className="tabular-nums mt-0.5 text-lg font-bold text-[#16A34A]">
            {formatINR(totals.income)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Expenses</p>
          <p className="tabular-nums mt-0.5 text-lg font-bold text-red-600">
            {formatINR(totals.expense)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] text-slate-500">Transfers (Excluded from Net)</p>
          <p className="tabular-nums mt-0.5 text-lg font-bold text-[#142C42] dark:text-sky-400">
            {formatINR(totals.transfer)}
          </p>
        </Card>
      </div>

      {/* Transaction Table */}
      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ArrowLeftRight className="h-5 w-5" />}
                title="No matching transactions"
                description="Try adjusting your filters or record a new expense, income, or transfer."
                action={
                  <Button size="sm" onClick={() => openTxModal('expense')}>
                    Add Transaction
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
                  <tr>
                    <th className="px-4 py-3">Transaction</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Method & Account</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((tx) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {tx.title}
                          </span>
                          {tx.receipt_path && (
                            <span title="Receipt attached" className="inline-flex">
                              <FileText className="h-3.5 w-3.5 text-slate-400" />
                            </span>
                          )}
                        </div>
                        {tx.notes && (
                          <p className="mt-0.5 truncate max-w-xs text-[11px] text-slate-400">
                            {tx.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            tx.type === 'income'
                              ? 'success'
                              : tx.type === 'transfer'
                                ? 'navy'
                                : 'default'
                          }
                        >
                          {tx.category_name}
                        </Badge>
                        {tx.subcategory && (
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            · {tx.subcategory}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <div>{formatDateDDMMYYYY(tx.tx_date)}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatTime12h(tx.tx_time)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        <div>{tx.payment_method_name || '—'}</div>
                        <div className="text-[11px] text-slate-400">
                          {tx.account_id
                            ? (accountMap.get(tx.account_id) ?? 'Account')
                            : tx.credit_card_id
                              ? (creditCardMap.get(tx.credit_card_id) ?? 'Credit Card')
                              : 'Account'}
                          {tx.type === 'transfer' && tx.to_account_id
                            ? ` → ${accountMap.get(tx.to_account_id) ?? 'Account'}`
                            : tx.type === 'cc_repayment' && tx.credit_card_id
                              ? ` → ${creditCardMap.get(tx.credit_card_id) ?? 'Credit Card'}`
                              : ''}
                        </div>
                      </td>
                      <td
                        className={`tabular-nums px-4 py-3 text-right font-bold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-[#16A34A]'
                            : tx.type === 'expense'
                              ? 'text-red-600'
                              : 'text-[#142C42] dark:text-sky-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}
                        {formatINR(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="View Details"
                            onClick={() => void handleOpenDetail(tx)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit"
                            onClick={() => openTxModal(tx.type, tx)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Delete"
                            onClick={() => {
                              if (window.confirm(`Delete "${tx.title}"? Account balances will update automatically.`)) {
                                void deleteTransaction(tx.id)
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transaction Detail Modal */}
      <Dialog
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title={detailTx?.title ?? 'Transaction Details'}
        subtitle={detailTx ? `${detailTx.type.toUpperCase()} · ${formatDateDDMMYYYY(detailTx.tx_date)}` : undefined}
      >
        {detailTx && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-900">
              <p className="text-slate-500">Amount</p>
              <p
                className={`tabular-nums mt-1 text-2xl font-bold ${
                  detailTx.type === 'income'
                    ? 'text-[#16A34A]'
                    : detailTx.type === 'expense'
                      ? 'text-red-600'
                      : 'text-[#142C42] dark:text-sky-400'
                }`}
              >
                {formatINR(detailTx.amount, true)}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-slate-400">Category</p>
                <p className="font-semibold">{detailTx.category_name}</p>
              </div>
              <div>
                <p className="text-slate-400">Time (IST)</p>
                <p className="font-semibold">{formatTime12h(detailTx.tx_time)}</p>
              </div>
              <div>
                <p className="text-slate-400">Account</p>
                <p className="font-semibold">
                  {detailTx.account_id
                    ? (accountMap.get(detailTx.account_id) ?? detailTx.account_id)
                    : detailTx.credit_card_id
                      ? (creditCardMap.get(detailTx.credit_card_id) ?? 'Credit Card')
                      : '—'}
                  {detailTx.to_account_id
                    ? ` → ${accountMap.get(detailTx.to_account_id) ?? detailTx.to_account_id}`
                    : detailTx.type === 'cc_repayment' && detailTx.credit_card_id
                      ? ` → ${creditCardMap.get(detailTx.credit_card_id) ?? 'Credit Card'}`
                      : ''}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Payment Method</p>
                <p className="font-semibold">{detailTx.payment_method_name || '—'}</p>
              </div>
            </div>
            {detailTx.notes && (
              <div>
                <p className="text-slate-400">Notes</p>
                <p className="mt-0.5 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900">
                  {detailTx.notes}
                </p>
              </div>
            )}
            {detailTx.receipt_path && (
              <div>
                <p className="text-slate-400">Receipt Attachment</p>
                {receiptUrl ? (
                  <a
                    href={receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 font-semibold text-[#142C42] underline dark:text-emerald-400"
                  >
                    <FileText className="h-3.5 w-3.5" /> Open Stored Receipt
                  </a>
                ) : (
                  <p className="mt-1 text-slate-500">{detailTx.receipt_path}</p>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const tx = detailTx
                  setDetailTx(null)
                  openTxModal(tx.type, tx)
                }}
              >
                Edit Transaction
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
