import { useMemo, useState } from 'react'
import { PiggyBank, Plus, Trash2, TrendingUp } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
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
import { SAVINGS_GOAL_CATEGORIES } from '@/lib/constants'
import { computeIncomeVsExpenseSeries, computeMonthlySummary } from '@/lib/finance-engine'
import { formatCompactINR, formatDateDDMMYYYY, formatINR, getTodayIST } from '@/lib/format'
import { useFinanceStore } from '@/store/useFinanceStore'

export function SavingsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const createSavingsGoal = useFinanceStore((s) => s.createSavingsGoal)
  const deleteSavingsGoal = useFinanceStore((s) => s.deleteSavingsGoal)
  const addSavingsContribution = useFinanceStore((s) => s.addSavingsContribution)

  const [goalModalOpen, setGoalModalOpen] = useState(false)
  const [contribGoalId, setContribGoalId] = useState<string | null>(null)

  // Goal form
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(SAVINGS_GOAL_CATEGORIES[0])
  const [targetAmount, setTargetAmount] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [linkedAccountId, setLinkedAccountId] = useState('')

  // Contribution form
  const [contribAmount, setContribAmount] = useState('')
  const [sourceAccId, setSourceAccId] = useState('')
  const [destAccId, setDestAccId] = useState('')
  const [contribDate, setContribDate] = useState(getTodayIST())
  const [contribNotes, setContribNotes] = useState('')

  const summary = useMemo(
    () => (dataset ? computeMonthlySummary(dataset, selectedMonth) : null),
    [dataset, selectedMonth],
  )
  const historySeries = useMemo(
    () =>
      dataset
        ? computeIncomeVsExpenseSeries(
            dataset.transactions,
            dataset.savingsContributions,
            selectedMonth,
            6,
          )
        : [],
    [dataset, selectedMonth],
  )

  if (!dataset || !summary) return null

  const activeAccounts = dataset.accounts.filter((a) => !a.is_archived)
  const contribGoal = dataset.savingsGoals.find((g) => g.id === contribGoalId) ?? null

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !targetAmount) return
    await createSavingsGoal({
      name: name.trim(),
      category,
      target_amount: Number(targetAmount),
      target_date: targetDate || null,
      linked_account_id: linkedAccountId || null,
    })
    setName('')
    setTargetAmount('')
    setTargetDate('')
    setGoalModalOpen(false)
  }

  const handleAddContribution = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contribGoal || !contribAmount) return
    await addSavingsContribution({
      goal_id: contribGoal.id,
      amount: Number(contribAmount),
      source_account_id: sourceAccId || null,
      destination_account_id: destAccId || null,
      contribution_date: contribDate,
      notes: contribNotes || null,
    })
    setContribAmount('')
    setContribNotes('')
    setContribGoalId(null)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Account-to-savings transfers are tracked separately and never double-counted as expenses.
          </p>
        </div>
        <Button variant="accent" size="sm" onClick={() => setGoalModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Savings Goal
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Total Saved Across Goals</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[#16A34A]">
            {formatINR(summary.totalAllTimeGoalSavings)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Monthly Savings Achieved</p>
          <p className="tabular-nums mt-1 text-2xl font-bold">
            {formatINR(summary.actualMonthlySavings)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Target: {formatINR(summary.monthlySavingsTarget)} ({Math.round(summary.savingsProgressPct)}%)
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Active Goals</p>
          <p className="tabular-nums mt-1 text-2xl font-bold">
            {dataset.savingsGoals.filter((g) => g.status === 'active').length}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {dataset.savingsGoals.filter((g) => g.status === 'completed').length} completed
          </p>
        </Card>
      </div>

      {/* Goals Grid */}
      {dataset.savingsGoals.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-5 w-5" />}
          title="No savings goals yet"
          description="Create goals for Emergency Fund, Travel, Vehicle, or a New Smartphone."
          action={
            <Button size="sm" variant="accent" onClick={() => setGoalModalOpen(true)}>
              Create First Goal
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dataset.savingsGoals.map((goal) => {
            const pct =
              goal.target_amount > 0
                ? (Number(goal.current_amount) / Number(goal.target_amount)) * 100
                : 0
            const remaining = Math.max(0, Number(goal.target_amount) - Number(goal.current_amount))
            return (
              <Card key={goal.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge variant={goal.status === 'completed' ? 'success' : 'navy'}>
                        {goal.category}
                      </Badge>
                      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                        {goal.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete savings goal "${goal.name}"?`)) {
                          void deleteSavingsGoal(goal.id)
                        }
                      }}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="tabular-nums text-xl font-bold text-[#16A34A]">
                      {formatINR(goal.current_amount)}
                    </span>
                    <span className="tabular-nums text-xs text-slate-500">
                      of {formatINR(goal.target_amount)}
                    </span>
                  </div>

                  <ProgressBar value={pct} tone="success" className="mt-2.5" />

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{pct.toFixed(1)}% funded</span>
                    <span>
                      {remaining === 0
                        ? 'Target Achieved!'
                        : `${formatINR(remaining)} to go`}
                    </span>
                  </div>
                  {goal.target_date && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Target date: {formatDateDDMMYYYY(goal.target_date)}
                    </p>
                  )}
                </div>

                <Button
                  className="mt-4 w-full"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setContribGoalId(goal.id)
                    setDestAccId(goal.linked_account_id ?? '')
                    setSourceAccId(activeAccounts[0]?.id ?? '')
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Savings Contribution
                </Button>
              </Card>
            )
          })}
        </div>
      )}

      {/* Historical Savings Growth Chart */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#16A34A]" />
            <CardTitle>Historical Monthly Savings Growth</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={historySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} tick={{ fontSize: 11 }} width={60} />
                <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                <Bar dataKey="savings" name="Monthly Savings" fill="#16A34A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* New Goal Modal */}
      <Dialog
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Create Savings Goal"
      >
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Goal Name</Label>
            <Input
              required
              placeholder="e.g. Emergency Fund"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {SAVINGS_GOAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Target Amount (₹)</Label>
              <Input
                type="number"
                min="1"
                required
                placeholder="100000"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Target Date (Optional)</Label>
              <Input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Linked Savings Account</Label>
              <Select
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
              >
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setGoalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent">
              Create Goal
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Add Contribution Modal */}
      <Dialog
        open={Boolean(contribGoal)}
        onClose={() => setContribGoalId(null)}
        title={`Contribute to ${contribGoal?.name ?? ''}`}
        subtitle="Moves money toward your goal without counting as an expense."
      >
        <form onSubmit={handleAddContribution} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min="1"
                required
                placeholder="5000"
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input
                type="date"
                required
                value={contribDate}
                onChange={(e) => setContribDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>From Account (Optional)</Label>
              <Select value={sourceAccId} onChange={(e) => setSourceAccId(e.target.value)}>
                <option value="">Track contribution only</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>To Savings Account (Optional)</Label>
              <Select value={destAccId} onChange={(e) => setDestAccId(e.target.value)}>
                <option value="">None</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (Optional)</Label>
            <Input
              placeholder="e.g. Monthly SIP allocation"
              value={contribNotes}
              onChange={(e) => setContribNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setContribGoalId(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent">
              Save Contribution
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
