import { create } from 'zustand'
import { createDemoSeedDataset } from '@/lib/demo-seed'
import { getMonthKey, getTodayIST } from '@/lib/format'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type {
  AccountInput,
  BalanceAdjustmentInput,
  BudgetConfigInput,
  CreditCardInput,
  RecurringPaymentInput,
  SavingsContributionInput,
  SavingsGoalInput,
  TransactionInput,
} from '@/lib/validation'
import {
  DemoFinanceRepository,
  type FinanceRepository,
  SupabaseFinanceRepository,
} from '@/services/finance-service'
import type {
  AccountReservation,
  FinanceDataset,
  PaymentMethod,
  Profile,
  RecurringPayment,
  SpendingSettings,
  Transaction,
  TransactionType,
} from '@/types/finance'

export type NavTab =
  | 'dashboard'
  | 'daily-allowance'
  | 'transactions'
  | 'budgets'
  | 'savings'
  | 'accounts'
  | 'bills'
  | 'analytics'
  | 'calendar'
  | 'settings'

export interface ToastItem {
  id: string
  title: string
  description?: string
  variant: 'success' | 'error' | 'info'
}

interface FinanceState {
  authStatus: 'loading' | 'authenticated' | 'unauthenticated'
  authMode: 'supabase' | 'demo'
  userId: string | null
  userEmail: string | null
  dataset: FinanceDataset | null
  loading: boolean
  error: string | null
  activeTab: NavTab
  selectedMonth: string
  theme: 'light' | 'dark' | 'system'
  toasts: ToastItem[]
  txModalOpen: boolean
  txModalInitialType: TransactionType
  editingTransaction: Transaction | null

  setActiveTab: (tab: NavTab) => void
  setSelectedMonth: (monthKey: string) => void
  setTheme: (theme: 'light' | 'dark' | 'system') => void
  openTxModal: (type?: TransactionType, editTx?: Transaction | null) => void
  closeTxModal: () => void
  pushToast: (toast: Omit<ToastItem, 'id'>) => void
  dismissToast: (id: string) => void

  initializeSession: () => Promise<void>
  enterDemoMode: () => Promise<void>
  resetDemoWorkspace: () => Promise<void>
  signOut: () => Promise<void>
  refreshDataset: () => Promise<void>

  // Mutations
  saveTransaction: (
    input: TransactionInput & { idempotency_key: string; receiptFile?: File | null },
    editId?: string | null,
  ) => Promise<void>
  deleteTransaction: (id: string) => Promise<void>
  saveProfile: (patch: Partial<Profile>) => Promise<void>
  createAccount: (input: AccountInput) => Promise<void>
  updateAccount: (id: string, patch: Partial<AccountInput> & { is_archived?: boolean }) => Promise<void>
  deleteAccount: (id: string) => Promise<void>
  reconcileAccounts: () => Promise<void>
  createCategory: (input: { name: string; kind: 'expense' | 'income'; icon: string; color: string; subcategories?: string[] }) => Promise<void>
  deleteCategory: (id: string) => Promise<void>
  createPaymentMethod: (input: { name: string; method_type: PaymentMethod['method_type']; linked_account_id?: string | null }) => Promise<void>
  togglePaymentMethod: (id: string, is_active: boolean) => Promise<void>
  updatePaymentMethodLink: (id: string, linkedAccountId: string | null) => Promise<void>

  createCreditCard: (input: CreditCardInput) => Promise<void>
  updateCreditCard: (id: string, patch: Partial<CreditCardInput> & { is_archived?: boolean }) => Promise<void>
  deleteCreditCard: (id: string) => Promise<void>
  repayCreditCard: (input: { credit_card_id: string; account_id: string; amount: number; tx_date: string; notes?: string | null; idempotency_key: string }) => Promise<void>
  recordBalanceAdjustment: (input: BalanceAdjustmentInput) => Promise<void>
  saveMonthlyBudget: (monthKey: string, input: BudgetConfigInput) => Promise<void>
  saveCategoryBudget: (monthKey: string, categoryId: string, categoryName: string, limit: number) => Promise<void>
  deleteCategoryBudget: (id: string) => Promise<void>
  createSavingsGoal: (input: SavingsGoalInput) => Promise<void>
  deleteSavingsGoal: (id: string) => Promise<void>
  addSavingsContribution: (input: SavingsContributionInput) => Promise<void>
  createRecurringPayment: (input: RecurringPaymentInput) => Promise<void>
  markRecurringPaid: (bill: RecurringPayment, paidDate?: string) => Promise<void>
  deleteRecurringPayment: (id: string) => Promise<void>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  updateSpendingSettings: (patch: Partial<SpendingSettings>) => Promise<void>
  markSpendingAlertRead: (id: string) => Promise<void>
  dismissSpendingAlert: (id: string) => Promise<void>
  createAccountReservation: (input: {
    account_id: string
    label: string
    amount: number
    reservation_type: AccountReservation['reservation_type']
  }) => Promise<void>
  deleteAccountReservation: (id: string) => Promise<void>
  restoreBackup: (backup: FinanceDataset) => Promise<void>
}

let activeRepo: FinanceRepository | null = null
let demoRepoSingleton: DemoFinanceRepository | null = null

function getDemoRepo(): DemoFinanceRepository {
  if (!demoRepoSingleton) {
    demoRepoSingleton = new DemoFinanceRepository(createDemoSeedDataset())
  }
  return demoRepoSingleton
}

export function getActiveRepository(): FinanceRepository | null {
  return activeRepo
}

export function applyThemeToDocument(theme: 'light' | 'dark' | 'system'): void {
  if (typeof document === 'undefined') return
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const resolved = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  try {
    localStorage.setItem('moneyflow_theme', theme)
  } catch {
    // ignore
  }
}

export const useFinanceStore = create<FinanceState>((set, get) => ({
  authStatus: 'loading',
  authMode: isSupabaseConfigured ? 'supabase' : 'demo',
  userId: null,
  userEmail: null,
  dataset: null,
  loading: false,
  error: null,
  activeTab: 'dashboard',
  selectedMonth: getMonthKey(),
  theme: (() => {
    try {
      const t = localStorage.getItem('moneyflow_theme')
      if (t === 'light' || t === 'dark' || t === 'system') return t
    } catch {
      // ignore
    }
    return 'light'
  })(),
  toasts: [],
  txModalOpen: false,
  txModalInitialType: 'expense',
  editingTransaction: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedMonth: (selectedMonth) => set({ selectedMonth }),
  setTheme: (theme) => {
    applyThemeToDocument(theme)
    set({ theme })
    const { userId, dataset } = get()
    if (userId && dataset && activeRepo) {
      void activeRepo.updateProfile(userId, { theme }).catch(() => {})
    }
  },
  openTxModal: (type = 'expense', editTx = null) =>
    set({
      txModalOpen: true,
      txModalInitialType: editTx ? editTx.type : type,
      editingTransaction: editTx,
    }),
  closeTxModal: () => set({ txModalOpen: false, editingTransaction: null }),

  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }))
    setTimeout(() => {
      get().dismissToast(id)
    }, 4500)
  },
  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  initializeSession: async () => {
    applyThemeToDocument(get().theme)
    if (supabase && isSupabaseConfigured) {
      set({ authStatus: 'loading', authMode: 'supabase' })
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession()
      const session = sessionData.session
      const isExpired =
        Boolean(session?.expires_at) && (session!.expires_at! * 1000 <= Date.now())

      if (sessionErr || !session?.user || isExpired) {
        if (isExpired) {
          await supabase.auth.signOut().catch(() => {})
        }
        activeRepo = null
        set({
          authStatus: 'unauthenticated',
          userId: null,
          userEmail: null,
          dataset: null,
          txModalOpen: false,
          editingTransaction: null,
        })
        return
      }

      // Server-side JWT verification (never trust local session cache alone)
      const { data: userData, error: userErr } = await supabase.auth.getUser()
      if (userErr || !userData.user) {
        await supabase.auth.signOut().catch(() => {})
        activeRepo = null
        set({
          authStatus: 'unauthenticated',
          userId: null,
          userEmail: null,
          dataset: null,
          txModalOpen: false,
          editingTransaction: null,
        })
        return
      }

      const user = userData.user
      const prevUserId = get().userId
      if (prevUserId && prevUserId !== user.id) {
        // Clear previous user's in-memory state immediately on account switch
        set({ dataset: null })
      }
      activeRepo = new SupabaseFinanceRepository()
      set({
        authStatus: 'authenticated',
        authMode: 'supabase',
        userId: user.id,
        userEmail: user.email ?? null,
      })
      await get().refreshDataset()
      return
    }

    // When Supabase env vars are not set yet, show auth screen with Demo Mode option
    set({ authStatus: 'unauthenticated', authMode: 'demo', dataset: null, userId: null })
  },

  enterDemoMode: async () => {
    const repo = getDemoRepo()
    activeRepo = repo
    set({
      authStatus: 'authenticated',
      authMode: 'demo',
      userId: 'demo-user-001',
      userEmail: 'aarav.sharma@moneyflow.demo',
      loading: true,
    })
    await get().refreshDataset()
    get().pushToast({
      title: 'Demo workspace loaded',
      description: 'Explore all features with realistic INR sample data.',
      variant: 'info',
    })
  },

  resetDemoWorkspace: async () => {
    const repo = getDemoRepo()
    repo.resetDemo(createDemoSeedDataset())
    await get().refreshDataset()
    get().pushToast({ title: 'Demo data reset to defaults', variant: 'success' })
  },

  signOut: async () => {
    if (supabase && get().authMode === 'supabase') {
      await supabase.auth.signOut()
    }
    activeRepo = null
    set({
      authStatus: 'unauthenticated',
      userId: null,
      userEmail: null,
      dataset: null,
      error: null,
      txModalOpen: false,
      editingTransaction: null,
      activeTab: 'dashboard',
      toasts: [],
    })
  },

  refreshDataset: async () => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    set({ loading: true, error: null })
    try {
      let dataset = await activeRepo.fetchDataset(userId)
      await activeRepo.syncDailySpendingState(userId, dataset)
      dataset = await activeRepo.fetchDataset(userId)
      set({ dataset, loading: false, error: null })
      if (dataset.profile?.theme) {
        applyThemeToDocument(dataset.profile.theme)
        set({ theme: dataset.profile.theme })
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load financial records'
      set({ loading: false, error: message })
      get().pushToast({ title: 'Data sync error', description: message, variant: 'error' })
    }
  },

  saveTransaction: async (input, editId) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    if (editId) {
      await activeRepo.updateTransaction(userId, editId, input)
      get().pushToast({ title: 'Transaction updated', variant: 'success' })
    } else {
      await activeRepo.createTransaction(userId, input)
      get().pushToast({
        title:
          input.type === 'income'
            ? 'Income recorded'
            : input.type === 'transfer'
              ? 'Transfer completed'
              : input.type === 'cc_repayment'
                ? 'Credit card bill paid'
                : 'Expense recorded',
        variant: 'success',
      })
    }
    await get().refreshDataset()
  },

  deleteTransaction: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteTransaction(userId, id)
    get().pushToast({ title: 'Transaction deleted & balances recalculated', variant: 'success' })
    await get().refreshDataset()
  },

  saveProfile: async (patch) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.updateProfile(userId, patch)
    get().pushToast({ title: 'Settings saved', variant: 'success' })
    await get().refreshDataset()
  },

  createAccount: async (input) => {
    const { userId, dataset } = get()
    if (!activeRepo || !userId) return
    const acc = await activeRepo.createAccount(userId, input)
    if (
      acc.include_in_daily_calc !== false &&
      dataset?.spendingSettings?.included_account_ids?.length
    ) {
      await activeRepo.updateSpendingSettings(userId, {
        included_account_ids: Array.from(
          new Set([...dataset.spendingSettings.included_account_ids, acc.id]),
        ),
      })
    }
    get().pushToast({ title: `Account "${input.name}" added`, variant: 'success' })
    await get().refreshDataset()
  },

  updateAccount: async (id, patch) => {
    const { userId, dataset } = get()
    if (!activeRepo || !userId) return
    await activeRepo.updateAccount(userId, id, patch)
    if (
      patch.include_in_daily_calc !== undefined &&
      dataset?.spendingSettings?.included_account_ids?.length
    ) {
      const currentIds = dataset.spendingSettings.included_account_ids
      const nextIds = patch.include_in_daily_calc
        ? Array.from(new Set([...currentIds, id]))
        : currentIds.filter((item) => item !== id)
      await activeRepo.updateSpendingSettings(userId, { included_account_ids: nextIds })
    }
    get().pushToast({ title: 'Account updated', variant: 'success' })
    await get().refreshDataset()
  },

  deleteAccount: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteAccount(userId, id)
    get().pushToast({ title: 'Account removed', variant: 'success' })
    await get().refreshDataset()
  },

  reconcileAccounts: async () => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.reconcileAccounts(userId)
    get().pushToast({ title: 'All account balances reconciled', variant: 'success' })
    await get().refreshDataset()
  },

  createCategory: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.createCategory(userId, input)
    get().pushToast({ title: `Category "${input.name}" added`, variant: 'success' })
    await get().refreshDataset()
  },

  deleteCategory: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteCategory(userId, id)
    get().pushToast({ title: 'Category deleted', variant: 'success' })
    await get().refreshDataset()
  },

  createPaymentMethod: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.createPaymentMethod(userId, input)
    get().pushToast({ title: `Payment method "${input.name}" added`, variant: 'success' })
    await get().refreshDataset()
  },

  togglePaymentMethod: async (id, is_active) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.togglePaymentMethod(userId, id, is_active)
    await get().refreshDataset()
  },

  updatePaymentMethodLink: async (id, linkedAccountId) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.updatePaymentMethodLink(userId, id, linkedAccountId)
    get().pushToast({ title: 'Payment method bank link updated', variant: 'success' })
    await get().refreshDataset()
  },

  createCreditCard: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.createCreditCard(userId, input)
    get().pushToast({ title: `Credit card "${input.card_nickname}" added`, variant: 'success' })
    await get().refreshDataset()
  },

  updateCreditCard: async (id, patch) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.updateCreditCard(userId, id, patch)
    get().pushToast({ title: 'Credit card updated', variant: 'success' })
    await get().refreshDataset()
  },

  deleteCreditCard: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteCreditCard(userId, id)
    get().pushToast({ title: 'Credit card removed', variant: 'success' })
    await get().refreshDataset()
  },

  repayCreditCard: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.repayCreditCard(userId, input)
    get().pushToast({ title: 'Credit card payment recorded', variant: 'success' })
    await get().refreshDataset()
  },

  recordBalanceAdjustment: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.recordBalanceAdjustment(userId, input)
    get().pushToast({ title: 'Account balance reconciled & adjusted', variant: 'success' })
    await get().refreshDataset()
  },

  saveMonthlyBudget: async (monthKey, input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.upsertMonthlyBudget(userId, monthKey, input)
    get().pushToast({ title: 'Monthly budget plan updated', variant: 'success' })
    await get().refreshDataset()
  },

  saveCategoryBudget: async (monthKey, categoryId, categoryName, limit) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.upsertCategoryBudget(userId, monthKey, categoryId, categoryName, limit)
    get().pushToast({ title: `Budget updated for ${categoryName}`, variant: 'success' })
    await get().refreshDataset()
  },

  deleteCategoryBudget: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteCategoryBudget(userId, id)
    get().pushToast({ title: 'Category budget removed', variant: 'success' })
    await get().refreshDataset()
  },

  createSavingsGoal: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.createSavingsGoal(userId, input)
    get().pushToast({ title: `Savings goal "${input.name}" created`, variant: 'success' })
    await get().refreshDataset()
  },

  deleteSavingsGoal: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteSavingsGoal(userId, id)
    get().pushToast({ title: 'Savings goal removed', variant: 'success' })
    await get().refreshDataset()
  },

  addSavingsContribution: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.addSavingsContribution(userId, input)
    get().pushToast({ title: 'Savings contribution recorded', variant: 'success' })
    await get().refreshDataset()
  },

  createRecurringPayment: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.createRecurringPayment(userId, input)
    get().pushToast({ title: `Recurring bill "${input.name}" scheduled`, variant: 'success' })
    await get().refreshDataset()
  },

  markRecurringPaid: async (bill, paidDate = getTodayIST()) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.markRecurringPaid(userId, bill, paidDate)
    get().pushToast({
      title: `${bill.name} marked paid`,
      description: bill.account_id ? 'Expense transaction logged automatically.' : undefined,
      variant: 'success',
    })
    await get().refreshDataset()
  },

  deleteRecurringPayment: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteRecurringPayment(userId, id)
    get().pushToast({ title: 'Recurring bill deleted', variant: 'success' })
    await get().refreshDataset()
  },

  markNotificationRead: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.markNotificationRead(userId, id)
    await get().refreshDataset()
  },

  markAllNotificationsRead: async () => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.markAllNotificationsRead(userId)
    await get().refreshDataset()
  },

  updateSpendingSettings: async (patch) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.updateSpendingSettings(userId, patch)
    get().pushToast({ title: 'Daily allowance settings updated', variant: 'success' })
    await get().refreshDataset()
  },

  markSpendingAlertRead: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.markSpendingAlertRead(userId, id)
    await get().refreshDataset()
  },

  dismissSpendingAlert: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.dismissSpendingAlert(userId, id)
    await get().refreshDataset()
  },

  createAccountReservation: async (input) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.createAccountReservation(userId, input)
    get().pushToast({ title: 'Account reservation added', variant: 'success' })
    await get().refreshDataset()
  },

  deleteAccountReservation: async (id) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.deleteAccountReservation(userId, id)
    get().pushToast({ title: 'Reservation removed', variant: 'success' })
    await get().refreshDataset()
  },

  restoreBackup: async (backup) => {
    const { userId } = get()
    if (!activeRepo || !userId) return
    await activeRepo.restoreDatasetBackup(userId, backup)
    get().pushToast({ title: 'Backup restored successfully', variant: 'success' })
    await get().refreshDataset()
  },
}))
