import { fmtNum, normalize, round2 } from '../domain/format'
import { isUnit, PIECE, scaleQty } from '../domain/recipe-stock'
import { convertWith, gPerDbFor } from '../domain/weights'
import { loadWeights } from './weights'
import type { AppDb } from './db'
import { changeQty } from './pantry'

/** Amivel a Megfőztem visszavonható. */
export type CookUndo = { recipeId: string; taken: { id: string; qty: number }[]; lastCooked?: string; addedListIds: string[] }


/**
 * Megfőztem: a felhasznált mennyiséget levonja a kaja-készletből (átváltva, legfeljebb amennyi van).
 * Tasakból, ismeretlen mennyiségből és nem átváltható egységből nem von le. A „legalább” alá esett tétel a listára kerül.
 */
export async function cookRecipe(db: AppDb, id: string, servings: number, today: string): Promise<{ used: string[]; undo: CookUndo }> {
  return db.transaction('rw', [db.recipes, db.pantry, db.list, db.settings, db.groups, db.learned], async () => {
    const r = await db.recipes.get(id)
    if (!r) throw new Error('nincs ilyen recept')
    const listBefore = new Set(await db.list.toCollection().primaryKeys())
    const taken: { id: string; qty: number }[] = []
    const used: string[] = []
    const w = await loadWeights(db)
    for (const i of r.ingredients) {
      const need = scaleQty(i.qty, r.servings, servings)
      const unit = PIECE.includes(i.unit) ? 'db' : i.unit
      if (need === null || need <= 0 || !isUnit(unit)) continue
      const h = await db.pantry.where('nameKey').equals(normalize(i.name)).first()
      if (!h || h.kind === 'haztartas' || h.unit === 'tasak' || h.unit === 'van' || h.qty <= 0) continue
      // db és tömeg között a darabsúllyal
      const g = gPerDbFor(i.name, w)
      const there = convertWith(h.qty, h.unit, unit, g)
      if (there === null) continue
      const take = Math.min(need, there)
      if (take <= 0) continue
      const delta = Math.min(h.qty, convertWith(take, unit, h.unit, g)!)
      const t = taken.find((x) => x.id === h.id)
      if (t) t.qty = round2(t.qty + delta)
      else taken.push({ id: h.id, qty: delta })
      await changeQty(db, h.id, -delta)
      used.push(`${i.name.toLowerCase()} ${fmtNum(round2(take))} ${i.unit}`)
    }
    const added = (await db.list.toCollection().primaryKeys()).filter((k) => !listBefore.has(k))
    await db.recipes.put({ ...r, lastCooked: today })
    return { used, undo: { recipeId: id, taken, lastCooked: r.lastCooked, addedListIds: added as string[] } }
  })
}

/**
 * A Megfőztem visszavonása: a levont mennyiség visszakerül (a közben történt változás megmarad; a közben törölt tétel nem jön vissza),
 * a főzéskor felírt, még meg nem vett sorok le, és a régi „utoljára főzve”.
 */
export async function undoCook(db: AppDb, undo: CookUndo): Promise<void> {
  await db.transaction('rw', [db.recipes, db.pantry, db.list], async () => {
    for (const t of undo.taken) {
      const p = await db.pantry.get(t.id)
      if (p && p.unit !== 'van') await db.pantry.update(t.id, { qty: round2(p.qty + t.qty) })
    }
    const added = (await db.list.bulkGet(undo.addedListIds)).filter((x) => x && !x.done).map((x) => x!.id)
    await db.list.bulkDelete(added)
    const r = await db.recipes.get(undo.recipeId)
    if (!r) return
    const { lastCooked: _l, ...rest } = r
    await db.recipes.put(undo.lastCooked ? { ...rest, lastCooked: undo.lastCooked } : rest)
  })
}
