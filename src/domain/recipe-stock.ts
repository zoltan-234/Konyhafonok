import type { Ingredient, PantryItem, Recipe } from '../data/db'
import { fmtNum, normalize, round2 } from './format'
import { UNITS, type Unit } from './units'
import { convertWith, gPerDbFor, type Weights } from './weights'

export const isUnit = (u: string): u is Unit => (UNITS as string[]).includes(u)
/** darabra mért recept-egységek: a készlet db-jával vethetők össze */
export const PIECE = ['fej', 'szál', 'szelet']
/** csipetnyi mennyiségek: elég, ha van itthon */
const PINCH = ['csipet', 'kk']

/** A recept alap adagjára megadott mennyiség más adagszámra. */
export function scaleQty(qty: number | null, base: number, servings: number): number | null {
  return qty === null ? null : round2((qty * servings) / base)
}

/** Megvan-e itthon a hozzávaló a szükséges (már adagolt) mennyiségben. */
export function ingredientStock(i: Ingredient, need: number | null, pantry: PantryItem[], w: Weights = {}): { ok: boolean; note: string; missing: number | null } {
  const key = normalize(i.name)
  const h = pantry.find((x) => x.nameKey === key && x.kind !== 'haztartas')
  const lack = (n: number | null) => ({ ok: false, note: n === null ? 'Nincs itthon' : `Hiányzik: ${fmtNum(n)} ${i.unit}`, missing: n })
  if (!h || h.qty <= 0) return lack(need)
  const have = { ok: true, note: h.unit === 'van' ? 'Van itthon' : `Itthon: ${fmtNum(h.qty)} ${h.unit}`, missing: null }
  // tasakos fűszernél és ismeretlen mennyiségnél csak az számít, hogy van-e
  if (h.unit === 'tasak' || h.unit === 'van' || need === null || PINCH.includes(i.unit)) return have
  const unit = PIECE.includes(i.unit) ? 'db' : i.unit
  // db és tömeg között a darabsúllyal
  const there = isUnit(unit) ? convertWith(h.qty, h.unit, unit, gPerDbFor(i.name, w)) : null
  if (there === null) return lack(need)
  return there >= need - 1e-9 ? have : lack(round2(need - there))
}

/** Hány hozzávaló van meg itthon a recept alap adagjához. */
export function haveCount(r: Recipe, pantry: PantryItem[], w: Weights = {}): { have: number; total: number } {
  const have = r.ingredients.filter((i) => ingredientStock(i, i.qty, pantry, w).ok).length
  return { have, total: r.ingredients.length }
}

/** Ami a listára kerül: a név, a hiányzó mennyiség a lista egységében (null: a lista maga választ), és a kiírt szöveg. */
export type MissingItem = { name: string; qty: number; unit: Unit | null; text: string }

/** A recept hiányzó hozzávalói a választott adagszámra. */
export function missingItems(r: Recipe, servings: number, pantry: PantryItem[], w: Weights = {}): MissingItem[] {
  return r.ingredients.flatMap((i) => {
    const st = ingredientStock(i, scaleQty(i.qty, r.servings, servings), pantry, w)
    if (st.ok) return []
    const unit: Unit | null = isUnit(i.unit) ? i.unit : PIECE.includes(i.unit) ? 'db' : null
    const n = i.name.toLowerCase()
    if (st.missing === null) return [{ name: i.name, qty: 1, unit, text: n }]
    return [{ name: i.name, qty: unit ? st.missing : 1, unit, text: `${n} ${fmtNum(st.missing)} ${i.unit}` }]
  })
}
