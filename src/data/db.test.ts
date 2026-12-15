import Dexie from 'dexie'
import { DEPTS } from '../domain/depts'
import { openDb, type AppDb } from './db'
import { DEFAULT_EXP_DAYS, getSetting, getShopOrder, setSetting } from './settings'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

test('az 1-es verzió adata megmarad', async () => {
  const name = 't-' + crypto.randomUUID()
  const old = new Dexie(name); old.version(1).stores({ pantry: 'id, nameKey, createdAt' })
  await old.table('pantry').add({ id: 'a', name: 'Liszt', nameKey: 'liszt', qty: 2, unit: 'kg', tags: ['Száraz'], createdAt: 1 }); old.close()
  const n = openDb(name)
  expect(await n.pantry.get('a')).toMatchObject({ name: 'Liszt', qty: 2, fav: false })
  expect(await n.list.count()).toBe(0); n.close()
})

test('bolti sorrend: alapból a DEPTS, mentve a mentett, a hiányzó a végére', async () => {
  expect(await getShopOrder(d)).toEqual([...DEPTS])
  await setSetting(d, 'shopOrder', ['Italok', 'Zöldség', 'Nincsilyen'])
  expect(await getShopOrder(d)).toEqual(['Italok', 'Zöldség', 'Gyümölcs', 'Pékáru', 'Hús', 'Tejtermék', 'Fűszer', 'Egyéb', 'Háztartás'])
})

test('lejárati napok alapértéke 3', async () => {
  expect(await getSetting(d, 'expDays', DEFAULT_EXP_DAYS)).toBe(3)
  await setSetting(d, 'expDays', 5)
  expect(await getSetting(d, 'expDays', DEFAULT_EXP_DAYS)).toBe(5)
})

test('új készlettétel fav: false', async () => {
  const { addPantry } = await import('./pantry')
  const r = await addPantry(d, { name: 'Só', qty: 1, unit: 'csomag', tags: [] })
  if (!('item' in r)) throw new Error('x')
  expect(r.item.fav).toBe(false)
})

test('a 2-es verzió adata megmarad', async () => {
  const name = 't-' + crypto.randomUUID()
  const old = new Dexie(name)
  old.version(1).stores({ pantry: 'id, nameKey, createdAt' })
  old.version(2).stores({ pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key' })
  await old.table('pantry').add({ id: 'a', name: 'Liszt', nameKey: 'liszt', qty: 2, unit: 'kg', tags: ['Száraz'], createdAt: 1, fav: true })
  await old.table('list').add({ id: 'l', name: 'Tej', nameKey: 'tej', qty: 1, unit: 'l', dept: 'Tejtermék', place: 'Hűtő', sources: [], done: false, createdAt: 2 })
  old.close()
  const n = openDb(name)
  expect(await n.pantry.get('a')).toMatchObject({ name: 'Liszt', fav: true })
  expect(await n.list.get('l')).toMatchObject({ name: 'Tej' })
  expect(await n.recipes.count()).toBe(0); expect(await n.learned.count()).toBe(0); expect(await n.photos.count()).toBe(0)
  n.close()
})

test('v3→v4: a készlet kaja lesz, az új táblák üresek', async () => {
  const name = 't-' + crypto.randomUUID()
  const old = new Dexie(name)
  old.version(3).stores({
    pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key',
    learned: 'nameKey', recipes: 'id, nameKey, createdAt', photos: 'id',
  })
  await old.table('pantry').add({ id: 'a', name: 'Liszt', nameKey: 'liszt', qty: 2, unit: 'kg', tags: ['Száraz'], createdAt: 1, fav: false })
  old.close()
  const n = openDb(name)
  expect(await n.pantry.get('a')).toMatchObject({ name: 'Liszt', kind: 'kaja' })
  expect(await n.menu.count()).toBe(0); expect(await n.menus.count()).toBe(0)
  n.close()
})

test('v4→v5: az adat megmarad, az időzítők táblája üres', async () => {
  const name = 't-' + crypto.randomUUID()
  const old = new Dexie(name)
  old.version(4).stores({
    pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key',
    learned: 'nameKey', recipes: 'id, nameKey, createdAt', photos: 'id',
    menu: 'key, date, recipeId', menus: 'id, nameKey',
  })
  await old.table('pantry').add({ id: 'a', name: 'Liszt', nameKey: 'liszt', qty: 2, unit: 'kg', tags: ['Száraz'], createdAt: 1, fav: false, kind: 'kaja' })
  await old.table('menu').add({ key: '2026-12-07-e', date: '2026-12-07', meal: 'e', recipeId: 'r' })
  old.close()
  const n = openDb(name)
  expect(await n.pantry.get('a')).toMatchObject({ name: 'Liszt', kind: 'kaja' })
  expect(await n.menu.count()).toBe(1)
  expect(await n.timers.count()).toBe(0)
  n.close()
})
