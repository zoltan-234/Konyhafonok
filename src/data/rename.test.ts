import { AppDb } from './db'
import { addToList, buyItem, listItems, unbuyItem } from './list'
import { addPantry } from './pantry'
import { saveRecipe } from './recipes'
import { nameUses, renameUses } from './rename'
import { saveGroup } from './groups'
import { addWord, listWords, mergeWord } from './words'
import type { Unit } from '../domain/units'

let db: AppDb
beforeEach(() => { db = new AppDb('t-' + crypto.randomUUID()) })
afterEach(() => db.delete())
const home = (name: string, qty: number, unit: Unit, tag: 'Kamra' | 'Polc' = 'Kamra') => addPantry(db, { name, qty, unit, tags: [tag] })
const list = (name: string, qty: number, unit: Unit) => addToList(db, { name, qty, unit, source: { kind: 'kézi', label: 'kézi', qty, unit } })
const recipe = (name: string, ing: string) => saveRecipe(db, { name, category: 'Főétel', minutes: null, servings: 1, steps: [], ingredients: [{ name: ing, qtyText: '1 kg' }, { name: 'Só', qtyText: '' }] })
const stock = async () => (await db.pantry.toArray()).map((p) => [p.name, p.qty, p.unit]).sort()

test('megszámolja és átírja: recept, Itthon, Lista', async () => {
  await recipe('A', 'krumli'); await recipe('B', 'krumli'); await recipe('C', 'alma')
  await home('krumli', 2, 'kg'); await list('krumli', 1, 'kg')
  expect(await nameUses(db, 'krumli', 'Krumpli')).toEqual({ recipes: 2, pantry: 1, list: 1 })
  expect(await renameUses(db, 'krumli', 'krumpli')).toEqual({ separate: false })
  expect((await db.recipes.toArray()).map((r) => r.ingredients[0].name).sort()).toEqual(['Alma', 'Krumpli', 'Krumpli'])
  expect(await db.pantry.toArray()).toMatchObject([{ name: 'Krumpli', nameKey: 'krumpli', qty: 2 }])
  expect(await listItems(db)).toMatchObject([{ name: 'Krumpli', nameKey: 'krumpli' }])
  expect(await nameUses(db, 'krumli', 'Krumpli')).toEqual({ recipes: 0, pantry: 0, list: 0 })
})

test('csak az ékezet változik: ugyanaz a tétel marad', async () => {
  await home('tejfol', 2, 'dl'); await list('tejfol', 1, 'dl')
  expect(await nameUses(db, 'tejfol', 'Tejföl')).toEqual({ recipes: 0, pantry: 1, list: 1 })
  await renameUses(db, 'tejfol', 'Tejföl')
  expect(await stock()).toEqual([['Tejföl', 2, 'dl']])
  expect((await listItems(db)).map((x) => [x.name, x.qty])).toEqual([['Tejföl', 1]])
})

test('ha a jó név már megvan, összevonja: mennyiség, hely, csoport, lista', async () => {
  await home('Krumpli', 1, 'kg'); await home('krumli', 50, 'dkg', 'Polc')
  const bad = (await db.pantry.where('nameKey').equals('krumli').first())!
  await saveGroup(db, { name: 'Köret', itemIds: [bad.id] })
  await list('Krumpli', 1, 'kg'); await list('krumli', 2, 'kg')
  await renameUses(db, 'krumli', 'Krumpli')
  const [p, ...rest] = await db.pantry.toArray()
  expect(rest).toEqual([])
  expect(p).toMatchObject({ qty: 1.5, unit: 'kg', tags: ['Kamra', 'Polc'] })
  expect((await db.groups.toArray())[0].itemIds).toEqual([p.id])
  expect((await listItems(db)).map((x) => [x.name, x.qty, x.sources.length])).toEqual([['Krumpli', 3, 2]])
})

test('nem váltható egységnél Itthon külön marad, és szól; elfogyottból nem lesz gond', async () => {
  await home('Krumpli', 1, 'l'); await home('krumli', 2, 'csomag')
  expect(await renameUses(db, 'krumli', 'Krumpli')).toEqual({ separate: true })
  expect(await stock()).toEqual([['Krumli', 2, 'csomag'], ['Krumpli', 1, 'l']])
  const good = (await db.pantry.where('nameKey').equals('krumpli').first())!
  await db.pantry.put({ ...good, qty: 0 })
  expect(await renameUses(db, 'krumli', 'Krumpli')).toEqual({ separate: false })
  expect(await stock()).toEqual([['Krumpli', 2, 'csomag']])
})

test('összevonás után a pipa visszavétele csak a megvettet veszi le', async () => {
  await home('Krumpli', 1, 'kg')
  const { item } = await list('krumli', 2, 'kg')
  await buyItem(db, item.id, { qty: 2, unit: 'kg', place: 'Kamra' })
  await renameUses(db, 'krumli', 'Krumpli')
  expect(await stock()).toEqual([['Krumpli', 3, 'kg']])
  await unbuyItem(db, item.id)
  expect(await stock()).toEqual([['Krumpli', 1, 'kg']])
})

test('szó beolvasztása: a jó szó adatai maradnak, a hiányzó pótlódik', async () => {
  await addWord(db, 'Krumpli'); await addWord(db, 'Krumli')
  await db.learned.update('krumpli', { dept: 'Zöldség' }); await db.learned.update('krumli', { dept: 'Egyéb', gPerDb: 180 })
  await home('krumli', 1, 'kg')
  await mergeWord(db, 'krumli', 'krumpli')
  expect(await listWords(db)).toEqual([{ nameKey: 'krumpli', name: 'Krumpli', dept: 'Zöldség', gPerDb: 180 }])
})
