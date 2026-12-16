import { useMemo, useState } from 'react'
import { AlertCircle, CalendarClock, CreditCard as CardIcon, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { BankLogo } from '@/components/accounts/BankLogo'
import { Dialog } from '@/components/ui/dialog'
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
  ProgressBar,
  Select,
} from '@/components/ui/primitives'
import { formatINR, getTodayIST } from '@/lib/format'
import { INDIAN_BANK_DIRECTORY } from '@/lib/indian-banks'
import { creditCardSchema } from '@/lib/validation'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { CreditCard } from '@/types/finance'

export function CreditCardsPanel() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const createCreditCard = useFinanceStore((s) => s.createCreditCard)
  const updateCreditCard = useFinanceStore((s) => s.updateCreditCard)
  const deleteCreditCard = useFinanceStore((s) => s.deleteCreditCard)
  const repayCreditCard = useFinanceStore((s) => s.repayCreditCard)
  const openTxModal = useFinanceStore((s) => s.openTxModal)
  const pushToast = useFinanceStore((s) => s.pushToast)

  const [addOpen, setAddOpen] = useState(false)
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null)
  const [bankId, setBankId] = useState('bank-icici')
  const [bankName, setBankName] = useState('ICICI Bank')
  const [nickname, setNickname] = useState('')
  const [lastFour, setLastFour] = useState('')
  const [creditLimit, setCreditLimit] = useState('100000')
  const [openingOutstanding, setOpeningOutstanding] = useState('0')
  const [billingDate, setBillingDate] = useState('15')
  const [dueDate, setDueDate] = useState('5')
  const [color, setColor] = useState('#F37E20')
  const [formErr, setFormErr] = useState<string | null>(null)

  const [repayCard, setRepayCard] = useState<CreditCard | null>(null)
  const [repayAccId, setRepayAccId] = useState('')
  const [repayAmount, setRepayAmount] = useState('')
  const [repayDate, setRepayDate] = useState(getTodayIST())
  const [repayNotes, setRepayNotes] = useState('')
  const [repayErr, setRepayErr] = useState<string | null>(null)

  const banks = useMemo(
    () => (dataset?.banks?.length ? dataset.banks : INDIAN_BANK_DIRECTORY),
    [dataset?.banks],
  )
  const cards = useMemo(() => dataset?.creditCards ?? [], [dataset?.creditCards])
  const activeAccounts = useMemo(
    () => (dataset?.accounts ?? []).filter((a) => !a.is_archived && a.account_type !== 'credit_card'),
    [dataset?.accounts],
  )

  const cardMonthlySpend = useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of dataset?.transactions ?? []) {
      if (tx.type === 'expense' && tx.credit_card_id && tx.tx_date.startsWith(selectedMonth)) {
        map.set(tx.credit_card_id, (map.get(tx.credit_card_id) ?? 0) + Number(tx.amount))
      }
    }
    return map
  }, [dataset?.transactions, selectedMonth])

  if (!dataset) return null

  const activeCards = cards.filter((c) => !c.is_archived)
  const totalLimit = activeCards.reduce((s, c) => s + Number(c.credit_limit), 0)
  const totalOutstanding = activeCards.reduce((s, c) => s + Number(c.outstanding_balance), 0)
  const totalAvailable = Math.max(0, totalLimit - totalOutstanding)
  const todayDay = Number(getTodayIST().slice(8, 10))

  const openCreateModal = () => {
    setEditingCard(null)
    setBankId('bank-icici')
    setBankName('ICICI Bank')
    setNickname('')
    setLastFour('')
    setCreditLimit('100000')
    setOpeningOutstanding('0')
    setBillingDate('15')
    setDueDate('5')
    setColor('#F37E20')
    setFormErr(null)
    setAddOpen(true)
  }

  const openEditModal = (card: CreditCard) => {
    setEditingCard(card)
    const matchedBank = banks.find(
      (b) => b.name.toLowerCase() === card.bank_name.toLowerCase(),
    )
    setBankId(matchedBank?.id ?? '')
    setBankName(card.bank_name)
    setNickname(card.card_nickname)
    setLastFour((card.masked_card_number ?? '').slice(-4))
    setCreditLimit(String(card.credit_limit))
    setOpeningOutstanding(String(card.outstanding_balance))
    setBillingDate(String(card.billing_day))
    setDueDate(String(card.due_day))
    setColor(card.color)
    setFormErr(null)
    setAddOpen(true)
  }

  const openRepay = (card: CreditCard) => {
    setRepayCard(card)
    setRepayAccId(activeAccounts[0]?.id ?? '')
    setRepayAmount(card.outstanding_balance > 0 ? String(card.outstanding_balance) : '')
    setRepayDate(getTodayIST())
    setRepayNotes('')
    setRepayErr(null)
  }

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormErr(null)
    const masked = lastFour ? `XXXX XXXX XXXX ${lastFour}` : null
    const parsed = creditCardSchema.safeParse({
      bank_name: bankName,
      card_nickname: nickname,
      masked_card_number: masked,
      credit_limit: creditLimit,
      outstanding_balance: openingOutstanding,
      billing_day: billingDate,
      due_day: dueDate,
      color,
    })
    if (!parsed.success) {
      setFormErr(parsed.error.issues[0]?.message ?? 'Invalid credit card fields.')
      return
    }
    try {
      if (editingCard) {
        await updateCreditCard(editingCard.id, parsed.data)
      } else {
        await createCreditCard(parsed.data)
      }
      setAddOpen(false)
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Unable to save card.')
    }
  }

  const handleRepaySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!repayCard) return
    setRepayErr(null)
    const amt = Number(repayAmount)
    if (!Number.isFinite(amt) || amt <= 0) {
      setRepayErr('Enter a valid repayment amount.')
      return
    }
    if (!repayAccId) {
      setRepayErr('Select the paying bank account.')
      return
    }
    try {
      await repayCreditCard({
        credit_card_id: repayCard.id,
        account_id: repayAccId,
        amount: amt,
        tx_date: repayDate,
        notes: repayNotes.trim() || null,
        idempotency_key: `cc-repay-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      })
      setRepayCard(null)
    } catch (err) {
      setRepayErr(err instanceof Error ? err.message : 'Unable to process repayment.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Credit Cards & Due Management
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Card purchases count as expenses without immediately debiting bank cash. Repayments pay down dues from your bank without double-counting expenses.
          </p>
        </div>
        <Button variant="accent" size="sm" onClick={openCreateModal}>
          <Plus className="h-3.5 w-3.5" />
          Add Credit Card
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500">Total Outstanding Dues</p>
            <p className="mt-1 text-2xl font-bold text-red-600 tabular-nums">
              {formatINR(totalOutstanding)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500">Available Credit Limit</p>
            <p className="mt-1 text-2xl font-bold text-[#142C42] dark:text-white tabular-nums">
              {formatINR(totalAvailable)}
            </p>
            <p className="text-[11px] text-slate-400">Excluded from Daily Allowance cash</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500">Monthly Card Spend</p>
            <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
              {formatINR(
                Array.from(cardMonthlySpend.values()).reduce((a, b) => a + b, 0),
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {activeCards.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={<CardIcon className="h-6 w-6" />}
              title="No credit cards added"
              description="Add your Indian credit cards to track limits, dues, billing cycles, and repayments."
              action={
                <Button variant="accent" size="sm" onClick={openCreateModal}>
                  Add Credit Card
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeCards.map((card) => {
            const avail = Math.max(0, Number(card.credit_limit) - Number(card.outstanding_balance))
            const utilPct =
              card.credit_limit > 0
                ? (Number(card.outstanding_balance) / Number(card.credit_limit)) * 100
                : 0
            const monthSpend = cardMonthlySpend.get(card.id) ?? 0
            const daysToDue =
              card.due_day >= todayDay ? card.due_day - todayDay : 30 - todayDay + card.due_day
            const dueSoon = card.outstanding_balance > 0 && daysToDue <= 5

            return (
              <Card key={card.id} className="overflow-hidden">
                <div className="h-1.5" style={{ backgroundColor: card.color }} />
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5">
                      <BankLogo
                        bankName={card.bank_name}
                        fallbackColor={card.color}
                        banks={banks}
                      />
                      <div>
                        <CardTitle>{card.card_nickname}</CardTitle>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {card.bank_name}
                          {card.masked_card_number ? ` · ${card.masked_card_number}` : ''}
                        </p>
                      </div>
                    </div>
                    {dueSoon ? (
                      <Badge variant="warning">
                        <CalendarClock className="mr-1 h-3 w-3" />
                        Due in {daysToDue}d
                      </Badge>
                    ) : (
                      <Badge variant="default">Due {card.due_day}th</Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                    <div>
                      <p className="text-[10px] text-slate-400">Outstanding</p>
                      <p className="text-sm font-bold text-red-600 tabular-nums">
                        {formatINR(card.outstanding_balance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Available</p>
                      <p className="text-sm font-bold text-[#16A34A] tabular-nums">
                        {formatINR(avail)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">This Month</p>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                        {formatINR(monthSpend)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Credit Utilization ({utilPct.toFixed(1)}%)</span>
                      <span>Limit {formatINR(card.credit_limit)}</span>
                    </div>
                    <ProgressBar
                      value={utilPct}
                      tone={utilPct >= 75 ? 'danger' : utilPct >= 40 ? 'warning' : 'success'}
                    />
                    <p className="text-[10px] text-slate-400">
                      Billing statement generated on {card.billing_day}th · Payment due on {card.due_day}th
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => openRepay(card)}
                      disabled={activeAccounts.length === 0}
                    >
                      Pay Card Bill
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openTxModal('expense')}
                    >
                      Record Purchase
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openEditModal(card)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        try {
                          await deleteCreditCard(card.id)
                        } catch (err) {
                          pushToast({
                            title: 'Cannot delete card',
                            description: err instanceof Error ? err.message : 'Card has transactions.',
                            variant: 'error',
                          })
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Add/Edit Card Modal */}
      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editingCard ? 'Edit Credit Card' : 'Add Indian Credit Card'}
        subtitle="Masked last 4 digits only — never enter CVV or Card PIN."
      >
        <form onSubmit={handleSaveCard} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Issuing Bank</Label>
              <Select
                value={bankId}
                onChange={(e) => {
                  const id = e.target.value
                  setBankId(id)
                  const b = banks.find((x) => x.id === id)
                  if (b) {
                    setBankName(b.name)
                    setColor(b.brand_color)
                  }
                }}
              >
                <option value="">Other Bank</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Bank Name</Label>
              <Input
                required
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. HDFC Bank"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Card Nickname</Label>
              <Input
                required
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Millennia / Coral RuPay"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Last 4 Digits (Optional)</Label>
              <Input
                maxLength={4}
                placeholder="7732"
                value={lastFour}
                onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Credit Limit (₹)</Label>
              <Input
                type="number"
                required
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Current Due (₹)</Label>
              <Input
                type="number"
                required
                value={openingOutstanding}
                onChange={(e) => setOpeningOutstanding(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Billing Day</Label>
              <Input
                type="number"
                min={1}
                max={28}
                required
                value={billingDate}
                onChange={(e) => setBillingDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Due Day</Label>
              <Input
                type="number"
                min={1}
                max={28}
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-900">
            <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
            MoneyFlow never asks for CVV, expiry PIN, or OTP.
          </div>

          {formErr && (
            <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{formErr}</div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent">
              Save Card
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Pay Card Bill Modal */}
      <Dialog
        open={Boolean(repayCard)}
        onClose={() => setRepayCard(null)}
        title={`Pay ${repayCard?.card_nickname ?? 'Credit Card'} Bill`}
        subtitle="Deducts bank balance and lowers card outstanding without creating a duplicate expense."
      >
        <form onSubmit={handleRepaySubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Pay From Bank Account</Label>
            <Select
              value={repayAccId}
              onChange={(e) => setRepayAccId(e.target.value)}
              required
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} (Avail: {formatINR(acc.current_balance)})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Repayment Amount (₹)</Label>
              <Input
                type="number"
                step="0.01"
                min="1"
                required
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                className="tabular-nums font-semibold"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Date</Label>
              <Input
                type="date"
                required
                value={repayDate}
                onChange={(e) => setRepayDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Notes (Optional)</Label>
            <Input
              placeholder="e.g. Full statement payment"
              value={repayNotes}
              onChange={(e) => setRepayNotes(e.target.value)}
            />
          </div>
          {repayErr && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {repayErr}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRepayCard(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent">
              Confirm Bill Payment
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
