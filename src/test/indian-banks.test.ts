import { describe, expect, it } from 'vitest'
import { calculateDailyAllowanceSystem, createDefaultSpendingSettings } from '@/lib/daily-calculator'
import { createDemoSeedDataset } from '@/lib/demo-seed'
import {
  computeAccountPeriodSummary,
  computeMonthlySummary,
} from '@/lib/finance-engine'
import { INDIAN_BANK_DIRECTORY, isValidIFSC, maskAccountNumber } from '@/lib/indian-banks'
import { DemoFinanceRepository } from '@/services/finance-service'
import type { FinanceDataset } from '@/types/finance'

function makeCleanBankDataset(todayIST = '2026-12-17'): FinanceDataset {
  const seed = createDemoSeedDataset(todayIST)
  const userId = seed.profile.id
  return {
    ...seed,
    profile: {
      ...seed.profile,
      monthly_income_target: 50000,
      monthly_expense_budget: 25000,
      monthly_savings_target: 10000,
    },
    accounts: [],
    creditCards: [],
    balanceAdjustments: [],
    transactions: [],
    budgets: [],
    savingsGoals: [],
    savingsContributions: [],
    recurringPayments: [],
    accountReservations: [],
    spendingAlerts: [],
    dailySpendingSummaries: [],
    spendingSettings: {
      ...createDefaultSpendingSettings(userId),
      included_account_ids: [],
    },
  }
}

describe('Complete Indian Bank Account Management System (Scenarios 1-12)', () => {
  it('Scenario 1 & 2: Supports Indian bank directory, custom banks, and multiple accounts from the same bank', async () => {
    expect(INDIAN_BANK_DIRECTORY.length).toBeGreaterThanOrEqual(39)
    expect(maskAccountNumber('123456789012')).toBe('XXXX9012')
    expect(isValidIFSC('SBIN0000300')).toBe(true)
    expect(isValidIFSC('INVALID')).toBe(false)

    const seed = makeCleanBankDataset()
    const repo = new DemoFinanceRepository(seed)
    repo.resetDemo(seed)
    const uid = seed.profile.id

    const sbi = await repo.createAccount(uid, {
      name: 'SBI Salary Account',
      account_type: 'bank',
      account_subtype: 'salary',
      bank_id: 'bank-sbi',
      bank_name: 'State Bank of India (SBI)',
      ifsc_code: 'SBIN0000300',
      branch_name: 'MG Road',
      opening_balance: 20000,
      last_four: '1101',
      allow_overdraft: false,
      include_in_daily_calc: true,
      color: '#1D4ED8',
    })

    const hdfc1 = await repo.createAccount(uid, {
      name: 'HDFC Primary Savings',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_id: 'bank-hdfc',
      bank_name: 'HDFC Bank',
      opening_balance: 10000,
      last_four: '4821',
      allow_overdraft: false,
      include_in_daily_calc: true,
      color: '#004C8F',
    })

    const hdfc2 = await repo.createAccount(uid, {
      name: 'HDFC Joint Expenses',
      account_type: 'bank',
      account_subtype: 'joint',
      bank_id: 'bank-hdfc',
      bank_name: 'HDFC Bank',
      opening_balance: 5000,
      last_four: '7740',
      allow_overdraft: false,
      include_in_daily_calc: true,
      color: '#004C8F',
    })

    const customBank = await repo.createAccount(uid, {
      name: 'Gramin Cooperative Savings',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'Nanded Cooperative Bank',
      opening_balance: 3000,
      allow_overdraft: false,
      include_in_daily_calc: false,
      color: '#142C42',
    })

    const ds = await repo.fetchDataset()
    expect(ds.accounts).toHaveLength(4)
    expect(ds.accounts.filter((a) => a.bank_name === 'HDFC Bank')).toHaveLength(2)
    expect(customBank.bank_name).toBe('Nanded Cooperative Bank')
    expect(sbi.masked_account_number).toBe('XXXX1101')
    expect(hdfc1.current_balance + hdfc2.current_balance + sbi.current_balance).toBe(35000)
  })

  it('Scenario 3, 4 & 5: Updates balances accurately for account expenses, linked UPI payments, transfers, and overdraft blocking', async () => {
    const seed = makeCleanBankDataset('2026-12-17')
    const repo = new DemoFinanceRepository(seed)
    repo.resetDemo(seed)
    const uid = seed.profile.id

    const sbi = await repo.createAccount(uid, {
      name: 'SBI Salary',
      account_type: 'bank',
      account_subtype: 'salary',
      bank_name: 'State Bank of India (SBI)',
      opening_balance: 20000,
      allow_overdraft: false,
      include_in_daily_calc: true,
      color: '#1D4ED8',
    })

    const hdfc = await repo.createAccount(uid, {
      name: 'HDFC Savings',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'HDFC Bank',
      opening_balance: 15000,
      allow_overdraft: false,
      include_in_daily_calc: true,
      color: '#004C8F',
    })

    // Link PhonePe to HDFC Bank
    const phonePe = seed.paymentMethods.find((p) => p.name === 'PhonePe')!
    await repo.updatePaymentMethodLink(uid, phonePe.id, hdfc.id)

    // Expense 1: Direct SBI expense
    await repo.createTransaction(uid, {
      type: 'expense',
      amount: 500,
      title: 'HP Petrol Fuel',
      category_name: 'Fuel',
      tx_date: '2026-12-17',
      tx_time: '09:30',
      payment_method_name: 'Debit Card',
      account_id: sbi.id,
      idempotency_key: 'tx-fuel-1',
    })

    // Expense 2: PhonePe linked to HDFC -> deducts HDFC once (15000 - 1000 = 14000)
    await repo.createTransaction(uid, {
      type: 'expense',
      amount: 1000,
      title: 'BigBasket Shopping',
      category_name: 'Shopping',
      tx_date: '2026-12-17',
      tx_time: '11:00',
      payment_method_name: 'PhonePe',
      account_id: hdfc.id,
      idempotency_key: 'tx-shop-1',
    })

    // Transfer ₹5,000 from SBI (now 19500 -> 14500) to HDFC (now 14000 -> 19000)
    await repo.createTransaction(uid, {
      type: 'transfer',
      amount: 5000,
      title: 'Move funds to HDFC',
      category_name: 'Account Transfer',
      tx_date: '2026-12-17',
      tx_time: '12:00',
      payment_method_name: 'Bank Transfer',
      account_id: sbi.id,
      to_account_id: hdfc.id,
      idempotency_key: 'tx-tr-1',
    })

    // Overdraft guard: attempting to transfer ₹20,000 from SBI (avail 14500) fails
    await expect(
      repo.createTransaction(uid, {
        type: 'transfer',
        amount: 20000,
        title: 'Overdraft attempt',
        category_name: 'Account Transfer',
        tx_date: '2026-12-17',
        tx_time: '12:15',
        payment_method_name: 'Bank Transfer',
        account_id: sbi.id,
        to_account_id: hdfc.id,
        idempotency_key: 'tx-tr-fail',
      }),
    ).rejects.toThrow(/Insufficient balance/)

    const ds = await repo.fetchDataset()
    expect(ds.accounts.find((a) => a.id === sbi.id)?.current_balance).toBe(14500)
    expect(ds.accounts.find((a) => a.id === hdfc.id)?.current_balance).toBe(19000)

    // Transfer must NOT count as income or expense
    const monthly = computeMonthlySummary(ds, '2026-12')
    expect(monthly.monthlyExpenses).toBe(1500)
    expect(monthly.monthlyIncome).toBe(0)
  })

  it('Scenario 6 & 7: Integrates selected accounts into Daily Allowance and excludes credit card limits', async () => {
    const seed = makeCleanBankDataset('2026-12-17') // 15 remaining days
    const repo = new DemoFinanceRepository(seed)
    repo.resetDemo(seed)
    const uid = seed.profile.id

    const sbi = await repo.createAccount(uid, {
      name: 'SBI',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'State Bank of India (SBI)',
      opening_balance: 20000,
      include_in_daily_calc: true,
      allow_overdraft: false,
      color: '#1D4ED8',
    })
    const hdfc = await repo.createAccount(uid, {
      name: 'HDFC',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'HDFC Bank',
      opening_balance: 15000,
      include_in_daily_calc: true,
      allow_overdraft: false,
      color: '#004C8F',
    })
    const federal = await repo.createAccount(uid, {
      name: 'Federal Bank',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'Federal Bank',
      opening_balance: 8000,
      include_in_daily_calc: true,
      allow_overdraft: false,
      color: '#005691',
    })
    const cash = await repo.createAccount(uid, {
      name: 'Cash Wallet',
      account_type: 'cash',
      account_subtype: 'cash',
      bank_name: 'Cash Wallet',
      opening_balance: 2000,
      include_in_daily_calc: true,
      allow_overdraft: false,
      color: '#16A34A',
    })
    // Excluded FD account & high-limit Credit Card must NOT inflate available cash
    await repo.createAccount(uid, {
      name: 'Excluded FD',
      account_type: 'savings',
      account_subtype: 'fixed_deposit',
      bank_name: 'HDFC Bank',
      opening_balance: 100000,
      include_in_daily_calc: false,
      allow_overdraft: false,
      color: '#64748B',
    })
    await repo.createCreditCard(uid, {
      bank_name: 'ICICI Bank',
      card_nickname: 'Sapphiro',
      credit_limit: 250000,
      outstanding_balance: 0,
      billing_day: 15,
      due_day: 5,
      color: '#F37E20',
    })

    await repo.createRecurringPayment(uid, {
      name: 'Broadband + Electricity',
      category_name: 'Bills & Utilities',
      bill_type: 'Internet bills',
      amount: 5000,
      frequency: 'monthly',
      due_date: '2026-12-25',
      account_id: hdfc.id,
      auto_remind_days: 3,
    })

    const ds = await repo.fetchDataset()
    ds.spendingSettings.included_account_ids = [sbi.id, hdfc.id, federal.id, cash.id]
    const calc = calculateDailyAllowanceSystem(ds, '2026-12-17')

    expect(calc.currentSelectedBalance).toBe(45000) // 20k + 15k + 8k + 2k
    expect(calc.reservedBills).toBe(5000)
    expect(calc.protectedSavings).toBe(10000)
    expect(calc.safeSpendingBalance).toBe(30000)
    expect(calc.recommendedDailyExact).toBe(2000) // 30000 / 15 days
  })

  it('Scenario 8 & 9: Enforces Credit Card purchase & repayment accounting without double-counting', async () => {
    const seed = makeCleanBankDataset('2026-12-17')
    const repo = new DemoFinanceRepository(seed)
    repo.resetDemo(seed)
    const uid = seed.profile.id

    const hdfc = await repo.createAccount(uid, {
      name: 'HDFC Bank',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'HDFC Bank',
      opening_balance: 25000,
      include_in_daily_calc: true,
      allow_overdraft: false,
      color: '#004C8F',
    })

    const card = await repo.createCreditCard(uid, {
      bank_name: 'ICICI Bank',
      card_nickname: 'Amazon Pay ICICI',
      masked_card_number: 'XXXX7732',
      credit_limit: 100000,
      outstanding_balance: 0,
      billing_day: 15,
      due_day: 5,
      color: '#F37E20',
    })

    // 1. Purchase ₹3,000 on Credit Card -> counts as expense, bank remains ₹25,000, card due = ₹3,000
    await repo.createTransaction(uid, {
      type: 'expense',
      amount: 3000,
      title: 'Myntra Apparel',
      category_name: 'Shopping',
      tx_date: '2026-12-17',
      tx_time: '14:00',
      payment_method_name: 'Credit Card',
      account_id: null,
      credit_card_id: card.id,
      idempotency_key: 'cc-buy-1',
    })

    let ds = await repo.fetchDataset()
    expect(ds.accounts.find((a) => a.id === hdfc.id)?.current_balance).toBe(25000)
    expect(ds.creditCards.find((c) => c.id === card.id)?.outstanding_balance).toBe(3000)
    expect(computeMonthlySummary(ds, '2026-12').monthlyExpenses).toBe(3000)

    // 2. Pay ₹2,000 of card bill from HDFC Bank -> HDFC becomes ₹23,000, card due becomes ₹1,000, expenses STILL ₹3,000!
    await repo.repayCreditCard(uid, {
      credit_card_id: card.id,
      account_id: hdfc.id,
      amount: 2000,
      tx_date: '2026-12-18',
      idempotency_key: 'cc-pay-1',
    })

    ds = await repo.fetchDataset()
    expect(ds.accounts.find((a) => a.id === hdfc.id)?.current_balance).toBe(23000)
    expect(ds.creditCards.find((c) => c.id === card.id)?.outstanding_balance).toBe(1000)
    expect(computeMonthlySummary(ds, '2026-12').monthlyExpenses).toBe(3000)
  })

  it('Scenario 10: Reconciles account balance via audit log without silently mutating transactions', async () => {
    const seed = makeCleanBankDataset('2026-12-17')
    const repo = new DemoFinanceRepository(seed)
    repo.resetDemo(seed)
    const uid = seed.profile.id

    const sbi = await repo.createAccount(uid, {
      name: 'SBI Savings',
      account_type: 'bank',
      account_subtype: 'savings',
      bank_name: 'State Bank of India (SBI)',
      opening_balance: 10000,
      include_in_daily_calc: true,
      allow_overdraft: false,
      color: '#1D4ED8',
    })

    await repo.createTransaction(uid, {
      type: 'expense',
      amount: 400,
      title: 'Lunch',
      category_name: 'Food & Dining',
      tx_date: '2026-12-17',
      tx_time: '13:00',
      payment_method_name: 'UPI',
      account_id: sbi.id,
      idempotency_key: 'tx-rec-1',
    })

    // Calculated balance = 9600. User checks bank app and sees 9845 (₹245 interest credit).
    const adj = await repo.recordBalanceAdjustment(uid, {
      account_id: sbi.id,
      actual_balance: 9845,
      reason: 'Quarterly savings interest',
    })

    expect(adj.previous_balance).toBe(9600)
    expect(adj.actual_balance).toBe(9845)
    expect(adj.difference).toBe(245)

    const ds = await repo.fetchDataset()
    const updatedSbi = ds.accounts.find((a) => a.id === sbi.id)!
    expect(updatedSbi.current_balance).toBe(9845)
    expect(ds.transactions).toHaveLength(1) // Existing transactions untouched!

    const period = computeAccountPeriodSummary(
      updatedSbi,
      ds.transactions,
      ds.balanceAdjustments,
      ds.savingsContributions,
      '2026-12-01',
      '2026-12-31',
    )
    expect(period.openingBalance).toBe(10000)
    expect(period.expenses).toBe(400)
    expect(period.adjustments).toBe(245)
    expect(period.closingBalance).toBe(9845)
  })
})
