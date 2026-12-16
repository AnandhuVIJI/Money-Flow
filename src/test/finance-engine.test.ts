import { describe, expect, it } from 'vitest'
import { createDemoSeedDataset } from '@/lib/demo-seed'
import {
  computeCategoryBreakdown,
  computeMonthlySummary,
  generateSmartInsights,
  getDailyAlertLevel,
  reconcileAccountBalances,
} from '@/lib/finance-engine'
import { formatDateDDMMYYYY, formatINR } from '@/lib/format'

describe('MoneyFlow Formatting & Financial Engine', () => {
  it('formats INR with Indian numbering system and dates in DD/MM/YYYY', () => {
    expect(formatINR(125450)).toBe('₹1,25,450')
    expect(formatDateDDMMYYYY('2026-12-16')).toBe('16/12/2026')
  })

  it('computes daily alert levels accurately', () => {
    expect(getDailyAlertLevel(50)).toBe('normal')
    expect(getDailyAlertLevel(74.9)).toBe('normal')
    expect(getDailyAlertLevel(75)).toBe('approaching')
    expect(getDailyAlertLevel(100)).toBe('reached')
    expect(getDailyAlertLevel(101)).toBe('exceeded')
  })

  it('excludes transfers from monthly income and expenses while updating account balances', () => {
    const seed = createDemoSeedDataset('2026-12-16')
    const summary = computeMonthlySummary(seed, '2026-12', '2026-12-16')

    // Income in Dec: 65000 salary + 6000 freelance = 71000 (transfer of 2000 excluded!)
    expect(summary.monthlyIncome).toBe(71000)
    expect(summary.additionalIncome).toBe(6000)

    // Expenses in Dec: 14500 + 2950 + 1850 + 1450 + 2450 + 1620 + 180 + 120 = 25120
    expect(summary.monthlyExpenses).toBe(25120)
    expect(summary.netCashFlow).toBe(71000 - 25120)

    // Total Balance = sum of reconciled account balances
    const manualSum = seed.accounts.reduce((s, a) => s + a.current_balance, 0)
    expect(summary.totalBalance).toBe(manualSum)
  })

  it('calculates smart daily allowance as remaining budget before today divided by remaining days', () => {
    const seed = createDemoSeedDataset('2026-12-16')
    // Monthly budget = 35000, spent before Dec 16 = 25120 - 300 = 24820
    // Remaining budget start of Dec 16 = 10180; remaining days Dec 16..31 inclusive = 16
    const summary = computeMonthlySummary(seed, '2026-12', '2026-12-16')
    expect(summary.remainingDays).toBe(16)
    expect(summary.todaySpent).toBe(300)
    expect(Math.round(summary.recommendedDailyAllowance)).toBe(Math.round(10180 / 16))
  })

  it('respects rollover_unused_daily = false vs true in manual mode', () => {
    const seed = createDemoSeedDataset('2026-12-16')
    seed.profile.daily_target_mode = 'manual'
    seed.profile.daily_spending_target = 2000
    seed.profile.rollover_unused_daily = false

    const noRollover = computeMonthlySummary(seed, '2026-12', '2026-12-16')
    expect(noRollover.effectiveDailyTarget).toBe(2000)

    seed.profile.rollover_unused_daily = true
    // On Dec 15 (yesterday), Shopping spent was 1620, so unused = 2000 - 1620 = 380
    const withRollover = computeMonthlySummary(seed, '2026-12', '2026-12-16')
    expect(withRollover.effectiveDailyTarget).toBe(2380)
  })

  it('does not assume unspent income equals actual savings', () => {
    const seed = createDemoSeedDataset('2026-12-16')
    const summary = computeMonthlySummary(seed, '2026-12', '2026-12-16')
    // Recorded Dec savings contributions = 8000 + 4500 = 12500 (not netCashFlow 45880!)
    expect(summary.actualMonthlySavings).toBe(12500)
    expect(summary.actualMonthlySavings).not.toBe(summary.netCashFlow)
  })

  it('reconciles accounts and generates data-backed smart insights', () => {
    const seed = createDemoSeedDataset('2026-12-16')
    const reconciled = reconcileAccountBalances(
      seed.accounts,
      seed.transactions,
      seed.savingsContributions,
    )
    expect(reconciled.length).toBe(seed.accounts.length)

    const breakdown = computeCategoryBreakdown(seed, '2026-12')
    expect(breakdown[0].category).toBe('Rent')

    const insights = generateSmartInsights(seed, '2026-12', '2026-12-16')
    expect(insights.length).toBeGreaterThanOrEqual(3)
  })
})
