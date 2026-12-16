import { useEffect } from 'react'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { AppShell } from '@/components/layout/AppShell'
import { TransactionModal } from '@/components/transactions/TransactionModal'
import { Button } from '@/components/ui/primitives'
import { Toaster } from '@/components/ui/toaster'
import { supabase } from '@/lib/supabase'
import { AccountsPage } from '@/pages/AccountsPage'
import { AnalyticsPage } from '@/pages/AnalyticsPage'
import { BillsPage } from '@/pages/BillsPage'
import { BudgetsPage } from '@/pages/BudgetsPage'
import { CalendarPage } from '@/pages/CalendarPage'
import { DailyAllowancePage } from '@/pages/DailyAllowancePage'
import { DashboardPage } from '@/pages/DashboardPage'
import { SavingsPage } from '@/pages/SavingsPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { TransactionsPage } from '@/pages/TransactionsPage'
import { useFinanceStore } from '@/store/useFinanceStore'

export function App() {
  const authStatus = useFinanceStore((s) => s.authStatus)
  const activeTab = useFinanceStore((s) => s.activeTab)
  const loading = useFinanceStore((s) => s.loading)
  const error = useFinanceStore((s) => s.error)
  const dataset = useFinanceStore((s) => s.dataset)
  const initializeSession = useFinanceStore((s) => s.initializeSession)
  const refreshDataset = useFinanceStore((s) => s.refreshDataset)
  const setActiveTab = useFinanceStore((s) => s.setActiveTab)
  const openTxModal = useFinanceStore((s) => s.openTxModal)

  useEffect(() => {
    void initializeSession()

    // Handle PWA Home Screen shortcut intents
    const params = new URLSearchParams(window.location.search)
    if (params.get('tab') === 'daily-allowance') {
      setActiveTab('daily-allowance')
    }
    if (params.get('action') === 'add-expense') {
      openTxModal('expense')
    }

    if (!supabase) return
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        activeRepoCleanup()
        return
      }
      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        void initializeSession()
      }
    })

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void initializeSession()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      listener.subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }

    function activeRepoCleanup() {
      void useFinanceStore.getState().signOut()
    }
  }, [initializeSession, setActiveTab, openTxModal])

  if (authStatus === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F6F8] dark:bg-[#0A111A]">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-3 border-[#142C42] border-t-transparent dark:border-emerald-500 dark:border-t-transparent" />
          <p className="mt-3 text-xs font-medium text-slate-500">Loading MoneyFlow...</p>
        </div>
      </div>
    )
  }

  if (authStatus === 'unauthenticated') {
    return (
      <>
        <AuthScreen />
        <Toaster />
      </>
    )
  }

  return (
    <>
      <AppShell>
        {loading && !dataset ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl bg-white dark:bg-slate-900"
              />
            ))}
          </div>
        ) : error && !dataset ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            <p className="font-semibold">Unable to load your financial records</p>
            <p className="mt-1 text-xs">{error}</p>
            <Button className="mt-4" size="sm" onClick={() => void refreshDataset()}>
              Retry Sync
            </Button>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && <DashboardPage />}
            {activeTab === 'daily-allowance' && <DailyAllowancePage />}
            {activeTab === 'transactions' && <TransactionsPage />}
            {activeTab === 'budgets' && <BudgetsPage />}
            {activeTab === 'savings' && <SavingsPage />}
            {activeTab === 'accounts' && <AccountsPage />}
            {activeTab === 'bills' && <BillsPage />}
            {activeTab === 'analytics' && <AnalyticsPage />}
            {activeTab === 'calendar' && <CalendarPage />}
            {activeTab === 'settings' && <SettingsPage />}
          </>
        )}
      </AppShell>
      <TransactionModal />
      <Toaster />
    </>
  )
}

export default App
