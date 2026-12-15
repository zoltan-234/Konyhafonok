import { round2 } from './format'

/** a „van” ismeretlen mennyiség: 1 = van itthon, 0 = elfogyott; szövegből nem olvasható, ezért nincs a UNITS-ban */
export type Unit = 'van' | 'g' | 'dkg' | 'kg' | 'ml' | 'dl' | 'l' | 'tk' | 'ek' | 'bögre' | 'db' | 'csomag' | 'tasak' | 'gerezd'
export type Dim = 'van' | 'mass' | 'volume' | 'db' | 'csomag' | 'tasak' | 'gerezd'
export type Qty = { q: number; u: Unit }

export const UNITS: Unit[] = ['db', 'g', 'dkg', 'kg', 'ml', 'dl', 'l', 'ek', 'tk', 'bögre', 'csomag', 'tasak', 'gerezd']

const DEF: Record<Unit, { dim: Dim; f: number }> = {
  van: { dim: 'van', f: 1 },
  g: { dim: 'mass', f: 1 }, dkg: { dim: 'mass', f: 10 }, kg: { dim: 'mass', f: 1000 },
  ml: { dim: 'volume', f: 1 }, dl: { dim: 'volume', f: 100 }, l: { dim: 'volume', f: 1000 },
  tk: { dim: 'volume', f: 5 }, ek: { dim: 'volume', f: 15 }, bögre: { dim: 'volume', f: 250 },
  db: { dim: 'db', f: 1 }, csomag: { dim: 'csomag', f: 1 }, tasak: { dim: 'tasak', f: 1 }, gerezd: { dim: 'gerezd', f: 1 },
}

const SPOON = new Set<Unit>(['tk', 'ek', 'bögre'])

export const dimOf = (u: Unit): Dim => DEF[u].dim
export const canConvert = (a: Unit, b: Unit): boolean => DEF[a].dim === DEF[b].dim

export function convert(q: number, from: Unit, to: Unit): number {
  if (!canConvert(from, to)) throw new Error('nem váltható')
  return round2((q * DEF[from].f) / DEF[to].f)
}

/** Kiíráshoz a legjobb egység: csak g/dkg/kg és ml/dl/l. */
export function best(q: number, u: Unit): Qty {
  const dim = DEF[u].dim
  if (SPOON.has(u) || (dim !== 'mass' && dim !== 'volume')) return { q: round2(q), u }
  const base = q * DEF[u].f
  const to: Unit = dim === 'mass'
    ? (base >= 1000 ? 'kg' : base >= 100 ? 'dkg' : 'g')
    : (base >= 1000 ? 'l' : base >= 100 ? 'dl' : 'ml')
  return { q: round2(base / DEF[to].f), u: to }
}

export function addQty(a: Qty, b: Qty): Qty | null {
  if (!canConvert(a.u, b.u)) return null
  if (SPOON.has(a.u) && SPOON.has(b.u)) return { q: round2(a.q + (b.q * DEF[b.u].f) / DEF[a.u].f), u: a.u }
  const dim = DEF[a.u].dim
  if (dim === 'van') return a
  if (dim !== 'mass' && dim !== 'volume') return { q: round2(a.q + b.q), u: a.u }
  return best(a.q * DEF[a.u].f + b.q * DEF[b.u].f, dim === 'mass' ? 'g' : 'ml')
}

const STEP: Partial<Record<Unit, number>> = { g: 50, dkg: 5, kg: 0.5, ml: 100, dl: 1, l: 0.5 }
export const stepFor = (u: Unit): number => STEP[u] ?? 1

const IN: Partial<Record<Unit, string>> = { ml: 'ml-ben', dl: 'dl-ben', l: 'l-ben', bögre: 'bögrében', csomag: 'csomagban', tasak: 'tasakban', gerezd: 'gerezdben' }
/** „kg-ban”, „l-ben”, „bögrében”: a „…-ban vezeted” üzenetekhez. */
export const unitIn = (u: Unit): string => IN[u] ?? `${u}-ban`
