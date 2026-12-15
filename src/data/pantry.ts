import { capitalize, normalize, round2 } from '../domain/format'
import type { Tag } from '../domain/tags'
import { canConvert, convert, stepFor, type Unit } from '../domain/units'
import { gPerDbFor, isPieceMass, mergeQty } from '../domain/weights'
import { isIsoDate } from '../domain/dates'
import { restockQty } from '../domain/restock'
import { stamp, type AppDb, type Kind, type PantryItem } from './db'
import { learn } from './learned'
import { addToList, isOnList } from './list'
import { loadWeights } from './weights'

export type AddResult =
  | { kind: 'added' | 'merged'; item: PantryItem }
  | { kind: 'unitMismatch'; existing: PantryItem }
  /** db és tömeg között, és nincs darabsúly: meg kell kérdezni */
  | { kind: 'needWeight'; existing: PantryItem }

export async function listPantry(db: AppDb): Promise<PantryItem[]> {
  return db.pantry.orderBy('createdAt').reverse().toArray()
}

/** Egységváltáskor a „legalább” is átvált; ha nem váltható, egy lépésnyi lesz. */
export function withUnit(p: PantryItem, unit: Unit): PantryItem {
  if (p.min === undefined || p.unit === unit) return { ...p, unit }
  const min = canConvert(p.unit, unit) ? convert(p.min, p.unit, unit) : 0
  return { ...p, unit, min: min || stepFor(unit) }
}

export async function addPantry(
  db: AppDb,
  input: { name: string; qty: number; unit: Unit; tags: Tag[]; kind?: Kind },
): Promise<AddResult> {
  const name = capitalize(input.name)
  if (!name) throw new Error('üres név')
  if (!(Number.isFinite(input.qty) && round2(input.qty) > 0)) throw new Error('rossz mennyiség')
  const nameKey = normalize(name)
  return db.transaction('rw', [db.pantry, db.learned], async () => {
    const existing = await db.pantry.where('nameKey').equals(nameKey).first()
    if (existing) {
      // db és tömeg között a darabsúllyal; ha nincs, a hívó megkérdezi
      const sum = mergeQty({ q: existing.qty, u: existing.unit }, { q: round2(input.qty), u: input.unit }, gPerDbFor(name, await loadWeights(db)))
      if (!sum) return { kind: isPieceMass(input.unit, existing.unit) ? 'needWeight' : 'unitMismatch', existing }
      const item = { ...withUnit(existing, sum.u), qty: sum.q }
      await db.pantry.put(item)
      return { kind: 'merged', item }
    }
    const item: PantryItem = {
      id: crypto.randomUUID(), name, nameKey, qty: round2(input.qty), unit: input.unit, tags: [...input.tags], createdAt: stamp(), fav: false, kind: input.kind ?? 'kaja',
    }
    await db.pantry.add(item)
    return { kind: 'added', item }
  })
}

const tables = (db: AppDb) => [db.pantry, db.list, db.settings, db.groups, db.learned]

/** „Mindig legyen itthon”: ha a minimum alá esett és még nincs a listán, felírja. */
async function restock(db: AppDb, item: PantryItem): Promise<boolean> {
  const missing = restockQty(item.qty, item.min)
  if (missing === null || (await isOnList(db, item.nameKey))) return false
  await addToList(db, { name: item.name, qty: missing, unit: item.unit, source: { kind: 'kézi', label: 'kézi', qty: missing, unit: item.unit } })
  return true
}

export type QtyResult = { item: PantryItem; ranOut: boolean; listed: boolean }

export async function setQty(db: AppDb, id: string, qty: number): Promise<QtyResult> {
  return db.transaction('rw', tables(db), async () => {
    const old = await db.pantry.get(id)
    if (!old) throw new Error('nincs ilyen tétel')
    if (!Number.isFinite(qty)) throw new Error('rossz mennyiség')
    const item = { ...old, qty: round2(Math.min(old.unit === 'van' ? 1 : Infinity, Math.max(0, qty))) }
    await db.pantry.put(item)
    const listed = item.qty < old.qty ? await restock(db, item) : false
    return { item, ranOut: old.qty > 0 && item.qty === 0, listed }
  })
}

/** A mennyiséget a tárolt értékhez képest változtatja, így a gyors egymás utáni koppintások nem vesznek el. */
export async function changeQty(db: AppDb, id: string, delta: number): Promise<QtyResult> {
  return db.transaction('rw', tables(db), async () => {
    const old = await db.pantry.get(id)
    if (!old) throw new Error('nincs ilyen tétel')
    return setQty(db, id, old.qty + delta)
  })
}

/** A mennyiség és az egység átírása a részletekben („van”-ra is). */
export async function setAmount(db: AppDb, id: string, qty: number, unit: Unit): Promise<QtyResult> {
  return db.transaction('rw', tables(db), async () => {
    if (!Number.isFinite(qty)) throw new Error('rossz mennyiség')
    const old = await patch(db, id, (p) => withUnit(p, unit))
    const item = { ...old, qty: round2(Math.max(0, qty)) }
    await db.pantry.put(item)
    return { item, ranOut: old.qty > 0 && item.qty === 0, listed: await restock(db, item) }
  })
}

async function patch(db: AppDb, id: string, f: (p: PantryItem) => PantryItem): Promise<PantryItem> {
  return db.transaction('rw', db.pantry, async () => {
    const old = await db.pantry.get(id)
    if (!old) throw new Error('nincs ilyen tétel')
    const item = f(old)
    await db.pantry.put(item)
    return item
  })
}

export const setKind = (db: AppDb, id: string, kind: Kind) => patch(db, id, (p) => ({ ...p, kind }))

export const toggleFav = (db: AppDb, id: string) => patch(db, id, (p) => ({ ...p, fav: !p.fav }))

/** A tétel helyei; az első helyként megjegyződik. */
export async function setTags(db: AppDb, id: string, tags: Tag[]): Promise<PantryItem> {
  return db.transaction('rw', [db.pantry, db.learned], async () => {
    const item = await patch(db, id, (p) => ({ ...p, tags }))
    if (tags[0]) await learn(db, item.name, { place: tags[0] })
    return item
  })
}

/** Egy hely be- vagy kikapcsolása a tárolt címkékből; az utolsó helyet nem veszi le ('last'). */
export async function toggleTag(db: AppDb, id: string, t: Tag): Promise<PantryItem | 'last'> {
  return db.transaction('rw', [db.pantry, db.learned], async () => {
    const cur = await db.pantry.get(id)
    if (!cur) throw new Error('nincs ilyen tétel')
    const on = cur.tags.includes(t)
    if (on && cur.tags.length === 1) return 'last'
    return setTags(db, id, on ? cur.tags.filter((x) => x !== t) : [...cur.tags, t])
  })
}

export const setExp = (db: AppDb, id: string, exp: string | undefined) =>
  patch(db, id, ({ exp: _old, ...p }) => (exp && isIsoDate(exp) ? { ...p, exp } : p))

export async function setMin(db: AppDb, id: string, min: number | undefined): Promise<{ item: PantryItem; listed: boolean }> {
  return db.transaction('rw', tables(db), async () => {
    const item = await patch(db, id, ({ min: _old, ...p }) => (min !== undefined && Number.isFinite(min) && round2(min) > 0 ? { ...p, min: round2(min) } : p))
    // ha a minimumot emeli, a listán már ott lévő utántöltő sor is nőjön vele
    const missing = restockQty(item.qty, item.min)
    const open = await db.list.where('nameKey').equals(item.nameKey).filter((x) => !x.done).first()
    if (open && missing !== null && missing > open.qty && open.unit === item.unit && open.sources.length === 1 && open.sources[0].kind === 'kézi') {
      await db.list.put({ ...open, qty: missing, sources: [{ ...open.sources[0], qty: missing }] })
      return { item, listed: false }
    }
    return { item, listed: await restock(db, item) }
  })
}

/** A „legalább” léptetése a tárolt értékből, hogy a gyors koppintások ne vesszenek el; legkevesebb egy lépés. */
export async function stepMin(db: AppDb, id: string, delta: number): Promise<{ item: PantryItem; listed: boolean }> {
  return db.transaction('rw', tables(db), async () => {
    const cur = await db.pantry.get(id)
    if (!cur || cur.min === undefined) throw new Error('nincs minimum')
    return setMin(db, id, Math.max(stepFor(cur.unit), round2(cur.min + delta)))
  })
}

/** Törlés a készletből: a csoportokból is kikerül. A visszaadott adattal visszaállítható. */
export type PantryRemoved = { item: PantryItem; groupIds: string[] }

export async function deletePantry(db: AppDb, id: string): Promise<PantryRemoved> {
  return db.transaction('rw', db.pantry, db.groups, async () => {
    const item = await db.pantry.get(id)
    if (!item) throw new Error('nincs ilyen tétel')
    const groups = (await db.groups.toArray()).filter((g) => g.itemIds.includes(id))
    await db.groups.bulkPut(groups.map((g) => ({ ...g, itemIds: g.itemIds.filter((x) => x !== id) })))
    await db.pantry.delete(id)
    return { item, groupIds: groups.map((g) => g.id) }
  })
}

export async function restorePantry(db: AppDb, r: PantryRemoved): Promise<void> {
  await db.transaction('rw', db.pantry, db.groups, async () => {
    await db.pantry.put(r.item)
    for (const g of await db.groups.bulkGet(r.groupIds)) {
      // a közben törölt csoportot nem hozzuk vissza
      if (g && !g.itemIds.includes(r.item.id)) await db.groups.put({ ...g, itemIds: [...g.itemIds, r.item.id] })
    }
  })
}
