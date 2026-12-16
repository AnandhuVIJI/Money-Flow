import { useMemo, useState } from 'react'
import { BellRing, CheckCircle2, Plus, Receipt, Trash2 } from 'lucide-react'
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
import { RECURRING_BILL_TYPES } from '@/lib/constants'
import { getUpcomingBills } from '@/lib/finance-engine'
import { formatDateDDMMYYYY, formatINR, getTodayIST } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { RecurringFrequency } from '@/types/finance'

export function BillsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const createRecurringPayment = useFinanceStore((s) => s.createRecurringPayment)
  const markRecurringPaid = useFinanceStore((s) => s.markRecurringPaid)
  const deleteRecurringPayment = useFinanceStore((s) => s.deleteRecurringPayment)

  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [billType, setBillType] = useState<string>(RECURRING_BILL_TYPES[0])
  const [categoryName, setCategoryName] = useState('Subscriptions')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly')
  const [dueDate, setDueDate] = useState(getTodayIST())
  const [accountId, setAccountId] = useState('')
  const [remindDays, setRemindDays] = useState('3')

  const bills = useMemo(
    () => (dataset ? getUpcomingBills(dataset.recurringPayments) : []),
    [dataset],
  )

  const monthlyRecurringTotal = useMemo(() => {
    return bills.reduce((sum, b) => {
      const amt = Number(b.amount)
      if (b.frequency === 'weekly') return sum + amt * 4.33
      if (b.frequency === 'quarterly') return sum + amt / 3
      if (b.frequency === 'yearly') return sum + amt / 12
      return sum + amt
    }, 0)
  }, [bills])

  if (!dataset) return null

  const activeAccounts = dataset.accounts.filter((a) => !a.is_archived)
  const expenseCategories = dataset.categories.filter((c) => c.kind === 'expense')

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !amount) return
    await createRecurringPayment({
      name: name.trim(),
      bill_type: billType,
      category_name: categoryName,
      amount: Number(amount),
      frequency,
      due_date: dueDate,
      account_id: accountId || null,
      payment_method_name: 'UPI',
      auto_remind_days: Number(remindDays || 3),
    })
    setName('')
    setAmount('')
    setModalOpen(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Card className="px-4 py-2.5">
            <span className="text-[11px] text-slate-500">Est. Monthly Recurring Total: </span>
            <strong className="tabular-nums text-sm text-[#142C42] dark:text-emerald-400">
              {formatINR(Math.round(monthlyRecurringTotal))}
            </strong>
          </Card>
        </div>
        <Button
          variant="accent"
          size="sm"
          onClick={() => {
            setAccountId(activeAccounts[0]?.id ?? '')
            setModalOpen(true)
          }}
        >
          <Plus className="h-4 w-4" />
          Add Bill / Subscription
        </Button>
      </div>

      {bills.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-5 w-5" />}
          title="No recurring bills tracked"
          description="Add rent, broadband, mobile recharge, EMIs, or OTT subscriptions for due-date reminders."
          action={
            <Button size="sm" variant="accent" onClick={() => setModalOpen(true)}>
              Add Recurring Bill
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {bills.map((bill) => (
            <Card key={bill.id}>
              <CardContent className="pt-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          bill.computedStatus === 'overdue'
                            ? 'danger'
                            : bill.computedStatus === 'due_soon'
                              ? 'warning'
                              : bill.computedStatus === 'paid'
                                ? 'success'
                                : 'default'
                        }
                      >
                        {bill.computedStatus === 'overdue'
                          ? 'Overdue'
                          : bill.computedStatus === 'due_soon'
                            ? `Due in ${bill.daysUntilDue}d`
                            : bill.computedStatus === 'paid'
                              ? 'Paid'
                              : 'Pending'}
                      </Badge>
                      <span className="text-[11px] capitalize text-slate-400">
                        {bill.frequency} · {bill.bill_type}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                      {bill.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Due Date: {formatDateDDMMYYYY(bill.due_date)} · Category: {bill.category_name}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                      {formatINR(bill.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void deleteRecurringPayment(bill.id)}
                      className="mt-1 text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <BellRing className="h-3.5 w-3.5" />
                    Remind {bill.auto_remind_days}d before
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void markRecurringPaid(bill)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                    Mark Paid & Advance Cycle
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Schedule Recurring Bill or Subscription"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Bill Name</Label>
              <Input
                required
                placeholder="e.g. JioFiber Broadband"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Bill Type</Label>
              <Select value={billType} onChange={(e) => setBillType(e.target.value)}>
                {RECURRING_BILL_TYPES.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Frequency</Label>
              <Select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Next Due Date</Label>
              <Input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Expense Category</Label>
              <Select value={categoryName} onChange={(e) => setCategoryName(e.target.value)}>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Auto-Pay Account</Label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Remind Days Before</Label>
              <Input
                type="number"
                min="0"
                max="30"
                value={remindDays}
                onChange={(e) => setRemindDays(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent">
              Save Bill
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
