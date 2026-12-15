import { normalize, round2 } from './format'
import { canConvert, convert, dimOf, type Qty, type Unit } from './units'

/** nameKey → gramm/db */
export type Weights = Record<string, number>

export const DEFAULT_G_PER_DB: Weights = { krumpli: 200, burgonya: 200, paprika: 150, paradicsom: 120, hagyma: 100 }

/** A tétel darabsúlya: a megjegyzett erősebb, mint az alap; a vörös- és lilahagyma is hagyma (a fok-, új-, medvehagyma nem). */
export function gPerDbFor(name: string, w: Weights): number | undefined {
  const n = normalize(name)
  if (w[n]) return w[n]
  const key = Object.keys(DEFAULT_G_PER_DB).find((k) => n === k || (k === 'hagyma' && /^(voros|lila)hagyma$/.test(n)))
  return key ? DEFAULT_G_PER_DB[key] : undefined
}

/** az egyik darab, a másik tömeg */
export const isPieceMass = (a: Unit, b: Unit): boolean => [dimOf(a), dimOf(b)].sort().join() === 'db,mass'

/** Azonos dimenzióban átvált; db és tömeg között a darabsúllyal; különben null. */
export function convertWith(q: number, from: Unit, to: Unit, gPerDb?: number): number | null {
  if (canConvert(from, to)) return convert(q, from, to)
  if (!gPerDb) return null
  if (dimOf(from) === 'db' && dimOf(to) === 'mass') return convert(q * gPerDb, 'g', to)
  if (dimOf(from) === 'mass' && dimOf(to) === 'db') return round2(convert(q, from, 'g') / gPerDb)
  return null
}

/** Az itthonihoz hozzáadva; ismeretlen mennyiségnél: van + bármi = van, ismert + van = az ismert, elfogyott + bármi = az új. Nem váltható: null. */
export function mergeQty(have: Qty, add: Qty, gPerDb?: number): Qty | null {
  if (have.u === 'van' || add.u === 'van') return have.q > 0 ? have : add
  const q = convertWith(add.q, add.u, have.u, gPerDb)
  return q === null ? null : { q: round2(have.q + q), u: have.u }
}

/** Csak az Átváltóhoz: térfogat ↔ tömeg a sűrűséggel. */
export const DENSITY: Record<string, { gPerMl: number; note: string }> = {
  'Általános': { gPerMl: 1, note: 'víz sűrűségével számolva' },
  Liszt: { gPerMl: 0.55, note: '1 bögre liszt ≈ 14 dkg' },
  Cukor: { gPerMl: 0.85, note: '1 bögre cukor ≈ 21 dkg' },
}

function toG(v: number, u: Unit, d: { gPerMl?: number; gPerDb?: number }): number | null {
  const dim = dimOf(u)
  if (dim === 'mass') return convert(v, u, 'g')
  if (dim === 'volume') return d.gPerMl ? convert(v, u, 'ml') * d.gPerMl : null
  if (dim === 'db') return d.gPerDb ? v * d.gPerDb : null
  return null
}
function fromG(g: number, u: Unit, d: { gPerMl?: number; gPerDb?: number }): number | null {
  const dim = dimOf(u)
  if (dim === 'mass') return convert(g, 'g', u)
  if (dim === 'volume') return d.gPerMl ? convert(g / d.gPerMl, 'ml', u) : null
  if (dim === 'db') return d.gPerDb ? round2(g / d.gPerDb) : null
  return null
}

/** Az Átváltó számolása: azonos dimenzióban egyenesen, különben grammon át. */
export function convertTool(val: number, from: Unit, to: Unit, item: { gPerMl?: number; gPerDb?: number }): number | null {
  if (canConvert(from, to)) return convert(val, from, to)
  const g = toG(val, from, item)
  return g === null ? null : fromG(g, to, item)
}
