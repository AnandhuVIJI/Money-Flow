import { useEffect, useMemo, useState } from 'react'
import { Paperclip, Plus } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button, Input, Label, Select } from '@/components/ui/primitives'
import { DEFAULT_INCOME_SOURCES } from '@/lib/constants'
import { formatDateDDMMYYYY, getNowTimeIST, getTodayIST } from '@/lib/format'
import { transactionSchema } from '@/lib/validation'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { TransactionType } from '@/types/finance'

export function TransactionModal() {
  const open = useFinanceStore((s) => s.txModalOpen)
  const initialType = useFinanceStore((s) => s.txModalInitialType)
  const editingTx = useFinanceStore((s) => s.editingTransaction)
  const closeTxModal = useFinanceStore((s) => s.closeTxModal)
  const dataset = useFinanceStore((s) => s.dataset)
  const saveTransaction = useFinanceStore((s) => s.saveTransaction)
  const createCategory = useFinanceStore((s) => s.createCategory)

  const [type, setType] = useState<TransactionType>('expense')
  const [amount, setAmount] = useState('')
  const [title, setTitle] = useState('')
  const [categoryName, setCategoryName] = useState('Food & Dining')
  const [subcategory, setSubcategory] = useState('')
  const [incomeSource, setIncomeSource] = useState('Monthly Salary')
  const [txDate, setTxDate] = useState(getTodayIST())
  const [txTime, setTxTime] = useState(getNowTimeIST().slice(0, 5))
  const [paymentMethodName, setPaymentMethodName] = useState('UPI')
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [creditCardId, setCreditCardId] = useState('')
  const [notes, setNotes] = useState('')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [addingCustomCat, setAddingCustomCat] = useState(false)
  const [customCatName, setCustomCatName] = useState('')

  const activeAccounts = useMemo(
    () => (dataset?.accounts ?? []).filter((a) => !a.is_archived),
    [dataset?.accounts],
  )
  const activeCards = useMemo(
    () => (dataset?.creditCards ?? []).filter((c) => !c.is_archived),
    [dataset?.creditCards],
  )
  const expenseCategories = useMemo(
    () => (dataset?.categories ?? []).filter((c) => c.kind === 'expense'),
    [dataset?.categories],
  )
  const incomeCategories = useMemo(
    () => (dataset?.categories ?? []).filter((c) => c.kind === 'income'),
    [dataset?.categories],
  )
  const activeMethods = useMemo(
    () => (dataset?.paymentMethods ?? []).filter((m) => m.is_active),
    [dataset?.paymentMethods],
  )

  const selectedMethodObj = useMemo(
    () => activeMethods.find((m) => m.name === paymentMethodName),
    [activeMethods, paymentMethodName],
  )
  const isCreditCardPayment =
    type === 'expense' &&
    selectedMethodObj?.method_type === 'credit_card' &&
    activeCards.length > 0

  useEffect(() => {
    if (!open) return
    setErrorMsg(null)
    setReceiptFile(null)
    setAddingCustomCat(false)
    setCustomCatName('')
    setIdempotencyKey(
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `tx-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    )

    if (editingTx) {
      setType(editingTx.type)
      setAmount(String(editingTx.amount))
      setTitle(editingTx.title)
      setCategoryName(editingTx.category_name)
      setSubcategory(editingTx.subcategory ?? '')
      setIncomeSource(editingTx.income_source ?? 'Monthly Salary')
      setTxDate(editingTx.tx_date)
      setTxTime(editingTx.tx_time.slice(0, 5))
      setPaymentMethodName(editingTx.payment_method_name ?? 'UPI')
      setAccountId(editingTx.account_id ?? activeAccounts[0]?.id ?? '')
      setToAccountId(editingTx.to_account_id ?? '')
      setCreditCardId(editingTx.credit_card_id ?? activeCards[0]?.id ?? '')
      setNotes(editingTx.notes ?? '')
    } else {
      setType(initialType)
      setAmount('')
      setTitle('')
      setCategoryName(
        initialType === 'income'
          ? 'Monthly Salary'
          : initialType === 'transfer'
            ? 'Account Transfer'
            : initialType === 'cc_repayment'
              ? 'Credit Card Repayment'
              : (expenseCategories[0]?.name ?? 'Food & Dining'),
      )
      setSubcategory('')
      setIncomeSource('Monthly Salary')
      setTxDate(getTodayIST())
      setTxTime(getNowTimeIST().slice(0, 5))
      const defaultMethod = activeMethods[0]
      setPaymentMethodName(defaultMethod?.name ?? 'UPI')
      setAccountId(defaultMethod?.linked_account_id || activeAccounts[0]?.id || '')
      setToAccountId(activeAccounts[1]?.id ?? '')
      setCreditCardId(activeCards[0]?.id ?? '')
      setNotes('')
    }
  }, [open, initialType, editingTx, activeAccounts, activeCards, activeMethods, expenseCategories])

  const selectedCategoryObj = useMemo(
    () => expenseCategories.find((c) => c.name === categoryName),
    [expenseCategories, categoryName],
  )

  const handleCreateCustomCategory = async () => {
    if (!customCatName.trim()) return
    await createCategory({
      name: customCatName.trim(),
      kind: type === 'income' ? 'income' : 'expense',
      icon: 'tag',
      color: '#142C42',
    })
    setCategoryName(customCatName.trim())
    setCustomCatName('')
    setAddingCustomCat(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setErrorMsg(null)

    const effectiveCategory =
      type === 'transfer'
        ? 'Account Transfer'
        : type === 'cc_repayment'
          ? 'Credit Card Repayment'
          : type === 'income'
            ? incomeSource
            : categoryName

    const usingCreditCard = isCreditCardPayment && Boolean(creditCardId)
    const parsed = transactionSchema.safeParse({
      type,
      amount,
      title,
      category_name: effectiveCategory,
      subcategory: type === 'expense' ? subcategory || null : null,
      income_source: type === 'income' ? incomeSource : null,
      tx_date: txDate,
      tx_time: txTime,
      payment_method_name: paymentMethodName || null,
      account_id: usingCreditCard ? null : accountId || null,
      to_account_id: type === 'transfer' ? toAccountId : null,
      credit_card_id:
        usingCreditCard || type === 'cc_repayment' ? creditCardId || null : null,
      notes: notes || null,
    })

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the form fields')
      return
    }

    setSubmitting(true)
    try {
      await saveTransaction(
        {
          ...parsed.data,
          idempotency_key: idempotencyKey,
          receiptFile,
        },
        editingTx?.id ?? null,
      )
      closeTxModal()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save transaction')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={closeTxModal}
      title={editingTx ? 'Edit Transaction' : 'Record Transaction'}
      subtitle="All amounts in INR (₹) · IST (Asia/Kolkata)"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type switcher */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setType(t)
                if (t === 'income') setCategoryName(incomeSource)
                if (t === 'expense') setCategoryName(expenseCategories[0]?.name ?? 'Food & Dining')
                if (t === 'transfer') setCategoryName('Account Transfer')
              }}
              className={`rounded-lg py-2 text-xs font-semibold capitalize transition-all cursor-pointer ${
                type === t
                  ? t === 'expense'
                    ? 'bg-red-600 text-white shadow-xs'
                    : t === 'income'
                      ? 'bg-[#16A34A] text-white shadow-xs'
                      : 'bg-[#142C42] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tx-amount">Amount (₹)</Label>
            <Input
              id="tx-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="tabular-nums text-base font-semibold"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tx-title">
              {type === 'income' ? 'Income Description' : type === 'transfer' ? 'Transfer Note' : 'Transaction Name'}
            </Label>
            <Input
              id="tx-title"
              type="text"
              required
              placeholder={
                type === 'income'
                  ? 'e.g. December Salary'
                  : type === 'transfer'
                    ? 'e.g. ATM Withdrawal'
                    : 'e.g. Swiggy Lunch'
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        </div>

        {type === 'expense' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="tx-category">Category</Label>
                <button
                  type="button"
                  onClick={() => setAddingCustomCat((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#142C42] hover:underline dark:text-emerald-400"
                >
                  <Plus className="h-3 w-3" /> Custom
                </button>
              </div>
              {addingCustomCat ? (
                <div className="flex gap-1.5">
                  <Input
                    placeholder="New category"
                    value={customCatName}
                    onChange={(e) => setCustomCatName(e.target.value)}
                  />
                  <Button type="button" size="sm" onClick={() => void handleCreateCustomCategory()}>
                    Add
                  </Button>
                </div>
              ) : (
                <Select
                  id="tx-category"
                  value={categoryName}
                  onChange={(e) => {
                    setCategoryName(e.target.value)
                    setSubcategory('')
                  }}
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-subcategory">Subcategory (Optional)</Label>
              <Input
                id="tx-subcategory"
                list="tx-subcategory-list"
                placeholder="e.g. Lunch, Metro, Petrol"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
              />
              <datalist id="tx-subcategory-list">
                {(selectedCategoryObj?.subcategories ?? []).map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>
          </div>
        )}

        {type === 'income' && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-income-source">Income Source</Label>
            <Select
              id="tx-income-source"
              value={incomeSource}
              onChange={(e) => {
                setIncomeSource(e.target.value)
                setCategoryName(e.target.value)
              }}
            >
              {Array.from(
                new Set([
                  ...DEFAULT_INCOME_SOURCES,
                  ...incomeCategories.map((c) => c.name),
                ]),
              ).map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </Select>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="tx-date">Date</Label>
              <span className="text-[11px] text-slate-400">{formatDateDDMMYYYY(txDate)}</span>
            </div>
            <Input
              id="tx-date"
              type="date"
              required
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tx-time">Time (IST)</Label>
            <Input
              id="tx-time"
              type="time"
              required
              value={txTime}
              onChange={(e) => setTxTime(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {type !== 'transfer' && (
            <div className="space-y-1.5">
              <Label htmlFor="tx-method">Payment Method</Label>
              <Select
                id="tx-method"
                value={paymentMethodName}
                onChange={(e) => {
                  const nextName = e.target.value
                  setPaymentMethodName(nextName)
                  const methodObj = activeMethods.find((m) => m.name === nextName)
                  if (methodObj?.linked_account_id) {
                    setAccountId(methodObj.linked_account_id)
                  }
                }}
              >
                {activeMethods.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </Select>
              {selectedMethodObj?.linked_account_id && !isCreditCardPayment && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Auto-linked to{' '}
                  {activeAccounts.find((a) => a.id === selectedMethodObj.linked_account_id)?.name ??
                    'bank account'}{' '}
                  (single deduction)
                </p>
              )}
            </div>
          )}

          {isCreditCardPayment ? (
            <div className="space-y-1.5">
              <Label htmlFor="tx-card">Select Credit Card</Label>
              <Select
                id="tx-card"
                value={creditCardId}
                onChange={(e) => setCreditCardId(e.target.value)}
                required
              >
                {activeCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.card_nickname} ({c.bank_name})
                  </option>
                ))}
              </Select>
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                Adds to expenses & card dues without reducing bank balance immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="tx-account">
                {type === 'transfer'
                  ? 'From Account'
                  : type === 'income'
                    ? 'Deposit To Account'
                    : type === 'cc_repayment'
                      ? 'Pay From Bank Account'
                      : 'Paid From Account'}
              </Label>
              <Select
                id="tx-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.bank_name || acc.account_type})
                  </option>
                ))}
              </Select>
            </div>
          )}

          {type === 'transfer' && (
            <div className="space-y-1.5">
              <Label htmlFor="tx-to-account">To Account</Label>
              <Select
                id="tx-to-account"
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                required
              >
                <option value="">Select destination account</option>
                {activeAccounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
              </Select>
            </div>
          )}

          {type === 'cc_repayment' && activeCards.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="tx-repay-card">Credit Card</Label>
              <Select
                id="tx-repay-card"
                value={creditCardId}
                onChange={(e) => setCreditCardId(e.target.value)}
                required
              >
                {activeCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.card_nickname} ({c.bank_name})
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-notes">Notes (Optional)</Label>
          <Input
            id="tx-notes"
            type="text"
            placeholder="Add extra context or reference"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {type !== 'transfer' && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-receipt">Receipt Attachment (Image or PDF, max 5MB)</Label>
            <label
              htmlFor="tx-receipt"
              className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 px-3.5 py-2.5 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/60"
            >
              <span className="flex items-center gap-2 truncate">
                <Paperclip className="h-4 w-4 shrink-0 text-slate-400" />
                {receiptFile
                  ? receiptFile.name
                  : editingTx?.receipt_path
                    ? 'Replace existing receipt attachment'
                    : 'Choose receipt photo or PDF'}
              </span>
              <input
                id="tx-receipt"
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={closeTxModal}>
            Cancel
          </Button>
          <Button type="submit" variant={type === 'income' ? 'accent' : 'default'} disabled={submitting}>
            {submitting
              ? 'Saving...'
              : editingTx
                ? 'Update Transaction'
                : type === 'income'
                  ? 'Save Income'
                  : type === 'transfer'
                    ? 'Confirm Transfer'
                    : 'Save Expense'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
