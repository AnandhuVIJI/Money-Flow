import type {
  AccountType,
  IncomeSource,
  PaymentMethodType,
  SavingsGoalCategory,
} from '@/types/finance'

export const DEFAULT_EXPENSE_CATEGORIES: Array<{
  name: string
  icon: string
  color: string
  subcategories: string[]
}> = [
  { name: 'Food & Dining', icon: 'utensils', color: '#EA580C', subcategories: ['Breakfast', 'Lunch', 'Dinner', 'Coffee & Snacks', 'Food Delivery'] },
  { name: 'Groceries', icon: 'shopping-basket', color: '#16A34A', subcategories: ['Vegetables & Fruits', 'Dairy', 'Staples', 'Supermarket'] },
  { name: 'Transportation', icon: 'bus', color: '#2563EB', subcategories: ['Metro', 'Auto / Cab', 'Bus / Train', 'Parking & Toll'] },
  { name: 'Fuel', icon: 'fuel', color: '#D97706', subcategories: ['Petrol', 'Diesel', 'EV Charging'] },
  { name: 'Shopping', icon: 'shopping-bag', color: '#DB2777', subcategories: ['Clothing', 'Electronics', 'Home Goods', 'Online Orders'] },
  { name: 'Entertainment', icon: 'film', color: '#7C3AED', subcategories: ['Movies', 'Events', 'Games', 'Outings'] },
  { name: 'Bills & Utilities', icon: 'zap', color: '#0891B2', subcategories: ['Electricity', 'Water', 'Gas', 'Maintenance'] },
  { name: 'Rent', icon: 'home', color: '#4F46E5', subcategories: ['House Rent', 'Deposit', 'Society Charges'] },
  { name: 'Mobile & Internet', icon: 'wifi', color: '#0284C7', subcategories: ['Mobile Recharge', 'Broadband', 'Wi-Fi'] },
  { name: 'Health & Medical', icon: 'heart-pulse', color: '#DC2626', subcategories: ['Doctor', 'Medicines', 'Lab Tests', 'Dental'] },
  { name: 'Education', icon: 'graduation-cap', color: '#0D9488', subcategories: ['Courses', 'Books', 'Tuition', 'Certifications'] },
  { name: 'Travel', icon: 'plane', color: '#0369A1', subcategories: ['Flights', 'Hotels', 'Trains', 'Weekend Trips'] },
  { name: 'Personal Care', icon: 'sparkles', color: '#C026D3', subcategories: ['Salon', 'Skincare', 'Fitness'] },
  { name: 'Subscriptions', icon: 'repeat', color: '#6D28D9', subcategories: ['OTT Streaming', 'Cloud Storage', 'Music', 'Software'] },
  { name: 'EMI & Loans', icon: 'landmark', color: '#B91C1C', subcategories: ['Home Loan', 'Vehicle EMI', 'Personal Loan', 'Card EMI'] },
  { name: 'Family', icon: 'users', color: '#E11D48', subcategories: ['Parents', 'Kids', 'Household Help'] },
  { name: 'Gifts', icon: 'gift', color: '#EC4899', subcategories: ['Birthday', 'Festival', 'Donations'] },
  { name: 'Other Expenses', icon: 'circle-ellipsis', color: '#64748B', subcategories: ['Miscellaneous', 'Bank Charges'] },
]

export const DEFAULT_INCOME_SOURCES: IncomeSource[] = [
  'Monthly Salary',
  'Freelance Income',
  'Business Income',
  'Bonus',
  'Other Income',
]

export const DEFAULT_PAYMENT_METHODS: Array<{
  name: string
  method_type: PaymentMethodType
}> = [
  { name: 'UPI', method_type: 'upi' },
  { name: 'Google Pay', method_type: 'gpay' },
  { name: 'PhonePe', method_type: 'phonepe' },
  { name: 'Paytm', method_type: 'paytm' },
  { name: 'BHIM UPI', method_type: 'upi' },
  { name: 'Amazon Pay', method_type: 'upi' },
  { name: 'Cash', method_type: 'cash' },
  { name: 'Debit Card', method_type: 'debit_card' },
  { name: 'Credit Card', method_type: 'credit_card' },
  { name: 'Bank Transfer', method_type: 'bank_transfer' },
]

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Cash Wallet',
  bank: 'Bank Account',
  upi_wallet: 'UPI Wallet',
  debit_card: 'Debit Card',
  credit_card: 'Credit Card',
  savings: 'Savings Account',
}

export const SAVINGS_GOAL_CATEGORIES: SavingsGoalCategory[] = [
  'Emergency Fund',
  'New Smartphone',
  'Travel',
  'Vehicle',
  'Personal Savings',
  'Other Goals',
]

export const RECURRING_BILL_TYPES = [
  'Monthly subscriptions',
  'Internet bills',
  'Mobile recharge',
  'Rent',
  'Insurance',
  'EMI',
  'Gym membership',
  'Other recurring expenses',
] as const

export const CHART_PALETTE = [
  '#142C42',
  '#16A34A',
  '#2563EB',
  '#EA580C',
  '#7C3AED',
  '#0891B2',
  '#DB2777',
  '#D97706',
  '#DC2626',
  '#0D9488',
]
