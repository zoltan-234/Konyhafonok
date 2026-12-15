import { openDb, type AppDb, type MenuSlot, type Recipe } from './db'
import { addToList, buyItem, listItems, listedRefs } from './list'
import { addPantry } from './pantry'
import { deleteRecipe, restoreRecipe } from './recipes'
import {
  clearSlot, deleteMenu, LEFTOVER, listMenus, listPeriodMissing, loadMenu, menuRef, periodListed, periodMissing, restoreMenu,
  restoreWeek, saveMenu, setSlot, slotKey, slotsBetween,
} from './menu'
import { normalize } from '../domain/format'
import type { Unit } from '../domain/units'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

const rec = (id: string, name: string, ings: [string, number, string][]): Recipe => ({
  id, name, nameKey: normalize(name), category: 'Főétel', minutes: 30, servings: 4, note: '', steps: [], createdAt: 0,
  ingredients: ings.map(([n, qty, unit]) => ({ name: n, qty, unit })),
})
const csirke = rec('csirke', 'Paprikás csirke', [['Csirkecomb', 1, 'kg'], ['Vöröshagyma', 2, 'db'], ['Tejföl', 4, 'dl'], ['Zöldpaprika', 2, 'db']])
const lecso = rec('lecso', 'Lecsó', [['Zöldpaprika', 6, 'db'], ['Paradicsom', 4, 'db'], ['Vöröshagyma', 2, 'db'], ['Tojás', 3, 'db']])
const home = (): Promise<unknown> => Promise.all(([['Csirkecomb', 1.2, 'kg'], ['Vöröshagyma', 5, 'db'], ['Tejföl', 1, 'dl'], ['Tojás', 10, 'db']] as [string, number, Unit][])
  .map(([name, qty, unit]) => addPantry(d, { name, qty, unit, tags: ['Kamra'] })))
const slot = (date: string, meal: 'r' | 'e' | 'v', recipeId: string): MenuSlot => ({ key: slotKey(date, meal), date, meal, recipeId })
const row = async (name: string) => (await listItems(d)).find((x) => x.name === name)
const pantryNow = () => d.pantry.toArray()

beforeEach(async () => { await d.recipes.bulkPut([csirke, lecso]) })

test('összesítés: két recept összeadva, itthon levonva, maradék kimarad', async () => {
  await home()
  const m = periodMissing([slot('2026-12-07', 'e', csirke.id), slot('2026-12-08', 'e', lecso.id), slot('2026-12-08', 'v', LEFTOVER)], [csirke, lecso], await pantryNow())
  expect(m.find((x) => x.name === 'Zöldpaprika')).toMatchObject({ qty: 8, unit: 'db' })
  expect(m.find((x) => x.name === 'Tejföl')).toMatchObject({ qty: 3, unit: 'dl' })
  expect(m.find((x) => x.name === 'Paradicsom')).toMatchObject({ qty: 4, unit: 'db' })
  expect(m.find((x) => x.name === 'Vöröshagyma')).toBeUndefined()
  expect(m.find((x) => x.name === 'Zöldpaprika')!.parts).toEqual([
    { ref: menuRef(slotKey('2026-12-07', 'e')), label: 'Paprikás csirke', qty: 2 },
    { ref: menuRef(slotKey('2026-12-08', 'e')), label: 'Lecsó', qty: 6 },
  ])
})

test('a hiány a fogások között dátum szerint oszlik el', async () => {
  await addPantry(d, { name: 'Zöldpaprika', qty: 3, unit: 'db', tags: ['Kamra'] })
  const m = periodMissing([slot('2026-12-08', 'e', lecso.id), slot('2026-12-07', 'e', csirke.id)], [csirke, lecso], await pantryNow())
  // 8 kell, 3 van: 5 hiányzik; az első fogás (csirke, dec. 7.) 2-t kap, a lecsó 3-at
  expect(m.find((x) => x.name === 'Zöldpaprika')).toMatchObject({ qty: 5 })
  expect(m.find((x) => x.name === 'Zöldpaprika')!.parts.map((p) => p.qty)).toEqual([2, 3])
})

test('ugyanaz a recept kétszer, az egyik kikerül: csak az ő része jön le', async () => {
  await setSlot(d, '2026-12-07', 'e', lecso.id); await setSlot(d, '2026-12-09', 'v', lecso.id)
  expect(await listPeriodMissing(d, '2026-12-07', '2026-12-13')).toBe(4)
  expect((await row('Zöldpaprika'))?.qty).toBe(12)
  const old = await clearSlot(d, '2026-12-09', 'v')
  expect(old).toMatchObject({ recipeId: lecso.id })
  expect((await row('Zöldpaprika'))?.qty).toBe(6)
  expect(await slotsBetween(d, '2026-12-07', '2026-12-13')).toHaveLength(1)
})

test('fogás cseréje leveszi a régi részét', async () => {
  await setSlot(d, '2026-12-07', 'e', lecso.id)
  await listPeriodMissing(d, '2026-12-07', '2026-12-13')
  await setSlot(d, '2026-12-07', 'e', csirke.id)
  expect(await row('Paradicsom')).toBeUndefined()
})

test('kétszer Listára: nem duplázódik, a kézi sor megmarad', async () => {
  await addToList(d, { name: 'Zöldpaprika', qty: 1, unit: 'db', source: { kind: 'kézi', label: 'kézi', qty: 1, unit: 'db' } })
  await setSlot(d, '2026-12-07', 'e', lecso.id)
  await listPeriodMissing(d, '2026-12-07', '2026-12-13')
  const once = await listItems(d)
  await listPeriodMissing(d, '2026-12-07', '2026-12-13')
  expect((await listItems(d)).map((x) => [x.name, x.qty])).toEqual(once.map((x) => [x.name, x.qty]))
  expect((await row('Zöldpaprika'))?.qty).toBe(7)
  const miss = periodMissing(await slotsBetween(d, '2026-12-07', '2026-12-13'), [csirke, lecso], [])
  expect(periodListed(miss, listedRefs(await listItems(d)))).toBe(true)
  const row1 = await row('Tojás')
  await buyItem(d, row1!.id, { qty: 3, unit: 'db', place: 'Hűtő' })
  expect(periodListed(miss, listedRefs(await listItems(d)))).toBe(false)
})

test('mentett menü: mentés, betöltés másik hétre, visszavonás', async () => {
  expect(await saveMenu(d, ' ', '2026-12-07')).toBe('noName')
  expect(await saveMenu(d, 'Szokásos hét', '2026-12-07')).toBe('empty')
  await setSlot(d, '2026-12-07', 'e', csirke.id); await setSlot(d, '2026-12-08', 'v', LEFTOVER)
  const m = await saveMenu(d, 'Szokásos hét', '2026-12-07')
  expect(m).toMatchObject({ name: 'Szokásos hét', days: { '0-e': csirke.id, '1-v': LEFTOVER } })
  await saveMenu(d, 'szokásos hét', '2026-12-07')
  expect(await listMenus(d)).toHaveLength(1)
  await setSlot(d, '2026-12-16', 'e', lecso.id)
  const old = await loadMenu(d, (await listMenus(d))[0].id, '2026-12-14')
  expect(old.map((s) => s.recipeId)).toEqual([lecso.id])
  expect((await slotsBetween(d, '2026-12-14', '2026-12-20')).map((s) => [s.date, s.meal, s.recipeId])).toEqual([['2026-12-14', 'e', csirke.id], ['2026-12-15', 'v', LEFTOVER]])
  await restoreWeek(d, '2026-12-14', old)
  expect((await slotsBetween(d, '2026-12-14', '2026-12-20')).map((s) => s.recipeId)).toEqual([lecso.id])
  const gone = await deleteMenu(d, (await listMenus(d))[0].id)
  expect(await listMenus(d)).toHaveLength(0)
  await restoreMenu(d, gone)
  expect(await listMenus(d)).toHaveLength(1)
})

test('törölt recept kikerül a menüből, visszaállításkor visszajön; betöltéskor kimarad', async () => {
  await setSlot(d, '2026-12-07', 'e', lecso.id); await setSlot(d, '2026-12-08', 'e', csirke.id)
  const m = await saveMenu(d, 'Hét', '2026-12-07')
  await listPeriodMissing(d, '2026-12-07', '2026-12-13')
  const saved = await deleteRecipe(d, lecso.id)
  expect(saved.slots.map((s) => s.date)).toEqual(['2026-12-07'])
  expect((await slotsBetween(d, '2026-12-07', '2026-12-13')).map((s) => s.recipeId)).toEqual([csirke.id])
  expect(await row('Paradicsom')).toBeUndefined()
  if (typeof m === 'string') throw new Error('nem mentett')
  await loadMenu(d, m.id, '2026-12-14')
  expect((await slotsBetween(d, '2026-12-14', '2026-12-20')).map((s) => s.recipeId)).toEqual([csirke.id])
  await restoreRecipe(d, saved)
  expect((await slotsBetween(d, '2026-12-07', '2026-12-13')).map((s) => s.recipeId)).toEqual([lecso.id, csirke.id])
})

test('reggeli a nap elején', async () => {
  await setSlot(d, '2026-12-07', 'v', lecso.id); await setSlot(d, '2026-12-07', 'r', csirke.id); await setSlot(d, '2026-12-07', 'e', lecso.id)
  expect((await slotsBetween(d, '2026-12-07', '2026-12-07')).map((s) => s.meal)).toEqual(['r', 'e', 'v'])
})

test('kikapcsolt étkezés nem kerül a hiányzók közé', async () => {
  await setSlot(d, '2026-12-07', 'e', lecso.id); await setSlot(d, '2026-12-07', 'v', csirke.id)
  await listPeriodMissing(d, '2026-12-07', '2026-12-13', ['v'])
  const labels = new Set((await listItems(d)).flatMap((i) => i.sources.map((x) => x.label)))
  expect([...labels]).toEqual(['Paprikás csirke'])
})
