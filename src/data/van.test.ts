import { ingredientStock } from '../domain/recipe-stock'
import { cookRecipe } from './cook'
import { AppDb } from './db'
import { addToList, buyItem, dropRef, listItems, unbuyItem } from './list'
import { addPantry, changeQty, setAmount, setMin } from './pantry'
import { saveRecipe } from './recipes'

let db: AppDb
beforeEach(() => { db = new AppDb('t-' + crypto.randomUUID()) })
afterEach(() => db.delete())

const add = (qty: number, unit: 'van' | 'kg' | 'db' | 'g') => addPantry(db, { name: 'só', qty, unit, tags: ['Kamra'] })
const home = async () => (await db.pantry.toArray()).map((p) => [p.qty, p.unit])
const k = { kind: 'kézi', label: 'kézi' } as const

test('van + bármi: van marad; elfogyott + új: az új lesz; ismert + van: az ismert marad', async () => {
  await add(1, 'van'); await add(2, 'kg')
  expect(await home()).toEqual([[1, 'van']])
  const id = (await db.pantry.toArray())[0].id
  // a + nem halmozza, a − elfogyottra teszi
  await changeQty(db, id, 1); expect(await home()).toEqual([[1, 'van']])
  expect((await changeQty(db, id, -1)).ranOut).toBe(true)
  await add(2, 'kg'); expect(await home()).toEqual([[2, 'kg']])
  await add(1, 'van'); expect(await home()).toEqual([[2, 'kg']])
})

test('a tétel mennyisége és egysége átírható, a „legalább” vele megy', async () => {
  await add(2, 'kg')
  const { id } = (await db.pantry.toArray())[0]
  await setMin(db, id, 1)
  expect((await setAmount(db, id, 500, 'g')).item).toMatchObject({ qty: 500, unit: 'g', min: 1000 })
  expect((await listItems(db))[0]).toMatchObject({ qty: 500, unit: 'g' })
  expect((await setAmount(db, id, 1, 'van')).item).toMatchObject({ qty: 1, unit: 'van', min: 1 })
})

test('a recept úgy veszi, hogy van elég; főzéskor nem von le', async () => {
  await add(1, 'van')
  expect(ingredientStock({ name: 'Só', qty: 5, unit: 'kg' }, 5, await db.pantry.toArray())).toEqual({ ok: true, note: 'Van itthon', missing: null })
  const r = await saveRecipe(db, { name: 'A', category: 'Főétel', minutes: null, servings: 1, ingredients: [{ name: 'só', qtyText: '1 kg' }], steps: [] })
  if (!r.ok) throw new Error()
  expect((await cookRecipe(db, r.recipe.id, 1, '2026-12-15')).used).toEqual([])
  expect(await home()).toEqual([[1, 'van']])
})

test('megvétel és visszavonás: ami már itthon volt, az megmarad', async () => {
  await add(1, 'van')
  const { item } = await addToList(db, { name: 'só', qty: 1, unit: 'van', source: { ...k, qty: 1, unit: 'van' } })
  await buyItem(db, item.id, { qty: 1, unit: 'van', place: 'Kamra' })
  await unbuyItem(db, item.id)
  expect(await home()).toEqual([[1, 'van']])
  // ismert készlethez „van” vétele sem változtat, a visszavonás se
  const id = (await db.pantry.toArray())[0].id
  await setAmount(db, id, 2, 'kg')
  await buyItem(db, item.id, { qty: 1, unit: 'van', place: 'Kamra' }); await unbuyItem(db, item.id)
  expect(await home()).toEqual([[2, 'kg']])
})

test('új tétel „van” vétele visszavonva eltűnik', async () => {
  const { item } = await addToList(db, { name: 'só', qty: 1, unit: 'van', source: { ...k, qty: 1, unit: 'van' } })
  await buyItem(db, item.id, { qty: 1, unit: 'van', place: 'Kamra' })
  await unbuyItem(db, item.id)
  expect(await home()).toEqual([])
})

test('a listán a „van” nem halmozódik, és egy forrás levételekor megmarad', async () => {
  await addToList(db, { name: 'só', qty: 1, unit: 'van', source: { ...k, qty: 1, unit: 'van' } })
  await addToList(db, { name: 'só', qty: 1, unit: 'van', source: { kind: 'recept', label: 'A', ref: 'recept:a', qty: 1, unit: 'van' } })
  expect((await listItems(db)).map((x) => [x.qty, x.unit])).toEqual([[1, 'van']])
  await dropRef(db, 'recept:a')
  expect((await listItems(db)).map((x) => [x.qty, x.sources.length])).toEqual([[1, 1]])
})
