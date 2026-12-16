import { useEffect, useState } from 'react'
import { Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'
import { InstallAppCard } from '@/components/pwa/InstallAppModal'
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
import { isSupabaseConfigured } from '@/lib/supabase'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { FinanceDataset, PaymentMethod } from '@/types/finance'

export function SettingsPage() {
  const dataset = useFinanceStore((s) => s.dataset)
  const authMode = useFinanceStore((s) => s.authMode)
  const theme = useFinanceStore((s) => s.theme)
  const setTheme = useFinanceStore((s) => s.setTheme)
  const saveProfile = useFinanceStore((s) => s.saveProfile)
  const createCategory = useFinanceStore((s) => s.createCategory)
  const deleteCategory = useFinanceStore((s) => s.deleteCategory)
  const createPaymentMethod = useFinanceStore((s) => s.createPaymentMethod)
  const togglePaymentMethod = useFinanceStore((s) => s.togglePaymentMethod)
  const restoreBackup = useFinanceStore((s) => s.restoreBackup)
  const resetDemoWorkspace = useFinanceStore((s) => s.resetDemoWorkspace)
  const pushToast = useFinanceStore((s) => s.pushToast)

  const [fullName, setFullName] = useState('')
  const [monthlyIncome, setMonthlyIncome] = useState('0')
  const [monthlyBudget, setMonthlyBudget] = useState('0')
  const [savingsTarget, setSavingsTarget] = useState('0')
  const [dailyTarget, setDailyTarget] = useState('0')
  const [dailyMode, setDailyMode] = useState<'smart' | 'manual'>('smart')
  const [rollover, setRollover] = useState(false)

  const [newCatName, setNewCatName] = useState('')
  const [newCatKind, setNewCatKind] = useState<'expense' | 'income'>('expense')
  const [newCatColor, setNewCatColor] = useState('#142C42')

  const [newMethodName, setNewMethodName] = useState('')
  const [newMethodType, setNewMethodType] = useState<PaymentMethod['method_type']>('upi')

  useEffect(() => {
    if (!dataset) return
    const p = dataset.profile
    setFullName(p.full_name)
    setMonthlyIncome(String(p.monthly_income_target))
    setMonthlyBudget(String(p.monthly_expense_budget))
    setSavingsTarget(String(p.monthly_savings_target))
    setDailyTarget(String(p.daily_spending_target))
    setDailyMode(p.daily_target_mode)
    setRollover(p.rollover_unused_daily)
  }, [dataset])

  if (!dataset) return null

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    await saveProfile({
      full_name: fullName.trim(),
      monthly_income_target: Number(monthlyIncome || 0),
      monthly_expense_budget: Number(monthlyBudget || 0),
      monthly_savings_target: Number(savingsTarget || 0),
      daily_spending_target: Number(dailyTarget || 0),
      daily_target_mode: dailyMode,
      rollover_unused_daily: rollover,
    })
  }

  const handleToggleNotif = async (
    key: keyof typeof dataset.profile.notification_preferences,
  ) => {
    await saveProfile({
      notification_preferences: {
        ...dataset.profile.notification_preferences,
        [key]: !dataset.profile.notification_preferences[key],
      },
    })
  }

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(dataset, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `moneyflow-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    pushToast({ title: 'Full JSON backup downloaded', variant: 'success' })
  }

  const handleRestoreJSON = async (file?: File | null) => {
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as FinanceDataset
      if (!parsed.profile || !Array.isArray(parsed.transactions) || !Array.isArray(parsed.accounts)) {
        throw new Error('Invalid MoneyFlow backup file structure')
      }
      await restoreBackup(parsed)
    } catch (err) {
      pushToast({
        title: 'Restore failed',
        description: err instanceof Error ? err.message : 'Invalid JSON file',
        variant: 'error',
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* Profile & Financial Defaults */}
      <Card>
        <CardHeader>
          <CardTitle>Profile, Currency & Default Financial Targets</CardTitle>
          <Badge variant={isSupabaseConfigured ? 'success' : 'navy'}>
            {authMode === 'supabase' ? 'Supabase Connected' : 'Local Demo Mode'}
          </Badge>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Full Name</Label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Currency</Label>
                <Input value="INR (₹ Indian Rupees)" disabled />
              </div>
              <div className="space-y-1">
                <Label>Timezone & Date Format</Label>
                <Input value="Asia/Kolkata · DD/MM/YYYY" disabled />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label>Default Monthly Income (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Default Monthly Budget (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Default Savings Target (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  value={savingsTarget}
                  onChange={(e) => setSavingsTarget(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Manual Daily Target (₹)</Label>
                <Input
                  type="number"
                  min="0"
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <span>Daily Mode:</span>
                  <Select
                    value={dailyMode}
                    onChange={(e) => setDailyMode(e.target.value as 'smart' | 'manual')}
                    className="h-8 w-44"
                  >
                    <option value="smart">Smart Auto</option>
                    <option value="manual">Manual Override</option>
                  </Select>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rollover}
                    onChange={(e) => setRollover(e.target.checked)}
                  />
                  Roll over unused daily allowance
                </label>
              </div>
              <Button type="submit" variant="accent">
                Save Profile & Defaults
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Appearance & Notification Preferences */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Appearance & Theme</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(['light', 'dark', 'system'] as const).map((mode) => (
              <Button
                key={mode}
                variant={theme === mode ? 'default' : 'outline'}
                size="sm"
                className="capitalize"
                onClick={() => setTheme(mode)}
              >
                {mode} Mode
              </Button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notification Preferences</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
            {(
              [
                ['daily_limit_alerts', 'Daily Limit Alerts (75%/100%)'],
                ['bill_reminders', 'Upcoming Bill Reminders'],
                ['savings_milestones', 'Savings Milestones'],
                ['weekly_summary', 'Weekly Spending Digest'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 dark:border-slate-800 cursor-pointer"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={dataset.profile.notification_preferences[key]}
                  onChange={() => void handleToggleNotif(key)}
                />
              </label>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Category & Payment Method Management */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Category Management</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!newCatName.trim()) return
                await createCategory({
                  name: newCatName.trim(),
                  kind: newCatKind,
                  icon: 'tag',
                  color: newCatColor,
                })
                setNewCatName('')
              }}
              className="flex flex-wrap gap-2"
            >
              <Input
                placeholder="Custom category name"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 min-w-[140px]"
              />
              <Select
                value={newCatKind}
                onChange={(e) => setNewCatKind(e.target.value as 'expense' | 'income')}
                className="w-28"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
              <Input
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="w-12 p-1"
              />
              <Button type="submit" size="md">
                <Plus className="h-4 w-4" />
              </Button>
            </form>

            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {dataset.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-medium">{cat.name}</span>
                    <Badge variant={cat.kind === 'income' ? 'success' : 'default'}>
                      {cat.kind}
                    </Badge>
                  </div>
                  {!cat.is_default && (
                    <button
                      type="button"
                      onClick={() => void deleteCategory(cat.id)}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Method Management</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!newMethodName.trim()) return
                await createPaymentMethod({
                  name: newMethodName.trim(),
                  method_type: newMethodType,
                })
                setNewMethodName('')
              }}
              className="flex flex-wrap gap-2"
            >
              <Input
                placeholder="e.g. Amazon Pay UPI"
                value={newMethodName}
                onChange={(e) => setNewMethodName(e.target.value)}
                className="flex-1 min-w-[140px]"
              />
              <Select
                value={newMethodType}
                onChange={(e) => setNewMethodType(e.target.value as PaymentMethod['method_type'])}
                className="w-36"
              >
                <option value="upi">UPI</option>
                <option value="gpay">Google Pay</option>
                <option value="phonepe">PhonePe</option>
                <option value="paytm">Paytm</option>
                <option value="cash">Cash</option>
                <option value="debit_card">Debit Card</option>
                <option value="credit_card">Credit Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </Select>
              <Button type="submit" size="md">
                <Plus className="h-4 w-4" />
              </Button>
            </form>

            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {dataset.paymentMethods.map((pm) => (
                <div
                  key={pm.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
                >
                  <span className="font-medium">{pm.name}</span>
                  <button
                    type="button"
                    onClick={() => void togglePaymentMethod(pm.id, !pm.is_active)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                      pm.is_active
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {pm.is_active ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Install as iPhone / Mobile App (PWA) */}
      <InstallAppCard />

      {/* Backup & Restore */}
      <Card>
        <CardHeader>
          <CardTitle>Data Export, Backup & Restore</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleExportJSON}>
            <Download className="h-4 w-4" />
            Download Full JSON Backup
          </Button>
          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <Upload className="h-4 w-4" />
            Restore from JSON Backup
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => void handleRestoreJSON(e.target.files?.[0])}
            />
          </label>
          {authMode === 'demo' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void resetDemoWorkspace()}
            >
              <RotateCcw className="h-4 w-4" />
              Reset Demo Sample Data
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
