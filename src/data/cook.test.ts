import { openDb, type AppDb, type Recipe } from './db'
import { cookRecipe, undoCook } from './cook'
import { addToList, listItems } from './list'
import { addPantry, changeQty, listPantry, setMin } from './pantry'
import { getRecipe } from './recipes'
import { setWeight } from './weights'
import type { Unit } from '../domain/units'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

const csirke: Recipe = {
  id: 'csirke', name: 'Paprikás csirke', nameKey: 'paprikas csirke', category: 'Főétel', minutes: 55, servings: 4, note: '', steps: [], createdAt: 0,
  ingredients: [
    { name: 'Csirkecomb', qty: 1, unit: 'kg' }, { name: 'Vöröshagyma', qty: 2, unit: 'db' },
    { name: 'Pirospaprika', qty: 2, unit: 'ek' }, { name: 'Tejföl', qty: 4, unit: 'dl' },
  ],
}
const put = (name: string, qty: number, unit: Unit) => addPantry(d, { name, qty, unit, tags: ['Kamra'] })
async function stock() {
  await d.recipes.put(csirke)
  await put('Csirkecomb', 1.2, 'kg'); await put('Vöröshagyma', 5, 'db'); await put('Pirospaprika', 3, 'tasak'); await put('Tejföl', 1, 'dl')
}
const qtys = async () => Object.fromEntries((await listPantry(d)).map((p) => [p.name, p.qty]))

test('megfőztem: levonás átváltással, nulla alá nem', async () => {
  await stock()
  const r = await cookRecipe(d, csirke.id, 4, '2026-12-13')
  expect(r.used).toEqual(['csirkecomb 1 kg', 'vöröshagyma 2 db', 'tejföl 1 dl'])
  expect(await qtys()).toEqual({ Csirkecomb: 0.2, Vöröshagyma: 3, Pirospaprika: 3, Tejföl: 0 })
  expect((await getRecipe(d, csirke.id))?.lastCooked).toBe('2026-12-13')
})

test('adagolva és más egységben is', async () => {
  await stock()
  const r = await cookRecipe(d, csirke.id, 2, '2026-12-13')
  expect(r.used).toEqual(['csirkecomb 0,5 kg', 'vöröshagyma 1 db', 'tejföl 1 dl'])
  expect((await qtys()).Csirkecomb).toBe(0.7)
})

test('visszavonás: régi készlet, a minimum miatt felírt sor eltűnik, a régi lista marad', async () => {
  await stock()
  const hagyma = (await listPantry(d)).find((p) => p.name === 'Vöröshagyma')!
  await setMin(d, hagyma.id, 4)
  await addToList(d, { name: 'Kenyér', qty: 1, unit: 'db', source: { kind: 'kézi', label: 'kézi', qty: 1, unit: 'db' } })
  const r = await cookRecipe(d, csirke.id, 4, '2026-12-13')
  expect((await listItems(d)).map((x) => x.name).sort()).toEqual(['Kenyér', 'Vöröshagyma'])
  await undoCook(d, r.undo)
  expect((await listItems(d)).map((x) => x.name)).toEqual(['Kenyér'])
  expect(await qtys()).toEqual({ Csirkecomb: 1.2, Vöröshagyma: 5, Pirospaprika: 3, Tejföl: 1 })
  expect((await getRecipe(d, csirke.id))?.lastCooked).toBeUndefined()
})

test('nincs mit levonni', async () => {
  await d.recipes.put(csirke)
  expect((await cookRecipe(d, csirke.id, 4, '2026-12-13')).used).toEqual([])
})

test('háztartási tételből nem von le', async () => {
  await d.recipes.put({ ...csirke, ingredients: [{ name: 'Szivacs', qty: 1, unit: 'db' }] })
  await addPantry(d, { name: 'Szivacs', qty: 3, unit: 'db', tags: ['Szekrény'], kind: 'haztartas' })
  expect((await cookRecipe(d, csirke.id, 4, '2026-12-13')).used).toEqual([])
})

test('ugyanaz a hozzávaló kétszer: a visszavonás az eredetit adja vissza', async () => {
  await d.recipes.put({ ...csirke, ingredients: [{ name: 'Tojás', qty: 2, unit: 'db' }, { name: 'tojás', qty: 3, unit: 'db' }] })
  await put('Tojás', 10, 'db')
  const r = await cookRecipe(d, csirke.id, 4, '2026-12-13')
  expect((await qtys()).Tojás).toBe(5)
  await undoCook(d, r.undo)
  expect((await qtys()).Tojás).toBe(10)
})

test('késői visszavonás: a közben vett mennyiség és a megvett sor megmarad', async () => {
  await d.recipes.put({ ...csirke, ingredients: [{ name: 'Csirkecomb', qty: 1, unit: 'kg' }] })
  await put('Csirkecomb', 1.2, 'kg')
  const id = (await listPantry(d))[0].id
  await setMin(d, id, 0.5)
  const r = await cookRecipe(d, csirke.id, 4, '2026-12-13')
  expect(r.undo.addedListIds).toHaveLength(1)
  await d.list.update(r.undo.addedListIds[0], { done: true })
  await changeQty(d, id, 0.5)
  const now = (await qtys()).Csirkecomb
  await undoCook(d, r.undo)
  expect((await qtys()).Csirkecomb).toBe(Math.round((now + 1) * 100) / 100)
  expect(await listItems(d)).toHaveLength(1)
})

test('megfőztem: darabban vezetett krumpliból kilóra', async () => {
  await d.recipes.put({ ...csirke, id: 'k', ingredients: [{ name: 'Krumpli', qty: 1, unit: 'kg' }] })
  await put('Krumpli', 6, 'db')
  const { undo, used } = await cookRecipe(d, 'k', 4, '2026-12-13')
  expect(used).toEqual(['krumpli 1 kg'])
  expect((await qtys()).Krumpli).toBe(1)
  await undoCook(d, undo)
  expect((await qtys()).Krumpli).toBe(6)
})

test('megfőztem: a megjegyzett darabsúllyal', async () => {
  await d.recipes.put({ ...csirke, id: 'c', ingredients: [{ name: 'Cukkini', qty: 60, unit: 'dkg' }] })
  await put('Cukkini', 3, 'db')
  await cookRecipe(d, 'c', 4, '2026-12-13')
  expect((await qtys()).Cukkini).toBe(3)
  await setWeight(d, 'Cukkini', 300)
  await cookRecipe(d, 'c', 4, '2026-12-13')
  expect((await qtys()).Cukkini).toBe(1)
})
