const IST_TIMEZONE = 'Asia/Kolkata'

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return showDecimals ? inrPreciseFormatter.format(safe) : inrFormatter.format(safe)
}

export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`
  if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)} L`
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}K`
  return formatINR(amount)
}

/**
 * Returns current date in Asia/Kolkata as YYYY-MM-DD
 */
export function getTodayIST(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const month = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

/**
 * Returns current time in Asia/Kolkata as HH:mm:ss
 */
export function getNowTimeIST(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '12'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  const second = parts.find((p) => p.type === 'second')?.value ?? '00'
  return `${hour}:${minute}:${second}`
}

export function getMonthKey(dateStr?: string): string {
  const base = dateStr || getTodayIST()
  return base.slice(0, 7)
}

/**
 * Formats YYYY-MM-DD as DD/MM/YYYY per MoneyFlow spec
 */
export function formatDateDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr) return '—'
  const clean = dateStr.slice(0, 10)
  const [y, m, d] = clean.split('-')
  if (!y || !m || !d) return dateStr
  return `${d}/${m}/${y}`
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return monthKey
  const d = new Date(Date.UTC(y, m - 1, 1))
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
}

export function formatShortMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return monthKey
  const d = new Date(Date.UTC(y, m - 1, 1))
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(d)
}

export function formatTime12h(timeStr?: string | null): string {
  if (!timeStr) return ''
  const [hhRaw, mmRaw] = timeStr.split(':')
  const hh = Number(hhRaw)
  const mm = Number(mmRaw)
  if (Number.isNaN(hh) || Number.isNaN(mm)) return timeStr
  const suffix = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${suffix}`
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m) return 30
  return new Date(y, m, 0).getDate()
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1))
  const yy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${yy}-${mm}`
}

export function advanceDateByFrequency(
  dateStr: string,
  frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly',
): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (frequency === 'weekly') dt.setUTCDate(dt.getUTCDate() + 7)
  if (frequency === 'monthly') dt.setUTCMonth(dt.getUTCMonth() + 1)
  if (frequency === 'quarterly') dt.setUTCMonth(dt.getUTCMonth() + 3)
  if (frequency === 'yearly') dt.setUTCFullYear(dt.getUTCFullYear() + 1)
  return dt.toISOString().slice(0, 10)
}
