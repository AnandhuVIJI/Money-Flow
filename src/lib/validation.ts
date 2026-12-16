import { z } from 'zod'

export const transactionSchema = z
  .object({
    type: z.enum(['expense', 'income', 'transfer', 'cc_repayment']),
    amount: z.coerce
      .number()
      .positive('Amount must be greater than ₹0')
      .max(100_000_000, 'Amount exceeds limit'),
    title: z.string().trim().min(1, 'Description is required').max(120),
    category_name: z.string().trim().min(1, 'Category is required'),
    subcategory: z.string().trim().max(80).optional().nullable(),
    income_source: z.string().trim().max(80).optional().nullable(),
    tx_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid date is required'),
    tx_time: z.string().min(4, 'Valid time is required'),
    payment_method_name: z.string().trim().optional().nullable(),
    account_id: z.string().optional().nullable(),
    to_account_id: z.string().optional().nullable(),
    credit_card_id: z.string().optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'expense') {
      if (!val.account_id && !val.credit_card_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['account_id'],
          message: 'Select a payment account or credit card',
        })
      }
    } else if (val.type === 'income') {
      if (!val.account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['account_id'],
          message: 'Deposit account is required',
        })
      }
    } else if (val.type === 'transfer') {
      if (!val.account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['account_id'],
          message: 'Source account is required',
        })
      }
      if (!val.to_account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['to_account_id'],
          message: 'Destination account is required for transfers',
        })
      } else if (val.to_account_id === val.account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['to_account_id'],
          message: 'Source and destination accounts must be different',
        })
      }
    } else if (val.type === 'cc_repayment') {
      if (!val.account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['account_id'],
          message: 'Select bank account to pay from',
        })
      }
      if (!val.credit_card_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['credit_card_id'],
          message: 'Select credit card to repay',
        })
      }
    }
  })

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Account display name is required').max(60),
  account_type: z.enum([
    'cash',
    'bank',
    'upi_wallet',
    'credit_card',
    'debit_card',
    'savings',
  ]),
  account_subtype: z
    .enum([
      'savings',
      'current',
      'salary',
      'joint',
      'fixed_deposit',
      'recurring_deposit',
      'cash',
      'upi_wallet',
      'other',
    ])
    .default('savings'),
  bank_id: z.string().optional().nullable(),
  bank_name: z.string().trim().max(80).optional().nullable(),
  account_holder_name: z.string().trim().max(80).optional().nullable(),
  masked_account_number: z.string().trim().max(24).optional().nullable(),
  ifsc_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{4}0[A-Z0-9]{6})?$/, 'Invalid IFSC format (e.g. SBIN0001234)')
    .optional()
    .nullable(),
  branch_name: z.string().trim().max(80).optional().nullable(),
  allow_overdraft: z.boolean().default(false),
  include_in_daily_calc: z.boolean().default(true),
  opening_balance: z.coerce.number().finite(),
  institution: z.string().trim().max(60).optional().nullable(),
  last_four: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, 'Enter only last 4 digits (never enter full account/card number or CVV)')
    .optional()
    .nullable(),
  color: z.string().min(4),
})

export const creditCardSchema = z.object({
  bank_name: z.string().trim().min(1, 'Bank name is required').max(80),
  card_nickname: z.string().trim().min(1, 'Card nickname is required').max(60),
  masked_card_number: z
    .string()
    .trim()
    .regex(/^(\d{4}|X{4}[\sX]*\d{4})?$/, 'Enter only last 4 digits (never enter full card number or CVV)')
    .optional()
    .nullable(),
  credit_limit: z.coerce.number().positive('Credit limit must be positive'),
  outstanding_balance: z.coerce.number().min(0, 'Outstanding balance cannot be negative').default(0),
  billing_day: z.coerce.number().int().min(1).max(31).default(1),
  due_day: z.coerce.number().int().min(1).max(31).default(20),
  color: z.string().min(4).default('#7C3AED'),
})

export const balanceAdjustmentSchema = z.object({
  account_id: z.string().min(1),
  actual_balance: z.coerce.number().finite(),
  reason: z.string().trim().min(1, 'Reason is required').max(160),
})

export const savingsGoalSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required').max(80),
  category: z.string().trim().min(1, 'Category is required'),
  target_amount: z.coerce.number().positive('Target amount must be positive'),
  target_date: z.string().optional().nullable(),
  linked_account_id: z.string().optional().nullable(),
})

export const savingsContributionSchema = z.object({
  goal_id: z.string().min(1),
  amount: z.coerce.number().positive('Contribution must be greater than ₹0'),
  source_account_id: z.string().optional().nullable(),
  destination_account_id: z.string().optional().nullable(),
  contribution_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(250).optional().nullable(),
})

export const recurringPaymentSchema = z.object({
  name: z.string().trim().min(1, 'Bill name is required').max(80),
  category_name: z.string().trim().min(1),
  bill_type: z.string().trim().min(1),
  amount: z.coerce.number().positive('Amount must be positive'),
  frequency: z.enum(['weekly', 'monthly', 'quarterly', 'yearly']),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  account_id: z.string().optional().nullable(),
  payment_method_name: z.string().optional().nullable(),
  auto_remind_days: z.coerce.number().int().min(0).max(30).default(3),
  notes: z.string().trim().max(300).optional().nullable(),
})

export const budgetConfigSchema = z.object({
  monthly_income_plan: z.coerce.number().min(0),
  monthly_expense_limit: z.coerce.number().min(0),
  monthly_savings_target: z.coerce.number().min(0),
  daily_limit_override: z.coerce.number().min(0).optional().nullable(),
})

export type TransactionInput = z.infer<typeof transactionSchema>
export type AccountInput = z.infer<typeof accountSchema>
export type CreditCardInput = z.infer<typeof creditCardSchema>
export type BalanceAdjustmentInput = z.infer<typeof balanceAdjustmentSchema>
export type SavingsGoalInput = z.infer<typeof savingsGoalSchema>
export type SavingsContributionInput = z.infer<typeof savingsContributionSchema>
export type RecurringPaymentInput = z.infer<typeof recurringPaymentSchema>
export type BudgetConfigInput = z.infer<typeof budgetConfigSchema>
