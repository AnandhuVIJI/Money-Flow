import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { computeCategoryBreakdown, computeMonthlySummary } from '@/lib/finance-engine'
import { formatDateDDMMYYYY, formatMonthLabel } from '@/lib/format'
import type { FinanceDataset, Transaction } from '@/types/finance'

function pdfINR(amount: number): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)
  return `Rs. ${formatted}`
}

export function exportTransactionsCSV(
  transactions: Transaction[],
  accountMap: Map<string, string>,
  filename = 'moneyflow-transactions.csv',
  creditCardMap?: Map<string, string>,
): void {
  const headers = [
    'Date (DD/MM/YYYY)',
    'Time',
    'Type',
    'Title',
    'Category',
    'Subcategory',
    'Payment Method',
    'Account',
    'To Account',
    'Amount (INR)',
    'Notes',
  ]

  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '')
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`
    }
    return s
  }

  const rows = transactions.map((t) => [
    formatDateDDMMYYYY(t.tx_date),
    t.tx_time.slice(0, 5),
    t.type.toUpperCase(),
    t.title,
    t.category_name,
    t.subcategory ?? '',
    t.payment_method_name ?? '',
    t.account_id
      ? (accountMap.get(t.account_id) ?? t.account_id)
      : t.credit_card_id
        ? (creditCardMap?.get(t.credit_card_id) ?? 'Credit Card')
        : '-',
    t.to_account_id
      ? (accountMap.get(t.to_account_id) ?? t.to_account_id)
      : t.type === 'cc_repayment' && t.credit_card_id
        ? (creditCardMap?.get(t.credit_card_id) ?? 'Credit Card')
        : '',
    Number(t.amount).toFixed(2),
    t.notes ?? '',
  ])

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function exportMonthlyReportPDF(
  dataset: FinanceDataset,
  monthKey: string,
): void {
  const summary = computeMonthlySummary(dataset, monthKey)
  const breakdown = computeCategoryBreakdown(dataset, monthKey)
  const accountMap = new Map(dataset.accounts.map((a) => [a.id, a.name]))
  const creditCardMap = new Map(
    (dataset.creditCards ?? []).map((c) => [c.id, `${c.card_nickname} (${c.bank_name})`]),
  )
  const monthTx = dataset.transactions
    .filter((t) => t.tx_date.startsWith(monthKey))
    .sort((a, b) => b.tx_date.localeCompare(a.tx_date))

  const doc = new jsPDF()
  doc.setFillColor(20, 44, 66)
  doc.rect(0, 0, 210, 32, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(18)
  doc.text('MoneyFlow Financial Statement', 14, 15)
  doc.setFontSize(10)
  doc.text(
    `${formatMonthLabel(monthKey)}  |  Account Holder: ${dataset.profile.full_name || 'User'}  |  Currency: INR`,
    14,
    24,
  )

  doc.setTextColor(20, 44, 66)
  doc.setFontSize(12)
  doc.text('Monthly Executive Summary', 14, 43)

  autoTable(doc, {
    startY: 47,
    head: [['Metric', 'Value']],
    body: [
      ['Total Account Balance', pdfINR(summary.totalBalance)],
      ['Monthly Income', pdfINR(summary.monthlyIncome)],
      ['Monthly Expenses', pdfINR(summary.monthlyExpenses)],
      ['Net Cash Flow', pdfINR(summary.netCashFlow)],
      ['Monthly Expense Budget', pdfINR(summary.monthlyExpenseBudget)],
      ['Remaining Monthly Budget', pdfINR(summary.remainingMonthlyBudget)],
      ['Actual Monthly Savings', pdfINR(summary.actualMonthlySavings)],
      ['Monthly Savings Target', pdfINR(summary.monthlySavingsTarget)],
      ['Average Daily Spending', pdfINR(Math.round(summary.averageDailySpending))],
    ],
    theme: 'striped',
    headStyles: { fillColor: [20, 44, 66] },
    styles: { fontSize: 9 },
  })

  const afterSummaryY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  doc.setFontSize(12)
  doc.text('Category-wise Expense Breakdown', 14, afterSummaryY)

  autoTable(doc, {
    startY: afterSummaryY + 4,
    head: [['Category', 'Transactions', 'Share', 'Amount']],
    body:
      breakdown.length > 0
        ? breakdown.map((b) => [
            b.category,
            String(b.count),
            `${b.percentage.toFixed(1)}%`,
            pdfINR(b.amount),
          ])
        : [['No expenses recorded for this period', '-', '-', 'Rs. 0']],
    theme: 'grid',
    headStyles: { fillColor: [22, 163, 74] },
    styles: { fontSize: 9 },
  })

  const afterCatY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  doc.setFontSize(12)
  doc.text(`Transactions (${monthTx.length})`, 14, afterCatY)

  autoTable(doc, {
    startY: afterCatY + 4,
    head: [['Date', 'Type', 'Title', 'Category', 'Account', 'Amount']],
    body:
      monthTx.length > 0
        ? monthTx.map((t) => [
            formatDateDDMMYYYY(t.tx_date),
            t.type.toUpperCase(),
            t.title,
            t.category_name,
            t.account_id
              ? (accountMap.get(t.account_id) ?? '-')
              : t.credit_card_id
                ? (creditCardMap.get(t.credit_card_id) ?? 'Credit Card')
                : '-',
            pdfINR(t.amount),
          ])
        : [['-', '-', 'No transactions in selected month', '-', '-', 'Rs. 0']],
    theme: 'striped',
    headStyles: { fillColor: [20, 44, 66] },
    styles: { fontSize: 8 },
  })

  doc.save(`MoneyFlow-Report-${monthKey}.pdf`)
}
