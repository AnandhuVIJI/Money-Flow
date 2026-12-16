import { describe, expect, it } from 'vitest'
import {
  calculateDailyAllowanceSystem,
  createDefaultSpendingSettings,
  mergeDeduplicatedAlerts,
} from '@/lib/daily-calculator'
import { createDemoSeedDataset } from '@/lib/demo-seed'
import { DemoFinanceRepository } from '@/services/finance-service'
import type { FinanceDataset } from '@/types/finance'

function makeCleanDataset(todayIST = '2026-12-17'): FinanceDataset {
  const seed = createDemoSeedDataset(todayIST)
  const userId = seed.profile.id
  return {
    ...seed,
    profile: {
      ...seed.profile,
      monthly_income_target: 30000,
      monthly_expense_budget: 15000,
      monthly_savings_target: 5000,
    },
    accounts: [
      {
        id: 'acc-main',
        user_id: userId,
        name: 'Main Bank Account',
        account_type: 'bank',
        opening_balance: 18000,
        current_balance: 18000,
        color: '#142C42',
        is_archived: false,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ],
    transactions: [],
    budgets: [],
    savingsGoals: [],
    savingsContributions: [],
    recurringPayments: [
      {
        id: 'bill-1',
        user_id: userId,
        name: 'Internet Bill',
        category_name: 'Mobile & Internet',
        bill_type: 'Internet bills',
        amount: 2000,
        frequency: 'monthly',
        due_date: '2026-12-25',
        status: 'pending',
        account_id: 'acc-main',
        auto_remind_days: 3,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ],
    accountReservations: [],
    spendingAlerts: [],
    dailySpendingSummaries: [],
    spendingSettings: {
      ...createDefaultSpendingSettings(userId),
      included_account_ids: ['acc-main'],
    },
  }
}

describe('Smart Daily Spending Calculator & Account Balance Alert Scenarios', () => {
  it('Scenario 1: Balance ₹18,000, bills ₹2,000, savings ₹5,000, 15 days remaining => ₹733.33/day', () => {
    // Dec 17..31 inclusive = 15 remaining days
    const ds = makeCleanDataset('2026-12-17')
    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')

    expect(res.remainingDays).toBe(15)
    expect(res.currentSelectedBalance).toBe(18000)
    expect(res.reservedBills).toBe(2000)
    expect(res.protectedSavings).toBe(5000)
    expect(res.safeSpendingBalance).toBe(11000)
    expect(res.recommendedDailyExact).toBe(733.33)
    expect(res.recommendedDailyRounded).toBe(733)
  })

  it('Scenario 2: Daily limit ₹733, spending ₹250 => remaining allowance ₹483 (green zone)', () => {
    const ds = makeCleanDataset('2026-12-17')
    // Spend ₹250 today -> current_balance is now ₹17,750 (not double-counted!)
    ds.accounts[0].current_balance = 17750
    ds.transactions.push({
      id: 'tx-1',
      user_id: ds.profile.id,
      type: 'expense',
      amount: 250,
      title: 'Lunch',
      category_name: 'Food & Dining',
      tx_date: '2026-12-17',
      tx_time: '13:00:00',
      account_id: 'acc-main',
      created_at: '2026-12-17T13:00:00Z',
      updated_at: '2026-12-17T13:00:00Z',
    })

    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(res.dailySpendingLimit).toBe(733)
    expect(res.spentToday).toBe(250)
    expect(res.remainingDailyAllowance).toBe(483)
    expect(res.zoneStatus).toBe('green')
  })

  it('Scenario 3: Daily limit ₹733, spending ₹800 => overspending ₹67 (red zone & alert)', () => {
    const ds = makeCleanDataset('2026-12-17')
    ds.accounts[0].current_balance = 17200
    ds.transactions.push({
      id: 'tx-2',
      user_id: ds.profile.id,
      type: 'expense',
      amount: 800,
      title: 'Grocery Haul',
      category_name: 'Groceries',
      tx_date: '2026-12-17',
      tx_time: '16:00:00',
      account_id: 'acc-main',
      created_at: '2026-12-17T16:00:00Z',
      updated_at: '2026-12-17T16:00:00Z',
    })

    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(res.dailySpendingLimit).toBe(733)
    expect(res.spentToday).toBe(800)
    expect(res.overspentAmount).toBe(67)
    expect(res.zoneStatus).toBe('red')
    expect(res.alertCandidates.some((a) => a.alert_type === 'exceeded')).toBe(true)
  })

  it('Scenario 4: Available spending balance is ₹0 or negative => daily allowance ₹0 with warning', () => {
    const ds = makeCleanDataset('2026-12-17')
    ds.accounts[0].current_balance = 4000 // less than bills (2000) + savings (5000)

    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(res.safeSpendingBalance).toBe(0)
    expect(res.recommendedDailyExact).toBe(0)
    expect(res.dailySpendingLimit).toBe(0)
    expect(res.isInsufficientBalance).toBe(true)
    expect(res.alertCandidates.some((a) => a.alert_type === 'low_balance')).toBe(true)
  })

  it('Scenario 5: Two bank accounts and one cash wallet combine accurately', () => {
    const ds = makeCleanDataset('2026-12-17')
    ds.accounts = [
      { ...ds.accounts[0], id: 'bank-1', name: 'Main Bank', current_balance: 10000 },
      { ...ds.accounts[0], id: 'bank-2', name: 'Secondary Bank', current_balance: 6000 },
      { ...ds.accounts[0], id: 'cash-1', name: 'Cash Wallet', account_type: 'cash', current_balance: 2000 },
    ]
    ds.spendingSettings.included_account_ids = ['bank-1', 'bank-2', 'cash-1']

    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(res.currentSelectedBalance).toBe(18000)
    expect(res.recommendedDailyExact).toBe(733.33)
  })

  it('Scenario 6: Transfer ₹2,000 between personal accounts does not count as an expense', () => {
    const ds = makeCleanDataset('2026-12-17')
    ds.accounts = [
      { ...ds.accounts[0], id: 'bank-1', name: 'Main Bank', current_balance: 16000 },
      { ...ds.accounts[0], id: 'cash-1', name: 'Cash Wallet', account_type: 'cash', current_balance: 2000 },
    ]
    ds.spendingSettings.included_account_ids = ['bank-1', 'cash-1']
    ds.transactions.push({
      id: 'tx-xfer',
      user_id: ds.profile.id,
      type: 'transfer',
      amount: 2000,
      title: 'ATM Cash Withdrawal',
      category_name: 'Account Transfer',
      tx_date: '2026-12-17',
      tx_time: '11:00:00',
      account_id: 'bank-1',
      to_account_id: 'cash-1',
      created_at: '2026-12-17T11:00:00Z',
      updated_at: '2026-12-17T11:00:00Z',
    })

    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(res.spentToday).toBe(0)
    expect(res.currentMonthlyExpenses).toBe(0)
    expect(res.currentSelectedBalance).toBe(18000)
    expect(res.recommendedDailyExact).toBe(733.33)
  })

  it('Scenario 7: Already-paid upcoming bill is not reserved again', async () => {
    localStorage.clear()
    const ds = makeCleanDataset('2026-12-17')
    const repo = new DemoFinanceRepository(ds)
    const before = await repo.fetchDataset()
    expect(calculateDailyAllowanceSystem(before, '2026-12-17').reservedBills).toBe(2000)

    // Pay the bill -> deducts ₹2,000 from bank balance and advances due_date to Jan 2027
    await repo.markRecurringPaid(ds.profile.id, before.recurringPayments[0], '2026-12-17')
    const after = await repo.fetchDataset()
    const afterCalc = calculateDailyAllowanceSystem(after, '2026-12-17')
    expect(afterCalc.reservedBills).toBe(0)
  })

  it('Scenario 8: Changing savings target or account balance recalculates daily allowance', () => {
    const ds = makeCleanDataset('2026-12-17')
    const initial = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(initial.recommendedDailyExact).toBe(733.33)

    // Increase savings target from ₹5,000 to ₹8,000 -> available drops to ₹8,000 -> 8000/15 = ₹533.33
    ds.profile.monthly_savings_target = 8000
    const updatedSavings = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(updatedSavings.recommendedDailyExact).toBe(533.33)

    // Increase balance to ₹23,000 -> available = 23000 - 2000 - 8000 = ₹13,000 -> 13000/15 = ₹866.67
    ds.accounts[0].current_balance = 23000
    const updatedBalance = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(updatedBalance.recommendedDailyExact).toBe(866.67)
  })

  it('prevents duplicate spending alerts on the same date and handles leap year Feb 29', () => {
    const ds = makeCleanDataset('2024-02-15') // 2024 is a leap year (29 days in Feb -> 15..29 = 15 days)
    ds.recurringPayments = []
    const calcLeap = calculateDailyAllowanceSystem(ds, '2024-02-15')
    expect(calcLeap.daysInMonth).toBe(29)
    expect(calcLeap.remainingDays).toBe(15)

    // Alert deduplication
    const first = mergeDeduplicatedAlerts([], [
      {
        alert_date: '2026-12-17',
        alert_type: 'pct_75',
        severity: 'warning',
        title: '75% used',
        message: 'Test',
        metric_value: 75,
      },
    ], ds.profile.id)

    const second = mergeDeduplicatedAlerts(first, [
      {
        alert_date: '2026-12-17',
        alert_type: 'pct_75',
        severity: 'warning',
        title: '75% used',
        message: 'Duplicate should be ignored',
        metric_value: 78,
      },
    ], ds.profile.id)

    expect(second).toHaveLength(1)
  })

  it('computes Monthly Spending Forecast accurately', () => {
    const ds = makeCleanDataset('2026-12-17')
    // Elapsed days on Dec 17 = 17. Total spent so far = ₹6,800 => avg daily = ₹400
    ds.transactions.push({
      id: 'tx-hist',
      user_id: ds.profile.id,
      type: 'expense',
      amount: 6800,
      title: 'Earlier Dec Expenses',
      category_name: 'Groceries',
      tx_date: '2026-12-10',
      tx_time: '10:00:00',
      account_id: 'acc-main',
      created_at: '2026-12-10T10:00:00Z',
      updated_at: '2026-12-10T10:00:00Z',
    })

    const res = calculateDailyAllowanceSystem(ds, '2026-12-17')
    expect(res.forecast.averageDailySpending).toBe(400)
    expect(res.forecast.projectedRemainingSpending).toBe(6000) // 400 * 15
    expect(res.forecast.estimatedMonthEndExpenses).toBe(12800) // 6800 + 6000
    expect(res.forecast.estimatedMonthEndBalance).toBe(12000) // 18000 - 6000
  })
})
