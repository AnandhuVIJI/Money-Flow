import { useState } from 'react'
import {
  ArrowLeftRight,
  CreditCard as CardIcon,
  History,
  Landmark,
  PlusCircle,
  Scale,
  Smartphone,
} from 'lucide-react'
import { AccountHistoryPanel } from '@/components/accounts/AccountHistoryPanel'
import { AddBankAccountPanel } from '@/components/accounts/AddBankAccountPanel'
import { BankAccountsOverview } from '@/components/accounts/BankAccountsOverview'
import { CreditCardsPanel } from '@/components/accounts/CreditCardsPanel'
import { TransfersPanel } from '@/components/accounts/TransfersPanel'
import { UpiWalletsPanel } from '@/components/accounts/UpiWalletsPanel'
import { Dialog } from '@/components/ui/dialog'
import { Button, Input, Label } from '@/components/ui/primitives'
import { formatINR } from '@/lib/format'
import { balanceAdjustmentSchema } from '@/lib/validation'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { Account } from '@/types/finance'

export type BankHubSection =
  | 'all'
  | 'add'
  | 'upi'
  | 'cards'
  | 'transfers'
  | 'history'

const SECTIONS: Array<{
  id: BankHubSection
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'all', label: 'All Accounts', icon: Landmark },
  { id: 'add', label: 'Add Bank Account', icon: PlusCircle },
  { id: 'upi', label: 'UPI & Wallets', icon: Smartphone },
  { id: 'cards', label: 'Credit Cards', icon: CardIcon },
  { id: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
  { id: 'history', label: 'Account History', icon: History },
]

export function AccountsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const setActiveTab = useFinanceStore((s) => s.setActiveTab)
  const recordBalanceAdjustment = useFinanceStore((s) => s.recordBalanceAdjustment)

  const [section, setSection] = useState<BankHubSection>('all')
  const [editingAccount, setEditingAccount] = useState<Account | null>(null)
  const [historyAccountId, setHistoryAccountId] = useState<string | undefined>(undefined)
  const [transferFromId, setTransferFromId] = useState<string | undefined>(undefined)

  // Reconciliation modal state
  const [reconcileAcc, setReconcileAcc] = useState<Account | null>(null)
  const [actualBalanceInput, setActualBalanceInput] = useState('')
  const [reconcileReason, setReconcileReason] = useState('')
  const [reconcileErr, setReconcileErr] = useState<string | null>(null)
  const [reconciling, setReconciling] = useState(false)

  if (!dataset) return null

  const openReconcileModal = (acc: Account) => {
    setReconcileAcc(acc)
    setActualBalanceInput(String(acc.current_balance))
    setReconcileReason('Bank statement reconciliation')
    setReconcileErr(null)
  }

  const handleOpenReconcileById = (accountId: string) => {
    const acc = dataset.accounts.find((a) => a.id === accountId)
    if (acc) openReconcileModal(acc)
  }

  const diffPreview = reconcileAcc
    ? Math.round(((Number(actualBalanceInput) || 0) - reconcileAcc.current_balance) * 100) / 100
    : 0

  const handleConfirmReconcile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reconcileAcc) return
    setReconcileErr(null)
    const parsed = balanceAdjustmentSchema.safeParse({
      account_id: reconcileAcc.id,
      actual_balance: actualBalanceInput,
      reason: reconcileReason,
    })
    if (!parsed.success) {
      setReconcileErr(parsed.error.issues[0]?.message ?? 'Invalid balance reconciliation input.')
      return
    }
    setReconciling(true)
    try {
      await recordBalanceAdjustment(parsed.data)
      setReconcileAcc(null)
    } catch (err) {
      setReconcileErr(err instanceof Error ? err.message : 'Unable to save balance adjustment.')
    } finally {
      setReconciling(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* 6 Subsection Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#111B27]">
          {SECTIONS.map((item) => {
            const Icon = item.icon
            const active = section === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'add' && section !== 'add') setEditingAccount(null)
                  setSection(item.id)
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#142C42] text-white shadow-xs dark:bg-emerald-600'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Subsection Content */}
      {section === 'all' && (
        <BankAccountsOverview
          onAddAccount={() => {
            setEditingAccount(null)
            setSection('add')
          }}
          onEditAccount={(acc) => {
            setEditingAccount(acc)
            setSection('add')
          }}
          onReconcileAccount={openReconcileModal}
          onViewHistory={(accId) => {
            setHistoryAccountId(accId)
            setSection('history')
          }}
          onTransferFrom={(accId) => {
            setTransferFromId(accId)
            setSection('transfers')
          }}
          onGoToDailyAllowance={() => setActiveTab('daily-allowance')}
        />
      )}

      {section === 'add' && (
        <AddBankAccountPanel
          editingAccount={editingAccount}
          onSaved={() => {
            setEditingAccount(null)
            setSection('all')
          }}
          onCancel={() => {
            setEditingAccount(null)
            setSection('all')
          }}
        />
      )}

      {section === 'upi' && <UpiWalletsPanel />}

      {section === 'cards' && <CreditCardsPanel />}

      {section === 'transfers' && <TransfersPanel initialFromAccountId={transferFromId} />}

      {section === 'history' && (
        <AccountHistoryPanel
          initialAccountId={historyAccountId}
          onOpenReconcile={handleOpenReconcileById}
        />
      )}

      {/* Balance Reconciliation Dialog */}
      <Dialog
        open={Boolean(reconcileAcc)}
        onClose={() => setReconcileAcc(null)}
        title={`Reconcile ${reconcileAcc?.name ?? 'Account'} Balance`}
        subtitle="Compare your actual bank balance against MoneyFlow's calculated balance and record an audit adjustment."
      >
        {reconcileAcc && (
          <form onSubmit={handleConfirmReconcile} className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
              <div>
                <p className="text-slate-400">Calculated Balance</p>
                <p className="mt-0.5 font-bold tabular-nums">
                  {formatINR(reconcileAcc.current_balance)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Actual Balance</p>
                <p className="mt-0.5 font-bold text-[#142C42] dark:text-white tabular-nums">
                  {formatINR(Number(actualBalanceInput) || 0)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Difference</p>
                <p
                  className={`mt-0.5 font-bold tabular-nums ${
                    diffPreview > 0
                      ? 'text-[#16A34A]'
                      : diffPreview < 0
                        ? 'text-red-600'
                        : 'text-slate-500'
                  }`}
                >
                  {diffPreview >= 0 ? '+' : ''}
                  {formatINR(diffPreview)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-actual">Actual Bank Balance (₹)</Label>
              <Input
                id="rec-actual"
                type="number"
                step="0.01"
                required
                value={actualBalanceInput}
                onChange={(e) => setActualBalanceInput(e.target.value)}
                className="tabular-nums font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rec-reason">Adjustment Reason</Label>
              <Input
                id="rec-reason"
                required
                placeholder="e.g. Quarterly bank interest / SMS fee / Cash count check"
                value={reconcileReason}
                onChange={(e) => setReconcileReason(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-900">
              <Scale className="h-4 w-4 text-[#16A34A] shrink-0" />
              Existing transactions stay untouched; the difference is logged in Adjustment History.
            </div>

            {reconcileErr && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {reconcileErr}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReconcileAcc(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={reconciling}>
                {reconciling ? 'Recording...' : 'Record Adjustment'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  )
}
