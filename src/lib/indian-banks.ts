import type { IndianBank } from '@/types/finance'

export const BANK_TYPE_LABELS: Record<IndianBank['bank_type'], string> = {
  public_sector: 'Public Sector Bank',
  private_sector: 'Private Sector Bank',
  small_finance: 'Small Finance Bank',
  payments_bank: 'Payments Bank',
  regional_rural: 'Regional Rural Bank',
  cooperative: 'Cooperative Bank',
  other: 'Other Indian Bank',
}

export const ACCOUNT_SUBTYPE_LABELS: Record<string, string> = {
  savings: 'Savings Account',
  current: 'Current Account',
  salary: 'Salary Account',
  joint: 'Joint Account',
  fixed_deposit: 'Fixed Deposit',
  recurring_deposit: 'Recurring Deposit',
  cash: 'Cash Wallet',
  upi_wallet: 'UPI Wallet',
  other: 'Other',
}

export const INDIAN_BANK_DIRECTORY: IndianBank[] = [
  { id: 'bank-sbi', name: 'State Bank of India (SBI)', short_code: 'SBI', bank_type: 'public_sector', ifsc_prefix: 'SBIN', brand_color: '#1D4ED8' },
  { id: 'bank-hdfc', name: 'HDFC Bank', short_code: 'HDFC', bank_type: 'private_sector', ifsc_prefix: 'HDFC', brand_color: '#004C8F' },
  { id: 'bank-icici', name: 'ICICI Bank', short_code: 'ICICI', bank_type: 'private_sector', ifsc_prefix: 'ICIC', brand_color: '#B02A30' },
  { id: 'bank-axis', name: 'Axis Bank', short_code: 'AXIS', bank_type: 'private_sector', ifsc_prefix: 'UTIB', brand_color: '#97144D' },
  { id: 'bank-kotak', name: 'Kotak Mahindra Bank', short_code: 'KOTAK', bank_type: 'private_sector', ifsc_prefix: 'KKBK', brand_color: '#ED1C24' },
  { id: 'bank-pnb', name: 'Punjab National Bank (PNB)', short_code: 'PNB', bank_type: 'public_sector', ifsc_prefix: 'PUNB', brand_color: '#A20A3A' },
  { id: 'bank-bob', name: 'Bank of Baroda', short_code: 'BOB', bank_type: 'public_sector', ifsc_prefix: 'BARB', brand_color: '#F26522' },
  { id: 'bank-canara', name: 'Canara Bank', short_code: 'CANARA', bank_type: 'public_sector', ifsc_prefix: 'CNRB', brand_color: '#0072BC' },
  { id: 'bank-ubi', name: 'Union Bank of India', short_code: 'UBI', bank_type: 'public_sector', ifsc_prefix: 'UBIN', brand_color: '#D71920' },
  { id: 'bank-boi', name: 'Bank of India', short_code: 'BOI', bank_type: 'public_sector', ifsc_prefix: 'BKID', brand_color: '#EA580C' },
  { id: 'bank-ind', name: 'Indian Bank', short_code: 'IND', bank_type: 'public_sector', ifsc_prefix: 'IDIB', brand_color: '#1E3A8A' },
  { id: 'bank-iob', name: 'Indian Overseas Bank', short_code: 'IOB', bank_type: 'public_sector', ifsc_prefix: 'IOBA', brand_color: '#1D4ED8' },
  { id: 'bank-cbi', name: 'Central Bank of India', short_code: 'CBI', bank_type: 'public_sector', ifsc_prefix: 'CBIN', brand_color: '#0369A1' },
  { id: 'bank-uco', name: 'UCO Bank', short_code: 'UCO', bank_type: 'public_sector', ifsc_prefix: 'UCBA', brand_color: '#0284C7' },
  { id: 'bank-bom', name: 'Bank of Maharashtra', short_code: 'BOM', bank_type: 'public_sector', ifsc_prefix: 'MAHB', brand_color: '#2563EB' },
  { id: 'bank-idbi', name: 'IDBI Bank', short_code: 'IDBI', bank_type: 'public_sector', ifsc_prefix: 'IBKL', brand_color: '#00836C' },
  { id: 'bank-fed', name: 'Federal Bank', short_code: 'FED', bank_type: 'private_sector', ifsc_prefix: 'FDRL', brand_color: '#005691' },
  { id: 'bank-sib', name: 'South Indian Bank', short_code: 'SIB', bank_type: 'private_sector', ifsc_prefix: 'SIBL', brand_color: '#991B1B' },
  { id: 'bank-csb', name: 'CSB Bank', short_code: 'CSB', bank_type: 'private_sector', ifsc_prefix: 'CSBK', brand_color: '#0F766E' },
  { id: 'bank-kbl', name: 'Karnataka Bank', short_code: 'KBL', bank_type: 'private_sector', ifsc_prefix: 'KARB', brand_color: '#7C2D12' },
  { id: 'bank-kvb', name: 'Karur Vysya Bank', short_code: 'KVB', bank_type: 'private_sector', ifsc_prefix: 'KVBL', brand_color: '#15803D' },
  { id: 'bank-cub', name: 'City Union Bank', short_code: 'CUB', bank_type: 'private_sector', ifsc_prefix: 'CIUB', brand_color: '#4338CA' },
  { id: 'bank-rbl', name: 'RBL Bank', short_code: 'RBL', bank_type: 'private_sector', ifsc_prefix: 'RATN', brand_color: '#1E40AF' },
  { id: 'bank-yes', name: 'YES Bank', short_code: 'YES', bank_type: 'private_sector', ifsc_prefix: 'YESB', brand_color: '#00529B' },
  { id: 'bank-indus', name: 'IndusInd Bank', short_code: 'INDUS', bank_type: 'private_sector', ifsc_prefix: 'INDB', brand_color: '#98272A' },
  { id: 'bank-idfc', name: 'IDFC FIRST Bank', short_code: 'IDFC', bank_type: 'private_sector', ifsc_prefix: 'IDFB', brand_color: '#9D1D27' },
  { id: 'bank-au', name: 'AU Small Finance Bank', short_code: 'AU', bank_type: 'small_finance', ifsc_prefix: 'AUBL', brand_color: '#6D28D9' },
  { id: 'bank-equitas', name: 'Equitas Small Finance Bank', short_code: 'EQUITAS', bank_type: 'small_finance', ifsc_prefix: 'ESFB', brand_color: '#0D9488' },
  { id: 'bank-ujjivan', name: 'Ujjivan Small Finance Bank', short_code: 'UJJIVAN', bank_type: 'small_finance', ifsc_prefix: 'UJVN', brand_color: '#047857' },
  { id: 'bank-bandhan', name: 'Bandhan Bank', short_code: 'BANDHAN', bank_type: 'private_sector', ifsc_prefix: 'BDBL', brand_color: '#B91C1C' },
  { id: 'bank-tmb', name: 'Tamilnad Mercantile Bank', short_code: 'TMB', bank_type: 'private_sector', ifsc_prefix: 'TMBL', brand_color: '#7E22CE' },
  { id: 'bank-dlb', name: 'Dhanlaxmi Bank', short_code: 'DLB', bank_type: 'private_sector', ifsc_prefix: 'DLXB', brand_color: '#B45309' },
  { id: 'bank-airtel', name: 'Airtel Payments Bank', short_code: 'AIRTEL', bank_type: 'payments_bank', ifsc_prefix: 'AIRP', brand_color: '#DC2626' },
  { id: 'bank-ippb', name: 'India Post Payments Bank', short_code: 'IPPB', bank_type: 'payments_bank', ifsc_prefix: 'IPOS', brand_color: '#B91C1C' },
  { id: 'bank-jiopb', name: 'Jio Payments Bank', short_code: 'JIOPB', bank_type: 'payments_bank', ifsc_prefix: 'JIOP', brand_color: '#1D4ED8' },
  { id: 'bank-kgb', name: 'Kerala Gramin Bank', short_code: 'KGB', bank_type: 'regional_rural', ifsc_prefix: 'KLGB', brand_color: '#15803D' },
  { id: 'bank-bupb', name: 'Baroda UP Bank', short_code: 'BUPB', bank_type: 'regional_rural', ifsc_prefix: 'BARB', brand_color: '#EA580C' },
  { id: 'bank-saraswat', name: 'Saraswat Co-operative Bank', short_code: 'SARASWAT', bank_type: 'cooperative', ifsc_prefix: 'SRCB', brand_color: '#4F46E5' },
  { id: 'bank-cosmos', name: 'Cosmos Co-operative Bank', short_code: 'COSMOS', bank_type: 'cooperative', ifsc_prefix: 'COSB', brand_color: '#0369A1' },
]

export function maskAccountNumber(raw?: string | null): string | null {
  if (!raw) return null
  const digits = raw.replace(/\s+/g, '').replace(/[^a-zA-Z0-9]/g, '')
  if (!digits) return null
  const last4 = digits.slice(-4)
  return `XXXX${last4}`
}

export function getBankShortBadge(bankName?: string | null, banks: IndianBank[] = INDIAN_BANK_DIRECTORY): {
  shortCode: string
  color: string
} {
  if (!bankName) return { shortCode: 'BNK', color: '#142C42' }
  const lower = bankName.toLowerCase()
  const match = banks.find(
    (b) =>
      b.name.toLowerCase() === lower ||
      b.short_code.toLowerCase() === lower ||
      lower.includes(b.short_code.toLowerCase()),
  )
  if (match) return { shortCode: match.short_code.slice(0, 4), color: match.brand_color }
  const initials = bankName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return { shortCode: initials || 'BNK', color: '#142C42' }
}

export interface IFSCLookupResult {
  ifsc: string
  bank: string
  branch: string
  city?: string
  state?: string
}

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/

export function isValidIFSC(ifsc: string): boolean {
  return IFSC_REGEX.test(ifsc.trim().toUpperCase())
}

/**
 * Queries the public Razorpay IFSC lookup directory when online.
 * Never fabricates IFSC/branch data — returns null if invalid, offline, or not found.
 */
export async function lookupIFSC(rawIfsc: string): Promise<IFSCLookupResult | null> {
  const clean = rawIfsc.trim().toUpperCase()
  if (!isValidIFSC(clean)) return null
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    const res = await fetch(`https://ifsc.razorpay.com/${clean}`, {
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = (await res.json()) as {
      IFSC?: string
      BANK?: string
      BRANCH?: string
      CITY?: string
      STATE?: string
    }
    if (!data.BANK || !data.BRANCH) return null
    return {
      ifsc: data.IFSC ?? clean,
      bank: data.BANK,
      branch: data.BRANCH,
      city: data.CITY,
      state: data.STATE,
    }
  } catch {
    return null
  }
}
