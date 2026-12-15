import { isIsoDate } from '../domain/dates'
import { capitalize, normalize, round2 } from '../domain/format'
import type { Dept } from '../domain/depts'
import { defaultListUnit } from '../domain/list-text'
import type { Tag } from '../domain/tags'
import { addQty, canConvert, convert, type Unit } from '../domain/units'
import { convertWith, gPerDbFor } from '../domain/weights'
import { loadWeights } from './weights'
import { stamp, type AppDb, type ListItem, type PantryItem, type Source } from './db'
import { DEPT_PLACE, guessFor, learn } from './learned'
import { addPantry, changeQty } from './pantry'
import { getShopOrder } from './settings'
import type { MissingItem } from '../domain/recipe-stock'

const tables = (db: AppDb) => [db.list, db.pantry, db.settings, db.groups, db.learned]

/** Ha a részleg vagy a hely eltér a sorétól, megjegyzi. */
async function learnChange(db: AppDb, old: ListItem, dept: Dept, place: Tag) {
  const patch: { dept?: Dept; place?: Tag } = {}
  if (dept !== old.dept) patch.dept = dept
  if (place !== old.place) patch.place = place
  if (patch.dept || patch.place) await learn(db, old.name, patch)
}

export async function listItems(db: AppDb): Promise<ListItem[]> {
  const [items, order] = await Promise.all([db.list.toArray(), getShopOrder(db)])
  const rank = (x: ListItem) => order.indexOf(x.dept)
  return items.sort((a, b) => rank(a) - rank(b) || a.createdAt - b.createdAt)
}

export async function isOnList(db: AppDb, nameKey: string): Promise<boolean> {
  return (await db.list.where('nameKey').equals(nameKey).filter((x) => !x.done).count()) > 0
}

export async function addToList(
  db: AppDb,
  input: { name: string; qty: number; unit: Unit | null; source: Source },
): Promise<{ kind: 'added' | 'merged'; item: ListItem; known: boolean }> {
  const name = capitalize(input.name)
  const nameKey = normalize(name)
  return db.transaction('rw', tables(db), async () => {
    const same = await db.list.where('nameKey').equals(nameKey).filter((x) => !x.done).toArray()
    const old = same.find((x) => input.unit === null || canConvert(input.unit, x.unit))
    if (old) {
      const unit = input.unit ?? old.unit
      const sum = addQty({ q: old.qty, u: old.unit }, { q: input.qty, u: unit })!
      const item: ListItem = { ...old, qty: sum.q, unit: sum.u, sources: [...old.sources, { ...input.source, qty: round2(input.qty), unit }] }
      await db.list.put(item)
      return { kind: 'merged', item, known: true }
    }
    const { dept, place, known } = await guessFor(db, name)
    const unit = input.unit ?? defaultListUnit(dept)
    const item: ListItem = {
      id: crypto.randomUUID(), name, nameKey, qty: round2(input.qty), unit, dept, place,
      sources: [{ ...input.source, qty: round2(input.qty), unit }], done: false, createdAt: stamp(),
    }
    await db.list.add(item)
    return { kind: 'added', item, known }
  })
}

/** „Csak a mennyiséget írom át”: a források egy kézi forrásra cserélődnek. */
export async function updateListItem(db: AppDb, id: string, patch: { qty: number; unit: Unit; place: Tag; dept?: Dept }): Promise<ListItem> {
  return db.transaction('rw', [db.list, db.learned], async () => {
    const old = await db.list.get(id)
    if (!old) throw new Error('nincs ilyen tétel')
    const qty = round2(patch.qty)
    const dept = patch.dept ?? old.dept
    await learnChange(db, old, dept, patch.place)
    const item: ListItem = { ...old, qty, unit: patch.unit, dept, place: patch.place, sources: [{ kind: 'kézi', label: 'kézi', qty, unit: patch.unit }] }
    await db.list.put(item)
    return item
  })
}

/** A részleg javítása a listán: a hely a részleg alapértelmezett helye lesz, mindkettő megjegyződik. */
export async function setListDept(db: AppDb, id: string, dept: Dept): Promise<ListItem> {
  return db.transaction('rw', [db.list, db.learned], async () => {
    const old = await db.list.get(id)
    if (!old) throw new Error('nincs ilyen tétel')
    const item: ListItem = { ...old, dept, place: DEPT_PLACE[dept] }
    await learn(db, old.name, { dept, place: item.place })
    await db.list.put(item)
    return item
  })
}

export async function removeListItems(db: AppDb, ids: string[]): Promise<ListItem[]> {
  return db.transaction('rw', db.list, async () => {
    const gone = (await db.list.bulkGet(ids)).filter((x): x is ListItem => !!x)
    await db.list.bulkDelete(ids)
    return gone
  })
}

export async function restoreListItems(db: AppDb, items: ListItem[]): Promise<void> {
  await db.list.bulkPut(items)
}

export async function removeFromListByName(db: AppDb, nameKey: string): Promise<ListItem[]> {
  return db.transaction('rw', db.list, async () => {
    const gone = await db.list.where('nameKey').equals(nameKey).filter((x) => !x.done).toArray()
    await db.list.bulkDelete(gone.map((x) => x.id))
    return gone
  })
}

export async function buyItem(
  db: AppDb,
  id: string,
  input: { qty: number; unit: Unit; place: Tag; exp?: string; dept?: Dept },
): Promise<{ kind: 'bought'; pantry: PantryItem } | { kind: 'unitMismatch' | 'needWeight'; existing: PantryItem }> {
  return db.transaction('rw', tables(db), async () => {
    const item = await db.list.get(id)
    if (!item) throw new Error('nincs ilyen tétel')
    if (item.done) throw new Error('már megvetted')
    const dept = input.dept ?? item.dept
    const before = await db.pantry.where('nameKey').equals(item.nameKey).first()
    const r = await addPantry(db, { name: item.name, qty: input.qty, unit: input.unit, tags: [input.place], kind: dept === 'Háztartás' ? 'haztartas' : 'kaja' })
    if (r.kind === 'unitMismatch' || r.kind === 'needWeight') return r
    const exp = input.exp && isIsoDate(input.exp) ? input.exp : undefined
    let pantry = r.item
    // a választott hely a meglévő tételhez is hozzákerül
    if (!pantry.tags.includes(input.place)) {
      pantry = { ...pantry, tags: [...pantry.tags, input.place] }
      await db.pantry.put(pantry)
    }
    if (exp) {
      // a még meglévő régebbi adag lejárata a fontosabb
      const keep = before && before.qty > 0 && before.exp && before.exp < exp ? before.exp : exp
      pantry = { ...pantry, exp: keep }
      await db.pantry.put(pantry)
    }
    await learnChange(db, item, dept, input.place)
    await db.list.put({
      ...item, dept, place: input.place, done: true,
      bought: { qty: input.qty, unit: input.unit, place: input.place, exp, pantryId: pantry.id, created: r.kind === 'added', prevExp: before?.exp,
        // ismeretlen mennyiségnél a meglévő készlet nem változott: visszavételkor se csökkenjen
        ...(before && before.qty > 0 && (before.unit === 'van' || input.unit === 'van') ? { same: true } : {}),
      },
    })
    return { kind: 'bought', pantry }
  })
}

/** A pipa visszavétele: előbb visszakerül a listára, utána a megvett mennyiség lejön a készletből. */
export async function unbuyItem(db: AppDb, id: string): Promise<ListItem> {
  return db.transaction('rw', tables(db), async () => {
    const old = await db.list.get(id)
    if (!old) throw new Error('nincs ilyen tétel')
    const { bought, ...rest } = old
    const item: ListItem = { ...rest, done: false }
    await db.list.put(item)
    const home = bought && (await db.pantry.get(bought.pantryId))
    const back = bought?.same ? 0 : bought && home ? convertWith(bought.qty, bought.unit, home.unit, gPerDbFor(home.name, await loadWeights(db))) : null
    if (bought && home && back !== null) {
      const r = await changeQty(db, home.id, -back)
      // amit a vétel óta kedvencnek vagy „legalább”-osnak jelölt, vagy csoportba tett, az 0-val megmarad
      const marked = r.item.fav || r.item.min !== undefined || (await db.groups.toArray()).some((g) => g.itemIds.includes(home.id))
      if (bought.created && r.item.qty === 0 && !marked) await db.pantry.delete(home.id)
      else if (bought.exp) {
        const { exp: _e, ...rest } = r.item
        await db.pantry.put(bought.prevExp ? { ...rest, exp: bought.prevExp } : rest)
      }
    }
    return item
  })
}

export async function buyAll(db: AppDb): Promise<{ bought: number; skipped: number }> {
  return db.transaction('rw', tables(db), async () => {
    let bought = 0, skipped = 0
    for (const x of await listItems(db)) {
      if (x.done) continue
      const r = await buyItem(db, x.id, { qty: x.qty, unit: x.unit, place: x.place })
      if (r.kind === 'bought') bought++
      else skipped++
    }
    return { bought, skipped }
  })
}

export async function clearList(db: AppDb): Promise<ListItem[]> {
  return db.transaction('rw', db.list, async () => {
    const all = await db.list.toArray()
    await db.list.clear()
    return all
  })
}

/** Egy recept vagy fogás hiányzói a listára, a forrás ref-jével; a felvett tételek számát adja. */
export async function addMissingToList(
  db: AppDb,
  items: MissingItem[],
  source: { kind: 'recept' | 'menü'; label: string; ref: string },
): Promise<number> {
  return db.transaction('rw', tables(db), async () => {
    // a korábbi rész le, így a gyors dupla koppintás sem duplázza
    for (const m of items) await dropRef(db, source.ref, normalize(m.name))
    for (const m of items) await addToList(db, { name: m.name, qty: m.qty, unit: m.unit, source: { ...source, qty: m.qty, unit: m.unit ?? 'db' } })
    return items.length
  })
}

/** Leveszi a listáról egy recept vagy fogás részét (csak a még nem megvett sorokból). */
export async function dropRef(db: AppDb, ref: string, nameKey?: string): Promise<void> {
  await db.transaction('rw', db.list, async () => {
    const rows = await db.list.filter((x) => !x.done && (!nameKey || x.nameKey === nameKey) && x.sources.some((s) => s.ref === ref)).toArray()
    for (const x of rows) {
      const mine = x.sources.filter((s) => s.ref === ref)
      const rest = x.sources.filter((s) => s.ref !== ref)
      const minus = mine.reduce((a, s) => a + (canConvert(s.unit, x.unit) ? convert(s.qty, s.unit, x.unit) : 0), 0)
      const qty = x.unit === 'van' ? 1 : round2(x.qty - minus)
      if (!rest.length || qty <= 0) await db.list.delete(x.id)
      else await db.list.put({ ...x, qty, sources: rest })
    }
  })
}

/** „ref|nameKey” minden még nem megvett sor minden ref-es forrására. */
export function listedRefs(items: ListItem[]): Set<string> {
  return new Set(items.filter((x) => !x.done).flatMap((x) => x.sources.flatMap((s) => (s.ref ? [`${s.ref}|${x.nameKey}`] : []))))
}

export const recipeRef = (id: string) => `recept:${id}`
