import { capitalize, normalize } from '../domain/format'
import { addQty, canConvert } from '../domain/units'
import { gPerDbFor, mergeQty } from '../domain/weights'
import type { AppDb } from './db'
import { withUnit } from './pantry'
import { loadWeights } from './weights'

export type Uses = { recipes: number; pantry: number; list: number }

/** Hány helyen szerepel a név úgy, hogy az új névre írva változna. */
export async function nameUses(db: AppDb, oldKey: string, newName: string): Promise<Uses> {
  const name = capitalize(newName)
  const hit = (n: string) => normalize(n) === oldKey && n !== name
  const [recipes, pantry, list] = await Promise.all([db.recipes.toArray(), db.pantry.toArray(), db.list.toArray()])
  return {
    recipes: recipes.filter((r) => r.ingredients.some((i) => hit(i.name))).length,
    pantry: pantry.filter((p) => hit(p.name)).length,
    list: list.filter((x) => hit(x.name)).length,
  }
}

/**
 * A név átírása a receptekben, Itthon és a Listán. Ha Itthon vagy a Listán az új név már megvan, összevonja;
 * Itthon nem váltható egységnél mindkettő marad (separate).
 */
export async function renameUses(db: AppDb, oldKey: string, newName: string): Promise<{ separate: boolean }> {
  const name = capitalize(newName), nameKey = normalize(newName)
  return db.transaction('rw', [db.recipes, db.pantry, db.list, db.groups, db.learned], async () => {
    for (const r of await db.recipes.toArray()) {
      if (!r.ingredients.some((i) => normalize(i.name) === oldKey)) continue
      await db.recipes.put({ ...r, ingredients: r.ingredients.map((i) => (normalize(i.name) === oldKey ? { ...i, name } : i)) })
    }

    let separate = false
    const item = await db.pantry.where('nameKey').equals(oldKey).first()
    const there = nameKey === oldKey ? undefined : await db.pantry.where('nameKey').equals(nameKey).first()
    if (item && !there) await db.pantry.put({ ...item, name, nameKey })
    else if (item && there) {
      const have = { q: there.qty, u: there.unit }
      const sum = item.qty <= 0 ? have : there.qty <= 0 ? { q: item.qty, u: item.unit } : mergeQty(have, { q: item.qty, u: item.unit }, gPerDbFor(name, await loadWeights(db)))
      if (!sum) separate = true
      else {
        const min = there.min ?? (item.min === undefined ? undefined : withUnit(item, there.unit).min)
        // a korábbi lejárat a fontosabb
        const exp = [there.exp, item.exp].filter((x): x is string => !!x).sort()[0]
        await db.pantry.put({
          ...withUnit({ ...there, ...(min !== undefined && { min }) }, sum.u), qty: sum.q,
          tags: [...new Set([...there.tags, ...item.tags])], fav: there.fav || item.fav, ...(exp && { exp }),
        })
        await db.pantry.delete(item.id)
        for (const g of await db.groups.toArray()) {
          if (g.itemIds.includes(item.id)) await db.groups.put({ ...g, itemIds: [...new Set(g.itemIds.map((x) => (x === item.id ? there.id : x)))] })
        }
        // a megvett sorok visszavétele ezután az összevont tételből von le, és azt nem törli
        for (const x of await db.list.toArray()) {
          if (x.bought?.pantryId === item.id) await db.list.put({ ...x, bought: { ...x.bought, pantryId: there.id, created: false } })
        }
      }
    }

    for (const x of await db.list.where('nameKey').equals(oldKey).toArray()) {
      const same = x.done ? undefined : await db.list.where('nameKey').equals(nameKey).filter((y) => !y.done && y.id !== x.id && canConvert(x.unit, y.unit)).first()
      if (!same) { await db.list.put({ ...x, name, nameKey }); continue }
      const sum = addQty({ q: same.qty, u: same.unit }, { q: x.qty, u: x.unit })!
      await db.list.put({ ...same, name, qty: sum.q, unit: sum.u, sources: [...same.sources, ...x.sources] })
      await db.list.delete(x.id)
    }
    return { separate }
  })
}
