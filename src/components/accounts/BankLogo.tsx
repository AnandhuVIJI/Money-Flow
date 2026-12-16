import { getBankShortBadge, INDIAN_BANK_DIRECTORY } from '@/lib/indian-banks'
import type { IndianBank } from '@/types/finance'

interface BankLogoProps {
  bankId?: string | null
  bankName?: string | null
  fallbackColor?: string
  banks?: IndianBank[]
  size?: 'sm' | 'md' | 'lg'
}

export function BankLogo({
  bankId,
  bankName,
  fallbackColor = '#142C42',
  banks = INDIAN_BANK_DIRECTORY,
  size = 'md',
}: BankLogoProps) {
  const matched =
    banks.find((b) => bankId && b.id === bankId) ??
    banks.find(
      (b) =>
        bankName &&
        (b.name.toLowerCase() === bankName.toLowerCase() ||
          b.short_code.toLowerCase() === bankName.toLowerCase()),
    )

  const fallback = getBankShortBadge(bankName, banks)
  const badgeText = matched ? matched.short_code.slice(0, 4) : fallback.shortCode
  const bgColor = matched?.brand_color || fallbackColor || fallback.color

  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-[10px] rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 text-xs rounded-2xl'
        : 'h-10 w-10 text-[11px] rounded-xl'

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center font-bold tracking-tight text-white shadow-xs`}
      style={{ backgroundColor: bgColor }}
      title={matched?.name || bankName || 'Bank Account'}
    >
      {badgeText}
    </div>
  )
}
