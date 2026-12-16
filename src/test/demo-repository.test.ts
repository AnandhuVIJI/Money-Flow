import { describe, expect, it } from 'vitest'
import { createDemoSeedDataset } from '@/lib/demo-seed'
import { DemoFinanceRepository } from '@/services/finance-service'

describe('DemoFinanceRepository CRUD & Balance Integrity', () => {
  it('adds, edits, and deletes transactions while keeping account balances exact and preventing duplicates', async () => {
    localStorage.clear()
    const seed = createDemoSeedDataset('2026-12-16')
    const repo = new DemoFinanceRepository(seed)
    const userId = seed.profile.id

    const initialDataset = await repo.fetchDataset()
    const cashAccBefore = initialDataset.accounts.find((a) => a.id === 'acc-cash')!.current_balance

    // Create expense with idempotency key
    const created = await repo.createTransaction(userId, {
      type: 'expense',
      amount: 250,
      title: 'Evening Snacks',
      category_name: 'Food & Dining',
      tx_date: '2026-12-16',
      tx_time: '17:00',
      payment_method_name: 'Cash',
      account_id: 'acc-cash',
      idempotency_key: 'idem-key-001',
    })

    // Duplicate submission with same idempotency_key must not deduct twice
    await repo.createTransaction(userId, {
      type: 'expense',
      amount: 250,
      title: 'Evening Snacks',
      category_name: 'Food & Dining',
      tx_date: '2026-12-16',
      tx_time: '17:00',
      payment_method_name: 'Cash',
      account_id: 'acc-cash',
      idempotency_key: 'idem-key-001',
    })

    let ds = await repo.fetchDataset()
    expect(ds.accounts.find((a) => a.id === 'acc-cash')!.current_balance).toBe(cashAccBefore - 250)

    // Edit expense from 250 to 400
    await repo.updateTransaction(userId, created.id, {
      type: 'expense',
      amount: 400,
      title: 'Evening Snacks Updated',
      category_name: 'Food & Dining',
      tx_date: '2026-12-16',
      tx_time: '17:00',
      payment_method_name: 'Cash',
      account_id: 'acc-cash',
    })

    ds = await repo.fetchDataset()
    expect(ds.accounts.find((a) => a.id === 'acc-cash')!.current_balance).toBe(cashAccBefore - 400)

    // Delete expense -> balance restored to exact starting value
    await repo.deleteTransaction(userId, created.id)
    ds = await repo.fetchDataset()
    expect(ds.accounts.find((a) => a.id === 'acc-cash')!.current_balance).toBe(cashAccBefore)
  })

  it('handles account-to-account transfers without altering total net balance', async () => {
    localStorage.clear()
    const seed = createDemoSeedDataset('2026-12-16')
    const repo = new DemoFinanceRepository(seed)
    const userId = seed.profile.id

    const before = await repo.fetchDataset()
    const totalBefore = before.accounts.reduce((s, a) => s + a.current_balance, 0)

    await repo.createTransaction(userId, {
      type: 'transfer',
      amount: 5000,
      title: 'Move to Savings Vault',
      category_name: 'Account Transfer',
      tx_date: '2026-12-16',
      tx_time: '12:00',
      account_id: 'acc-hdfc',
      to_account_id: 'acc-sbi-sav',
      idempotency_key: 'idem-transfer-1',
    })

    const after = await repo.fetchDataset()
    const totalAfter = after.accounts.reduce((s, a) => s + a.current_balance, 0)
    expect(totalAfter).toBe(totalBefore)
  })
})
