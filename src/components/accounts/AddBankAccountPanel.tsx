import { useEffect, useMemo, useState } from 'react'
import { Building2, Check, Loader2, Search, ShieldCheck } from 'lucide-react'
import { BankLogo } from '@/components/accounts/BankLogo'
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
import {
  ACCOUNT_SUBTYPE_LABELS,
  BANK_TYPE_LABELS,
  INDIAN_BANK_DIRECTORY,
  isValidIFSC,
  lookupIFSC,
  maskAccountNumber,
} from '@/lib/indian-banks'
import { accountSchema } from '@/lib/validation'
import { useFinanceStore } from '@/store/useFinanceStore'
import type { Account, AccountSubtype, AccountType, IndianBank, IndianBankType } from '@/types/finance'

interface AddBankAccountPanelProps {
  editingAccount?: Account | null
  onSaved: () => void
  onCancel?: () => void
}

const BANK_TYPE_FILTERS: Array<{ id: 'all' | IndianBankType; label: string }> = [
  { id: 'all', label: 'All Banks' },
  { id: 'public_sector', label: 'Public Sector' },
  { id: 'private_sector', label: 'Private Sector' },
  { id: 'small_finance', label: 'Small Finance' },
  { id: 'payments_bank', label: 'Payments' },
  { id: 'regional_rural', label: 'Rural (RRB)' },
  { id: 'cooperative', label: 'Cooperative' },
]

export function AddBankAccountPanel({
  editingAccount,
  onSaved,
  onCancel,
}: AddBankAccountPanelProps) {
  const dataset = useFinanceStore((s) => s.dataset)
  const createAccount = useFinanceStore((s) => s.createAccount)
  const updateAccount = useFinanceStore((s) => s.updateAccount)

  const banks = useMemo(
    () => (dataset?.banks?.length ? dataset.banks : INDIAN_BANK_DIRECTORY),
    [dataset?.banks],
  )

  const [bankQuery, setBankQuery] = useState('')
  const [bankTypeFilter, setBankTypeFilter] = useState<'all' | IndianBankType>('all')
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null)
  const [bankName, setBankName] = useState('')
  const [name, setName] = useState('')
  const [accountType, setAccountType] = useState<AccountType>('bank')
  const [accountSubtype, setAccountSubtype] = useState<AccountSubtype>('savings')
  const [accountHolderName, setAccountHolderName] = useState('')
  const [lastFour, setLastFour] = useState('')
  const [ifscCode, setIfscCode] = useState('')
  const [branchName, setBranchName] = useState('')
  const [openingBalance, setOpeningBalance] = useState('0')
  const [color, setColor] = useState('#142C42')
  const [allowOverdraft, setAllowOverdraft] = useState(false)
  const [includeInDailyCalc, setIncludeInDailyCalc] = useState(true)

  const [ifscLoading, setIfscLoading] = useState(false)
  const [ifscNotice, setIfscNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (editingAccount) {
      setSelectedBankId(editingAccount.bank_id ?? null)
      setBankName(editingAccount.bank_name || editingAccount.institution || '')
      setName(editingAccount.name)
      setAccountType(editingAccount.account_type === 'credit_card' ? 'bank' : editingAccount.account_type)
      setAccountSubtype(editingAccount.account_subtype ?? 'savings')
      setAccountHolderName(editingAccount.account_holder_name ?? '')
      setLastFour(editingAccount.last_four ?? '')
      setIfscCode(editingAccount.ifsc_code ?? '')
      setBranchName(editingAccount.branch_name ?? '')
      setOpeningBalance(String(editingAccount.opening_balance))
      setColor(editingAccount.color || '#142C42')
      setAllowOverdraft(Boolean(editingAccount.allow_overdraft))
      setIncludeInDailyCalc(editingAccount.include_in_daily_calc !== false)
    } else {
      setSelectedBankId('bank-hdfc')
      setBankName('HDFC Bank')
      setName('')
      setAccountType('bank')
      setAccountSubtype('savings')
      setAccountHolderName(dataset?.profile?.full_name ?? '')
      setLastFour('')
      setIfscCode('')
      setBranchName('')
      setOpeningBalance('0')
      setColor('#004C8F')
      setAllowOverdraft(false)
      setIncludeInDailyCalc(true)
    }
    setErrorMsg(null)
    setIfscNotice(null)
  }, [editingAccount, dataset?.profile?.full_name])

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase()
    return banks.filter((b) => {
      if (bankTypeFilter !== 'all' && b.bank_type !== bankTypeFilter) return false
      if (!q) return true
      return (
        b.name.toLowerCase().includes(q) ||
        b.short_code.toLowerCase().includes(q) ||
        (b.ifsc_prefix ?? '').toLowerCase().includes(q) ||
        BANK_TYPE_LABELS[b.bank_type].toLowerCase().includes(q)
      )
    })
  }, [banks, bankQuery, bankTypeFilter])

  const handleSelectBank = (bank: IndianBank) => {
    setSelectedBankId(bank.id)
    setBankName(bank.name)
    setColor(bank.brand_color)
    if (!name.trim() && !editingAccount) {
      setName(`${bank.short_code} ${ACCOUNT_SUBTYPE_LABELS[accountSubtype]}`)
    }
  }

  const handleSubtypeChange = (next: AccountSubtype) => {
    setAccountSubtype(next)
    if (next === 'cash') setAccountType('cash')
    else if (next === 'upi_wallet') setAccountType('upi_wallet')
    else if (next === 'fixed_deposit' || next === 'recurring_deposit') setAccountType('savings')
    else setAccountType('bank')
  }

  const handleLookupIFSC = async () => {
    const normalized = ifscCode.trim().toUpperCase()
    if (!isValidIFSC(normalized)) {
      setIfscNotice('Enter a valid 11-character IFSC code (e.g. HDFC0000240) first.')
      return
    }
    setIfscLoading(true)
    setIfscNotice(null)
    const info = await lookupIFSC(normalized)
    setIfscLoading(false)
    if (!info) {
      setIfscNotice('Could not reach IFSC directory or code not found. You can enter Branch Name manually.')
      return
    }
    setBranchName(info.city ? `${info.branch}, ${info.city}` : info.branch)
    if (!bankName.trim()) setBankName(info.bank)
    setIfscNotice(`Verified: ${info.bank} — ${info.branch}`)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const parsed = accountSchema.safeParse({
      name: name.trim() || `${bankName.trim() || 'Bank'} ${ACCOUNT_SUBTYPE_LABELS[accountSubtype]}`,
      account_type: accountType,
      account_subtype: accountSubtype,
      opening_balance: openingBalance,
      institution: bankName.trim() || null,
      bank_id: selectedBankId,
      bank_name: bankName.trim() || null,
      account_holder_name: accountHolderName.trim() || null,
      last_four: lastFour.trim() || null,
      masked_account_number: maskAccountNumber(lastFour),
      ifsc_code: ifscCode.trim().toUpperCase() || null,
      branch_name: branchName.trim() || null,
      allow_overdraft: allowOverdraft,
      include_in_daily_calc: includeInDailyCalc,
      color,
    })

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check account details.')
      return
    }

    setSaving(true)
    try {
      if (editingAccount) {
        await updateAccount(editingAccount.id, parsed.data)
      } else {
        await createAccount(parsed.data)
      }
      onSaved()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save bank account.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Searchable Indian Bank Directory */}
      <Card className="lg:col-span-5">
        <CardHeader className="flex-col items-start gap-1">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#142C42] dark:text-emerald-400" />
            <CardTitle>Indian Bank Directory ({banks.length}+)</CardTitle>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search public, private, small finance, payments, rural, or cooperative banks — or type any custom bank name.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative">
            <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search SBI, HDFC, Federal, IFSC prefix..."
              value={bankQuery}
              onChange={(e) => setBankQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BANK_TYPE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBankTypeFilter(f.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  bankTypeFilter === f.id
                    ? 'bg-[#142C42] text-white dark:bg-emerald-600'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
            {filteredBanks.map((bank) => {
              const active = selectedBankId === bank.id
              return (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => handleSelectBank(bank)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#16A34A] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/30'
                      : 'border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BankLogo bankId={bank.id} bankName={bank.name} size="sm" banks={banks} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {bank.name}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {BANK_TYPE_LABELS[bank.bank_type]}
                        {bank.ifsc_prefix ? ` · IFSC: ${bank.ifsc_prefix}*` : ''}
                      </p>
                    </div>
                  </div>
                  {active && <Check className="h-4 w-4 shrink-0 text-[#16A34A]" />}
                </button>
              )
            })}
            {filteredBanks.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
                <p>No predefined bank matched &ldquo;{bankQuery}&rdquo;.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  onClick={() => {
                    setSelectedBankId(null)
                    setBankName(bankQuery.trim())
                  }}
                >
                  Use Custom Bank Name &ldquo;{bankQuery.trim() || 'Other Bank'}&rdquo;
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Right: Account Creation / Edit Form */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <div className="flex items-center justify-between gap-2 w-full">
            <div>
              <CardTitle>{editingAccount ? 'Edit Bank Account' : 'Add Indian Bank Account'}</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add multiple accounts per bank. Mask account numbers — never enter net banking passwords or PINs.
              </p>
            </div>
            <BankLogo
              bankId={selectedBankId}
              bankName={bankName}
              fallbackColor={color}
              banks={banks}
            />
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-bank-name">Bank / Institution Name</Label>
                <Input
                  id="acc-bank-name"
                  required
                  placeholder="e.g. State Bank of India or Cash Wallet"
                  value={bankName}
                  onChange={(e) => {
                    setBankName(e.target.value)
                    setSelectedBankId(null)
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-display-name">Account Display Name</Label>
                <Input
                  id="acc-display-name"
                  required
                  placeholder="e.g. HDFC Savings Account"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="acc-subtype">Account Subtype</Label>
                <Select
                  id="acc-subtype"
                  value={accountSubtype}
                  onChange={(e) => handleSubtypeChange(e.target.value as AccountSubtype)}
                >
                  {Object.entries(ACCOUNT_SUBTYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-holder">Account Holder Name</Label>
                <Input
                  id="acc-holder"
                  placeholder="Optional"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-last4">Last 4 Digits (Masked)</Label>
                <Input
                  id="acc-last4"
                  maxLength={4}
                  placeholder="4821"
                  value={lastFour}
                  onChange={(e) => setLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
                {lastFour && (
                  <p className="text-[10px] text-slate-400">
                    Stored as {maskAccountNumber(lastFour)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-ifsc">IFSC Code (Optional)</Label>
                <div className="flex gap-1.5">
                  <Input
                    id="acc-ifsc"
                    maxLength={11}
                    placeholder="e.g. SBIN0000300"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    className="uppercase"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={ifscLoading}
                    onClick={() => void handleLookupIFSC()}
                  >
                    {ifscLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Verify'}
                  </Button>
                </div>
                {ifscNotice && <p className="text-[11px] text-slate-500">{ifscNotice}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-branch">Branch Name (Optional)</Label>
                <Input
                  id="acc-branch"
                  placeholder="e.g. Indiranagar, Bengaluru"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="acc-opening">Opening Balance (₹)</Label>
                <Input
                  id="acc-opening"
                  type="number"
                  step="0.01"
                  required
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="tabular-nums font-semibold"
                />
                {editingAccount && (
                  <p className="text-[10px] text-slate-400">
                    Need to match today&apos;s bank balance without changing opening balance? Use Reconcile Balance instead.
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-color">Card Accent</Label>
                <Input
                  id="acc-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-10 p-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-xs dark:border-slate-800 cursor-pointer">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    Include in Daily Allowance
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Count balance in Safe Spending Money
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={includeInDailyCalc}
                  onChange={(e) => setIncludeInDailyCalc(e.target.checked)}
                  className="h-4 w-4 accent-[#16A34A]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-xs dark:border-slate-800 cursor-pointer">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    Allow Overdraft Transfers
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Permit balance below ₹0 if OD enabled
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowOverdraft}
                  onChange={(e) => setAllowOverdraft(e.target.checked)}
                  className="h-4 w-4 accent-[#142C42]"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Manual tracker only — MoneyFlow never collects net banking passwords, UPI PINs, OTPs, or CVVs.
              </span>
              <Badge variant="navy" className="ml-auto shrink-0">Private RLS</Badge>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <div className="flex justify-end gap-2">
              {onCancel && (
                <Button type="button" variant="outline" onClick={onCancel}>
                  Cancel
                </Button>
              )}
              <Button type="submit" variant="accent" disabled={saving}>
                {saving ? 'Saving...' : editingAccount ? 'Save Changes' : 'Create Bank Account'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
