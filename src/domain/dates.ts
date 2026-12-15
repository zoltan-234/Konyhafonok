const pad = (n: number) => String(n).padStart(2, '0')

/** A helyi naptári nap YYYY-MM-DD alakban. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function utcDay(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = Date.UTC(y, mo - 1, d)
  const back = new Date(t)
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? t : null
}

export const isIsoDate = (s: string): boolean => utcDay(s) !== null

/** Naptári napok a lejáratig (UTC-éjfélekre vetítve, így nincs nyári időszámítás-hiba). */
export function daysUntil(iso: string, today: string): number {
  return Math.round(((utcDay(iso) ?? NaN) - (utcDay(today) ?? NaN)) / 86400000)
}

export function expLabel(n: number): string {
  if (n < 0) return 'lejárt'
  if (n === 0) return 'ma lejár'
  if (n === 1) return 'holnap lejár'
  return `${n} nap múlva lejár`
}

export const isSoon = (n: number, expDays: number): boolean => n <= expDays
