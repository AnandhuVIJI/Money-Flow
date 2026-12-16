import { useState, type ReactNode } from 'react'
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gauge,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  Settings,
  Smartphone,
  Sun,
  Target,
  WifiOff,
  X,
} from 'lucide-react'
import { InstallAppModal } from '@/components/pwa/InstallAppModal'
import { Badge, Button } from '@/components/ui/primitives'
import { formatMonthLabel, formatShortMonthLabel, shiftMonthKey } from '@/lib/format'
import { usePwaStatus } from '@/lib/pwa'
import { cn } from '@/lib/utils'
import { type NavTab, useFinanceStore } from '@/store/useFinanceStore'

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'daily-allowance', label: 'Daily Allowance', icon: Gauge },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'budgets', label: 'Budgets', icon: Target },
  { id: 'savings', label: 'Savings Goals', icon: PiggyBank },
  { id: 'accounts', label: 'Bank Accounts', icon: Landmark },
  { id: 'bills', label: 'Bills & Subs', icon: Receipt },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export function AppShell({ children }: { children: ReactNode }) {
  const activeTab = useFinanceStore((s) => s.activeTab)
  const setActiveTab = useFinanceStore((s) => s.setActiveTab)
  const selectedMonth = useFinanceStore((s) => s.selectedMonth)
  const setSelectedMonth = useFinanceStore((s) => s.setSelectedMonth)
  const theme = useFinanceStore((s) => s.theme)
  const setTheme = useFinanceStore((s) => s.setTheme)
  const authMode = useFinanceStore((s) => s.authMode)
  const dataset = useFinanceStore((s) => s.dataset)
  const openTxModal = useFinanceStore((s) => s.openTxModal)
  const signOut = useFinanceStore((s) => s.signOut)
  const markNotificationRead = useFinanceStore((s) => s.markNotificationRead)
  const markAllNotificationsRead = useFinanceStore((s) => s.markAllNotificationsRead)
  const markSpendingAlertRead = useFinanceStore((s) => s.markSpendingAlertRead)

  const [notifOpen, setNotifOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [installModalOpen, setInstallModalOpen] = useState(false)
  const [iosBannerDismissed, setIosBannerDismissed] = useState(false)
  const { isOnline, isStandalone, isIOS, canNativeInstall } = usePwaStatus()

  const activeAlerts = (dataset?.spendingAlerts ?? []).filter((a) => !a.is_dismissed)
  const unreadCount =
    (dataset?.notifications ?? []).filter((n) => !n.is_read).length +
    activeAlerts.filter((a) => !a.is_read).length
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0]

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches)

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-slate-900 dark:bg-[#0A111A] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-[#111B27] lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#142C42] text-white dark:bg-[#16A34A]">
            <IndianRupee className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-base font-bold tracking-tight text-[#142C42] dark:text-white">
              MoneyFlow
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              INR Wealth Ledger
            </p>
          </div>
        </div>

        <div className="px-4 pb-3">
          <Button
            variant="accent"
            className="w-full justify-center"
            onClick={() => openTxModal('expense')}
          >
            <Plus className="h-4 w-4" />
            Add Transaction
          </Button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-[#142C42] text-white shadow-xs dark:bg-emerald-600'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="border-t border-slate-100 p-4 space-y-3 dark:border-slate-800">
          {!isStandalone && (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center"
              onClick={() => setInstallModalOpen(true)}
            >
              <Smartphone className="h-3.5 w-3.5 text-[#16A34A]" />
              Install on iPhone / App
            </Button>
          )}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {dataset?.profile.full_name || 'MoneyFlow User'}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <Badge variant={authMode === 'supabase' ? 'success' : 'navy'}>
                  {authMode === 'supabase' ? 'Supabase Cloud' : 'Demo Mode'}
                </Badge>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              title="Sign out"
              onClick={() => void signOut()}
            >
              <LogOut className="h-4 w-4 text-slate-500" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-h-screen flex-col pb-24 lg:pl-64 lg:pb-0">
        {/* Top Bar */}
        <header className="safe-pt sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#111B27]/90 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#142C42] text-white lg:hidden">
              <IndianRupee className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-sm font-bold text-slate-900 dark:text-white sm:text-lg">
                {activeNavMeta.label}
              </h1>
              {authMode === 'demo' && (
                <p className="hidden truncate text-[11px] text-amber-600 dark:text-amber-400 sm:block">
                  Demo Mode · Connect Supabase in .env for cloud PostgreSQL persistence
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {!isOnline && (
              <Badge variant="warning" className="gap-1">
                <WifiOff className="h-3 w-3" />
                <span className="hidden sm:inline">Offline</span>
              </Badge>
            )}
            {/* Month Picker */}
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-0.5 py-0.5 dark:border-slate-700 dark:bg-slate-900 sm:px-1 sm:py-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, -1))}
                className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-1 text-center text-[11px] font-semibold text-slate-800 dark:text-slate-200 sm:hidden">
                {formatShortMonthLabel(selectedMonth)}
              </span>
              <span className="hidden min-w-[116px] text-center text-xs font-semibold text-slate-800 dark:text-slate-200 sm:inline-block">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setSelectedMonth(shiftMonthKey(selectedMonth, 1))}
                className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Theme Toggle */}
            <Button
              variant="outline"
              size="icon"
              aria-label="Toggle color theme"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </Button>

            {/* Notifications */}
            <div className="relative">
              <Button
                variant="outline"
                size="icon"
                aria-label="Notifications"
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold">Alerts & Reminders</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="text-[11px] font-medium text-[#16A34A] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {activeAlerts.map((al) => (
                      <button
                        key={al.id}
                        type="button"
                        onClick={() => {
                          void markSpendingAlertRead(al.id)
                          setActiveTab('daily-allowance')
                          setNotifOpen(false)
                        }}
                        className={cn(
                          'w-full rounded-xl p-2.5 text-left text-xs transition-colors',
                          al.is_read
                            ? 'bg-slate-50/60 text-slate-500 dark:bg-slate-800/40'
                            : al.severity === 'danger'
                              ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100'
                              : 'bg-orange-50 text-orange-900 dark:bg-orange-950/40 dark:text-orange-100',
                        )}
                      >
                        <p className="font-semibold">{al.title}</p>
                        <p className="mt-0.5 text-[11px] opacity-85">{al.message}</p>
                      </button>
                    ))}
                    {(dataset?.notifications ?? []).length === 0 && activeAlerts.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">All caught up!</p>
                    ) : (
                      (dataset?.notifications ?? []).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            void markNotificationRead(n.id)
                            if (n.action_url) {
                              setActiveTab(n.action_url as NavTab)
                              setNotifOpen(false)
                            }
                          }}
                          className={cn(
                            'w-full rounded-xl p-2.5 text-left text-xs transition-colors',
                            n.is_read
                              ? 'bg-slate-50/60 text-slate-500 dark:bg-slate-800/40'
                              : 'bg-emerald-50/60 text-slate-900 dark:bg-emerald-950/30 dark:text-slate-100',
                          )}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-[11px] opacity-80">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="accent"
              size="sm"
              className="hidden sm:inline-flex lg:hidden"
              onClick={() => openTxModal('expense')}
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
        </header>

        {/* Subtle iPhone / Mobile Install Banner */}
        {!isStandalone && !iosBannerDismissed && (isIOS || canNativeInstall) && (
          <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200 sm:mx-6 lg:hidden">
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="flex flex-1 items-center gap-2 text-left font-medium cursor-pointer"
            >
              <Smartphone className="h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>Install MoneyFlow on your Home Screen like a native app</span>
            </button>
            <button
              type="button"
              aria-label="Dismiss install banner"
              onClick={() => setIosBannerDismissed(true)}
              className="rounded-lg p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="safe-pb fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#111B27]/95 lg:hidden">
        {(
          [
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'transactions', label: 'History', icon: ArrowLeftRight },
          ] as const
        ).map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={cn(
                'flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium',
                active ? 'text-[#142C42] dark:text-emerald-400' : 'text-slate-400',
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          )
        })}

        <button
          type="button"
          aria-label="Add Transaction"
          onClick={() => openTxModal('expense')}
          className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-lg ring-4 ring-[#F5F6F8] dark:ring-[#0A111A]"
        >
          <Plus className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('budgets')}
          className={cn(
            'flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium',
            activeTab === 'budgets' ? 'text-[#142C42] dark:text-emerald-400' : 'text-slate-400',
          )}
        >
          <Target className="h-5 w-5" />
          <span>Budgets</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium text-slate-400"
        >
          <Menu className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-950/50 lg:hidden">
          <div className="fixed inset-0" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-full rounded-t-3xl bg-white p-5 dark:bg-[#111B27]">
            <div className="flex items-center justify-between pb-3">
              <span className="font-display text-base font-bold">All MoneyFlow Modules</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id)
                      setMobileMenuOpen(false)
                    }}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-medium',
                      activeTab === item.id
                        ? 'border-[#142C42] bg-[#142C42]/5 text-[#142C42] dark:border-emerald-500 dark:text-emerald-400'
                        : 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2">
              <span className="text-xs text-slate-500">{dataset?.profile.email}</span>
              <div className="flex items-center gap-2">
                {!isStandalone && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      setInstallModalOpen(true)
                    }}
                  >
                    <Smartphone className="h-3.5 w-3.5 text-[#16A34A]" />
                    Install App
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => void signOut()}>
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      <InstallAppModal open={installModalOpen} onClose={() => setInstallModalOpen(false)} />
    </div>
  )
}
