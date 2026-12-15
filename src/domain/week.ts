import { fmtShortDate } from './format'

export const DAY_SHORT = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V']
export const DAY_NAMES = ['hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat', 'vasárnap']
export const MONTH_NAMES = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december']

const pad = (n: number) => String(n).padStart(2, '0')
const toIso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** UTC-ben számol, így a nyári időszámítás nem csúsztat. */
export function addDays(iso: string, n: number): string {
  const d = fromIso(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toIso(d)
}

/** 0 = hétfő … 6 = vasárnap */
export const weekdayIndex = (iso: string): number => (fromIso(iso).getUTCDay() + 6) % 7

/** A hét hétfője. */
export const weekStart = (iso: string): string => addDays(iso, -weekdayIndex(iso))

/** A hónap napjai; month0: 0 = január. */
export function monthDays(year: number, month0: number): string[] {
  const len = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
  return Array.from({ length: len }, (_, i) => `${year}-${pad(month0 + 1)}-${pad(i + 1)}`)
}

/** „dec. 7. – dec. 13.” */
export const rangeLabel = (from: string): string => `${fmtShortDate(from)} – ${fmtShortDate(addDays(from, 6))}`
