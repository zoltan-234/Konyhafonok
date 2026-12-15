/** 2 tizedesjegyre kerekít; -0 helyett 0-t ad. */
export function round2(n: number): number {
  const r = Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100
  return r === 0 ? 0 : r
}

/** Magyar számkiírás: tizedesvessző, legfeljebb 2 tizedes. */
export function fmtNum(n: number): string {
  return String(round2(n)).replace('.', ',')
}

/** Vesszős vagy pontos tizedes, nemnegatív, véges szám; különben null. */
export function parseNum(s: string): number | null {
  const t = s.trim()
  if (!/^\d+([.,]\d+)?$|^[.,]\d+$/.test(t)) return null
  const n = Number(t.replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** „2 l”; ismeretlen mennyiségnél „van”. */
export const fmtQty = (q: number, unit: string): string => (unit !== 'van' ? `${fmtNum(q)} ${unit}` : q > 0 ? 'van' : 'nincs')
/** A listán: „tej 2 l”, ismeretlen mennyiségnél csak a név. */
export const nameQty = (name: string, q: number, unit: string): string => (unit === 'van' ? name : `${name} ${fmtNum(q)} ${unit}`)

const MONTHS = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.']

/** YYYY-MM-DD → „dec. 8.” */
export function fmtShortDate(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${MONTHS[Number(m) - 1]} ${Number(d)}.`
}

/** Keresési kulcs: trim, kisbetű, ékezet nélkül. */
export function normalize(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

export function capitalize(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
