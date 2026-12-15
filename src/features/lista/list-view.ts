import type { ListItem, PantryItem } from '../../data/db'
import { fmtNum, fmtQty } from '../../domain/format'
import { addQty, canConvert, unitIn, type Unit } from '../../domain/units'
import { convertWith, isPieceMass, mergeQty } from '../../domain/weights'

export function listSummary(items: ListItem[]): string {
  if (!items.length) return 'nincs mit venni'
  const left = items.filter((x) => !x.done).length
  return `${left} tétel van még hátra · ${items.length - left} megvéve`
}

export function withHeads(items: ListItem[]): { item: ListItem; head: boolean }[] {
  return items.map((item, i) => ({ item, head: i === 0 || items[i - 1].dept !== item.dept }))
}

/** gPerDb: a tétel darabsúlya, ha van (db és tömeg között ezzel számol). */
export function afterBuyText(home: PantryItem | undefined, q: number, u: Unit, gPerDb?: number): { ok: boolean; text: string } {
  if (!home) return { ok: true, text: `Itthon még nincs ilyen → utána ${fmtQty(q, u)} lesz` }
  if (u === 'van' || home.unit === 'van') {
    const sum = mergeQty({ q: home.qty, u: home.unit }, { q, u })!
    return { ok: true, text: `Itthon most ${fmtQty(home.qty, home.unit)} → utána ${fmtQty(sum.q, sum.u)} lesz` }
  }
  if (!canConvert(u, home.unit)) {
    const add = convertWith(q, u, home.unit, gPerDb)
    if (add !== null) return { ok: true, text: `Itthon most ${fmtNum(home.qty)} ${home.unit} → utána ${fmtNum(home.qty + add)} ${home.unit} lesz` }
    if (isPieceMass(u, home.unit)) return { ok: true, text: `Itthon ${unitIn(home.unit)} vezeted; megkérdezem, hány dkg 1 db` }
    return { ok: false, text: `Itthon ${unitIn(home.unit)} vezeted. Válaszd azt az egységet.` }
  }
  const after = addQty({ q: home.qty, u: home.unit }, { q, u })!
  return { ok: true, text: `Itthon most ${fmtNum(home.qty)} ${home.unit} → utána ${fmtNum(after.q)} ${after.u} lesz` }
}
