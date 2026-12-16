import { useMemo, useState } from 'react'
import { Link2, Plus, ShieldCheck, Smartphone, Wallet } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
} from '@/components/ui/primitives'
import { formatINR } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { PaymentMethod } from '@/types/finance'

export function UpiWalletsPanel() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const createPaymentMethod = useFinanceStore((s) => s.createPaymentMethod)
  const togglePaymentMethod = useFinanceStore((s) => s.togglePaymentMethod)
  const updatePaymentMethodLink = useFinanceStore((s) => s.updatePaymentMethodLink)

  const [pmName, setPmName] = useState('')
  const [pmType, setPmType] = useState<PaymentMethod['method_type']>('upi')
  const [linkedAccountId, setLinkedAccountId] = useState('')
  const [saving, setSaving] = useState(false)

  const activeAccounts = useMemo(
    () => (dataset?.accounts ?? []).filter((a) => !a.is_archived),
    [dataset?.accounts],
  )
  const accountMap = useMemo(
    () => new Map((dataset?.accounts ?? []).map((a) => [a.id, a])),
    [dataset?.accounts],
  )

  const methodStats = useMemo(() => {
    const map = new Map<string, { monthTotal: number; count: number }>()
    for (const tx of dataset?.transactions ?? []) {
      if (tx.type !== 'expense' || !tx.payment_method_name) continue
      const entry = map.get(tx.payment_method_name) ?? { monthTotal: 0, count: 0 }
      entry.count += 1
      if (tx.tx_date.startsWith(selectedMonth)) {
        entry.monthTotal += Number(tx.amount)
      }
      map.set(tx.payment_method_name, entry)
    }
    return map
  }, [dataset?.transactions, selectedMonth])

  if (!dataset) return null

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pmName.trim()) return
    setSaving(true)
    try {
      await createPaymentMethod({
        name: pmName.trim(),
        method_type: pmType,
        linked_account_id: linkedAccountId || null,
      })
      setPmName('')
      setLinkedAccountId('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A]" />
        <span>
          Linking Google Pay, PhonePe, Paytm, BHIM UPI, or a Debit Card to a settlement bank account prevents duplicate deductions — expenses debit the linked bank account once. UPI PINs and OTPs are never collected.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex-col items-start gap-1">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
              <CardTitle>UPI Apps, Cash & Payment Methods</CardTitle>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Associate each UPI app or payment rail with the bank account it settles from.
            </p>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {dataset.paymentMethods.map((pm) => {
                const stats = methodStats.get(pm.name) ?? { monthTotal: 0, count: 0 }
                const linkedAcc = pm.linked_account_id
                  ? accountMap.get(pm.linked_account_id)
                  : undefined
                return (
                  <div
                    key={pm.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {pm.name}
                        </span>
                        <Badge variant="default" className="uppercase text-[10px]">
                          {pm.method_type.replace('_', ' ')}
                        </Badge>
                        {!pm.is_active && <Badge variant="warning">Paused</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {stats.count} transactions · {formatINR(stats.monthTotal)} this month
                        {linkedAcc ? ` · Linked to ${linkedAcc.name}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {pm.method_type !== 'credit_card' && (
                        <div className="flex items-center gap-1.5">
                          <Link2 className="h-3.5 w-3.5 text-slate-400" />
                          <Select
                            aria-label={`Linked bank account for ${pm.name}`}
                            value={pm.linked_account_id ?? ''}
                            onChange={(e) =>
                              void updatePaymentMethodLink(pm.id, e.target.value || null)
                            }
                            className="h-8 w-44 text-xs"
                          >
                            <option value="">No default bank link</option>
                            {activeAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      )}
                      <Button
                        variant={pm.is_active ? 'outline' : 'accent'}
                        size="sm"
                        onClick={() => void togglePaymentMethod(pm.id, !pm.is_active)}
                      >
                        {pm.is_active ? 'Pause' : 'Enable'}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4 h-fit">
          <CardHeader className="flex-col items-start gap-1">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#16A34A]" />
              <CardTitle>Add Custom UPI / Method</CardTitle>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add another UPI app, RuPay wallet, or corporate card.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdd} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="pm-name">Payment Method Name</Label>
                <Input
                  id="pm-name"
                  required
                  placeholder="e.g. CRED UPI, Samsung Pay"
                  value={pmName}
                  onChange={(e) => setPmName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pm-type">Method Type</Label>
                <Select
                  id="pm-type"
                  value={pmType}
                  onChange={(e) => setPmType(e.target.value as PaymentMethod['method_type'])}
                >
                  <option value="upi">UPI App</option>
                  <option value="debit_card">Debit Card</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer / NetBanking</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="other">Other</option>
                </Select>
              </div>
              {pmType !== 'credit_card' && (
                <div className="space-y-1.5">
                  <Label htmlFor="pm-linked-acc">Settlement Bank Account</Label>
                  <Select
                    id="pm-linked-acc"
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                  >
                    <option value="">Select bank account (optional)</option>
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <Button type="submit" variant="accent" className="w-full" disabled={saving}>
                <Plus className="h-3.5 w-3.5" />
                {saving ? 'Adding...' : 'Add Payment Method'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
