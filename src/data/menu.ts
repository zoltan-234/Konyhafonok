import { fmtNum, normalize, round2 } from '../domain/format'
import { ingredientStock, isUnit, PIECE, type MissingItem } from '../domain/recipe-stock'
import type { Weights } from '../domain/weights'
import { loadWeights } from './weights'
import { canConvert, convert, type Unit } from '../domain/units'
import { addDays, weekdayIndex } from '../domain/week'
import { stamp, type AppDb, type Meal, type MenuSlot, type PantryItem, type Recipe, type SavedMenu } from './db'
import { addToList, dropRef } from './list'
import { DEFAULT_MEALS } from './settings'

/** a „Maradék” fogás recept helyett */
export const LEFTOVER = 'maradek'
export const slotKey = (date: string, meal: Meal) => `${date}-${meal}`
export const menuRef = (key: string) => `menü:${key}`

export const MEAL_ORDER: Meal[] = ['r', 'e', 'v']
export const MEAL_NAME: Record<Meal, string> = { r: 'Reggeli', e: 'Ebéd', v: 'Vacsora' }
const byTime = (a: MenuSlot, b: MenuSlot) => a.date.localeCompare(b.date) || MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal)
const listTables = (db: AppDb) => [db.menu, db.menus, db.recipes, db.list, db.pantry, db.settings, db.groups, db.learned]

export async function slotsBetween(db: AppDb, from: string, to: string): Promise<MenuSlot[]> {
  return (await db.menu.where('date').between(from, to, true, true).toArray()).sort(byTime)
}

/** Recept (vagy Maradék) egy fogásra; ha ott más volt, annak a listás része lekerül. */
export async function setSlot(db: AppDb, date: string, meal: Meal, recipeId: string): Promise<void> {
  const key = slotKey(date, meal)
  await db.transaction('rw', [db.menu, db.list], async () => {
    const old = await db.menu.get(key)
    if (old && old.recipeId !== recipeId) await dropRef(db, menuRef(key))
    await db.menu.put({ key, date, meal, recipeId })
  })
}

/** A fogás törlése (a listás részével együtt); a régit adja vissza a visszavonáshoz. */
export async function clearSlot(db: AppDb, date: string, meal: Meal): Promise<MenuSlot | undefined> {
  const key = slotKey(date, meal)
  return db.transaction('rw', [db.menu, db.list], async () => {
    const old = await db.menu.get(key)
    await db.menu.delete(key)
    await dropRef(db, menuRef(key))
    return old
  })
}

export type MenuMissing = MissingItem & { parts: { ref: string; label: string; qty: number }[] }

type Group = { name: string; unit: Unit | null; total: number; parts: { ref: string; label: string; qty: number }[] }

/**
 * A fogások hiányzói: név és átváltható egység szerint összeadva (a recept saját adagjával), az itthon lévő levonva.
 * A hiány a fogások között időrendben oszlik el, mindegyik legfeljebb a saját szükségletéig.
 */
export function periodMissing(slots: MenuSlot[], recipes: Recipe[], pantry: PantryItem[], w: Weights = {}): MenuMissing[] {
  const groups = new Map<string, Group[]>()
  for (const s of [...slots].sort(byTime)) {
    const r = recipes.find((x) => x.id === s.recipeId)
    if (!r) continue
    for (const i of r.ingredients) {
      const unit: Unit | null = i.qty === null ? null : isUnit(i.unit) ? i.unit : PIECE.includes(i.unit) ? 'db' : null
      const key = normalize(i.name)
      const list = groups.get(key) ?? []
      groups.set(key, list)
      let g = list.find((x) => (x.unit === null ? unit === null : unit !== null && canConvert(unit, x.unit)))
      if (!g) list.push((g = { name: i.name, unit, total: 0, parts: [] }))
      const q = unit && g.unit ? convert(i.qty!, unit, g.unit) : 1
      g.total += q
      g.parts.push({ ref: menuRef(s.key), label: r.name, qty: q })
    }
  }
  const out: MenuMissing[] = []
  for (const g of [...groups.values()].flat()) {
    const st = ingredientStock({ name: g.name, qty: g.unit ? g.total : null, unit: g.unit ?? '' }, g.unit ? g.total : null, pantry, w)
    if (st.ok) continue
    if (!g.unit) {
      // mennyiség nélküli tétel: egyszer kerül fel, az első fogáshoz kötve
      out.push({ name: g.name, qty: 1, unit: null, text: g.name.toLowerCase(), parts: [{ ...g.parts[0], qty: 1 }] })
      continue
    }
    let left = round2(st.missing ?? g.total)
    const parts = g.parts.flatMap((p) => {
      const take = round2(Math.min(p.qty, left))
      left = round2(left - take)
      return take > 0 ? [{ ...p, qty: take }] : []
    })
    const qty = round2(parts.reduce((a, p) => a + p.qty, 0))
    out.push({ name: g.name, qty, unit: g.unit, text: `${g.name.toLowerCase()} ${fmtNum(qty)} ${g.unit}`, parts })
  }
  return out
}

/** A szakasz hiányzói a listára; előbb leveszi a fogások korábbi részét, így kétszer nyomva sem duplázódik. */
export async function listPeriodMissing(db: AppDb, from: string, to: string, meals: Meal[] = DEFAULT_MEALS): Promise<number> {
  return db.transaction('rw', listTables(db), async () => {
    // kikapcsolt étkezés fogása nem számít, és a korábbi listasorai is maradnak
    const slots = (await slotsBetween(db, from, to)).filter((s) => meals.includes(s.meal))
    for (const s of slots) await dropRef(db, menuRef(s.key))
    const recipes = (await db.recipes.bulkGet([...new Set(slots.map((s) => s.recipeId))])).filter((r): r is Recipe => !!r)
    const missing = periodMissing(slots, recipes, await db.pantry.toArray(), await loadWeights(db))
    for (const m of missing) {
      for (const p of m.parts) {
        await addToList(db, { name: m.name, qty: p.qty, unit: m.unit, source: { kind: 'menü', label: p.label, ref: p.ref, qty: p.qty, unit: m.unit ?? 'db' } })
      }
    }
    return missing.length
  })
}

/** Minden hiányzó rész listán van-e. */
export function periodListed(missing: MenuMissing[], listed: Set<string>): boolean {
  return missing.every((m) => m.parts.every((p) => listed.has(`${p.ref}|${normalize(m.name)}`)))
}

export async function listMenus(db: AppDb): Promise<SavedMenu[]> {
  return (await db.menus.toArray()).sort((a, b) => a.createdAt - b.createdAt)
}

/** A hét (from = hétfő) mentése névvel; azonos nevűt felülír. */
export async function saveMenu(db: AppDb, name: string, from: string): Promise<'noName' | 'empty' | SavedMenu> {
  const n = name.trim()
  if (!n) return 'noName'
  return db.transaction('rw', [db.menu, db.menus], async () => {
    const slots = await slotsBetween(db, from, addDays(from, 6))
    if (!slots.length) return 'empty'
    const days = Object.fromEntries(slots.map((s) => [`${weekdayIndex(s.date)}-${s.meal}`, s.recipeId]))
    const old = await db.menus.where('nameKey').equals(normalize(n)).first()
    const m: SavedMenu = { id: old?.id ?? crypto.randomUUID(), name: n, nameKey: normalize(n), days, createdAt: old?.createdAt ?? stamp() }
    await db.menus.put(m)
    return m
  })
}

export async function deleteMenu(db: AppDb, id: string): Promise<SavedMenu> {
  return db.transaction('rw', db.menus, async () => {
    const m = await db.menus.get(id)
    if (!m) throw new Error('nincs ilyen menü')
    await db.menus.delete(id)
    return m
  })
}

export const restoreMenu = (db: AppDb, m: SavedMenu) => db.menus.put(m).then(() => undefined)

async function clearWeek(db: AppDb, from: string): Promise<MenuSlot[]> {
  const old = await slotsBetween(db, from, addDays(from, 6))
  for (const s of old) {
    await db.menu.delete(s.key)
    await dropRef(db, menuRef(s.key))
  }
  return old
}

/** Mentett menü a hétre (from = hétfő): a hét fogásait lecseréli, a nem létező receptet kihagyja. A régi fogásokat adja. */
export async function loadMenu(db: AppDb, id: string, from: string): Promise<MenuSlot[]> {
  return db.transaction('rw', [db.menu, db.menus, db.recipes, db.list], async () => {
    const m = await db.menus.get(id)
    if (!m) throw new Error('nincs ilyen menü')
    const old = await clearWeek(db, from)
    for (const [k, recipeId] of Object.entries(m.days)) {
      if (recipeId !== LEFTOVER && !(await db.recipes.get(recipeId))) continue
      const [d, meal] = k.split('-') as [string, Meal]
      const date = addDays(from, Number(d))
      await db.menu.put({ key: slotKey(date, meal), date, meal, recipeId })
    }
    return old
  })
}

/** A betöltés visszavonása: a hét régi fogásai vissza. */
export async function restoreWeek(db: AppDb, from: string, old: MenuSlot[]): Promise<void> {
  await db.transaction('rw', [db.menu, db.list], async () => {
    await clearWeek(db, from)
    await db.menu.bulkPut(old)
  })
}
