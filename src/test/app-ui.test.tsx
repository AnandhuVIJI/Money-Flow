import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import App from '@/App'

beforeAll(() => {
  // Mock ResizeObserver for Recharts ResponsiveContainer in jsdom
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

describe('MoneyFlow App UI Integration', () => {
  it('renders auth screen, enters demo workspace, displays dashboard metrics, and adds an expense', async () => {
    localStorage.clear()
    render(<App />)

    // Auth screen visible with Demo Workspace button
    const demoBtn = await screen.findByRole('button', {
      name: /Explore Demo Workspace/i,
    })
    fireEvent.click(demoBtn)

    // Dashboard loads with MoneyFlow KPIs & MY DAILY ALLOWANCE
    await waitFor(() => {
      expect(screen.getByText('MY DAILY ALLOWANCE')).toBeInTheDocument()
      expect(screen.getByText('Total Balance')).toBeInTheDocument()
    })

    // Navigate to Daily Allowance page and verify Balance-Based Calculator renders
    fireEvent.click(screen.getByRole('button', { name: /Daily Allowance/i }))
    await waitFor(() => {
      expect(screen.getByText('Balance-Based Daily Calculator')).toBeInTheDocument()
      expect(screen.getByText('Account-Wise Balance Monitoring')).toBeInTheDocument()
      expect(screen.getByText('Monthly Spending Forecast')).toBeInTheDocument()
    })

    // Navigate back to Dashboard and add an expense
    fireEvent.click(screen.getByRole('button', { name: /^Dashboard$/i }))
    await waitFor(() => {
      expect(screen.getByText('MY DAILY ALLOWANCE')).toBeInTheDocument()
    })

    // Open Add Expense modal
    const addExpenseBtn = screen.getByRole('button', { name: /Add Expense/i })
    fireEvent.click(addExpenseBtn)

    const amountInput = await screen.findByLabelText(/Amount \(₹\)/i)
    const titleInput = screen.getByLabelText(/Transaction Name/i)
    fireEvent.change(amountInput, { target: { value: '150' } })
    fireEvent.change(titleInput, { target: { value: 'Chai & Samosa' } })

    const saveBtn = screen.getByRole('button', { name: /Save Expense/i })
    fireEvent.click(saveBtn)

    await waitFor(() => {
      expect(screen.getByText('Chai & Samosa')).toBeInTheDocument()
    })
  })
})
