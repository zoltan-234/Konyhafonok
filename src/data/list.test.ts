import type { Unit } from '../domain/units'
import { sourcesText } from '../domain/list-text'
import { openDb, type AppDb, type Source } from './db'
import { addMissingToList, addToList, buyAll, dropRef, listedRefs, buyItem, clearList, isOnList, listItems, removeFromListByName, removeListItems, restoreListItems, setListDept, unbuyItem, updateListItem } from './list'
import { guessFor } from './learned'
import { addPantry, listPantry } from './pantry'
import { setSetting } from './settings'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())
const kezi = (qty: number, unit: Unit): Source => ({ kind: 'kézi', label: 'kézi', qty, unit })

test('összeadás forrásokkal', async () => {
  await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: kezi(2, 'l') })
  const r = await addToList(d, { name: 'tej', qty: 5, unit: 'dl', source: kezi(5, 'dl') })
  expect(r.kind).toBe('merged')
  const [x] = await listItems(d)
  expect(x).toMatchObject({ qty: 2.5, unit: 'l' })
  expect(sourcesText(x.sources)).toBe('kézi 2 l + kézi 5 dl')
})

test('egység nélkül a meglévő egységében ad hozzá', async () => {
  await addToList(d, { name: 'Alma', qty: 3, unit: null, source: kezi(3, 'db') })
  await addToList(d, { name: 'alma', qty: 2, unit: null, source: kezi(2, 'db') })
  expect(await listItems(d)).toHaveLength(1)
  expect((await listItems(d))[0]).toMatchObject({ qty: 5, unit: 'db', dept: 'Gyümölcs' })
})

test('új tételnél a készlet helye, egyébként a kitalált', async () => {
  await addPantry(d, { name: 'Bors', qty: 1, unit: 'tasak', tags: ['Polc'] })
  const a = await addToList(d, { name: 'bors', qty: 1, unit: null, source: kezi(1, 'tasak') })
  expect(a.item).toMatchObject({ unit: 'tasak', dept: 'Fűszer', place: 'Polc' })
  const b = await addToList(d, { name: 'kolbász', qty: 25, unit: 'dkg', source: kezi(25, 'dkg') })
  expect(b.item).toMatchObject({ name: 'Kolbász', dept: 'Hús', place: 'Hűtő' })
})

test('nem váltható egység külön sor', async () => {
  await addToList(d, { name: 'Vaj', qty: 1, unit: 'db', source: kezi(1, 'db') })
  await addToList(d, { name: 'vaj', qty: 25, unit: 'dkg', source: kezi(25, 'dkg') })
  expect(await listItems(d)).toHaveLength(2)
})

test('bolti sorrend szerint', async () => {
  await addToList(d, { name: 'Ásványvíz', qty: 6, unit: 'l', source: kezi(6, 'l') })
  await addToList(d, { name: 'Alma', qty: 1, unit: null, source: kezi(1, 'db') })
  expect((await listItems(d)).map((x) => x.dept)).toEqual(['Gyümölcs', 'Italok'])
  await setSetting(d, 'shopOrder', ['Italok'])
  expect((await listItems(d)).map((x) => x.dept)).toEqual(['Italok', 'Gyümölcs'])
})

test('megvétel a készletbe, visszavétel pontosan vissza', async () => {
  await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Hűtő'] })
  const { item } = await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: kezi(2, 'l') })
  const r = await buyItem(d, item.id, { qty: 20, unit: 'dl', place: 'Hűtő', exp: '2026-12-15' })
  expect(r.kind).toBe('bought')
  expect((await listPantry(d))[0]).toMatchObject({ qty: 3, unit: 'l', exp: '2026-12-15' })
  expect(await isOnList(d, 'tej')).toBe(false)
  await unbuyItem(d, item.id)
  expect((await listPantry(d))[0].qty).toBe(1)
  const [x] = await listItems(d)
  expect(x.done).toBe(false); expect(x.bought).toBeUndefined()
  expect(await isOnList(d, 'tej')).toBe(true)
})

test('megvétel nem váltható egységgel nem ír', async () => {
  await addPantry(d, { name: 'Vaj', qty: 25, unit: 'dkg', tags: ['Hűtő'] })
  const { item } = await addToList(d, { name: 'Vaj', qty: 1, unit: 'csomag', source: kezi(1, 'csomag') })
  expect((await buyItem(d, item.id, { qty: 1, unit: 'csomag', place: 'Hűtő' })).kind).toBe('unitMismatch')
  expect((await listPantry(d))[0].qty).toBe(25)
  expect((await listItems(d))[0].done).toBe(false)
})

test('mindet megvettem, kiürítés és visszaállítás', async () => {
  await addToList(d, { name: 'Alma', qty: 3, unit: null, source: kezi(3, 'db') })
  await addToList(d, { name: 'Bors', qty: 1, unit: null, source: kezi(1, 'tasak') })
  expect(await buyAll(d)).toEqual({ bought: 2, skipped: 0 })
  expect(await listPantry(d)).toHaveLength(2)
  const gone = await clearList(d)
  expect(await listItems(d)).toHaveLength(0)
  await restoreListItems(d, gone)
  expect(await listItems(d)).toHaveLength(2)
})

test('átírás, törlés, levétel név szerint', async () => {
  const { item } = await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: { kind: 'widget', label: 'widget', qty: 2, unit: 'l' } })
  await addToList(d, { name: 'tej', qty: 5, unit: 'dl', source: kezi(5, 'dl') })
  const u = await updateListItem(d, item.id, { qty: 3, unit: 'l', place: 'Hűtő' })
  expect(u.sources).toEqual([kezi(3, 'l')])
  const gone = await removeListItems(d, [item.id])
  expect(gone).toHaveLength(1); expect(await listItems(d)).toHaveLength(0)
  await restoreListItems(d, gone)
  expect(await removeFromListByName(d, 'tej')).toHaveLength(1)
  expect(await listItems(d)).toHaveLength(0)
})

test('kipipált sort nem lehet még egyszer megvenni', async () => {
  const { item } = await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: kezi(2, 'l') })
  await buyItem(d, item.id, { qty: 2, unit: 'l', place: 'Hűtő' })
  await expect(buyItem(d, item.id, { qty: 2, unit: 'l', place: 'Hűtő' })).rejects.toThrow()
  expect((await listPantry(d))[0].qty).toBe(2)
})

test('új tétel pipa vissza: nem marad 0-s tétel itthon', async () => {
  const { item } = await addToList(d, { name: 'Kolbász', qty: 25, unit: 'dkg', source: kezi(25, 'dkg') })
  await buyItem(d, item.id, { qty: 25, unit: 'dkg', place: 'Hűtő' })
  await unbuyItem(d, item.id)
  expect(await listPantry(d)).toHaveLength(0)
})

test('megvételkor a korábbi lejárat marad, pipa vissza visszaállítja', async () => {
  await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Hűtő'] })
  const p = (await listPantry(d))[0]
  await d.pantry.update(p.id, { exp: '2026-12-09' })
  const { item } = await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: kezi(2, 'l') })
  await buyItem(d, item.id, { qty: 2, unit: 'l', place: 'Hűtő', exp: '2026-12-20' })
  expect((await listPantry(d))[0].exp).toBe('2026-12-09')
  await unbuyItem(d, item.id)
  expect((await listPantry(d))[0].exp).toBe('2026-12-09')
  const b = await addToList(d, { name: 'Vaj', qty: 1, unit: 'db', source: kezi(1, 'db') })
  await buyItem(d, b.item.id, { qty: 1, unit: 'db', place: 'Hűtő', exp: '2026-12-20' })
  await unbuyItem(d, b.item.id)
  expect(await listPantry(d)).toHaveLength(1)
})

test('0-ra fogyott tételnél az új dátum érvényes', async () => {
  await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Hűtő'] })
  const p = (await listPantry(d))[0]
  await d.pantry.update(p.id, { exp: '2026-12-01', qty: 0 })
  const { item } = await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: kezi(2, 'l') })
  await buyItem(d, item.id, { qty: 2, unit: 'l', place: 'Hűtő', exp: '2026-12-20' })
  expect((await listPantry(d))[0].exp).toBe('2026-12-20')
  await unbuyItem(d, item.id)
  expect((await listPantry(d))[0]).toMatchObject({ qty: 0, exp: '2026-12-01' })
})

test('ismeretlen felvétel known: false, részleg-javítás megjegyződik', async () => {
  const r = await addToList(d, { name: 'Borsó', qty: 1, unit: null, source: kezi(1, 'db') })
  expect(r.known).toBe(false)
  const x = await setListDept(d, r.item.id, 'Zöldség')
  expect(x).toMatchObject({ dept: 'Zöldség', place: 'Kamra' })
  await removeListItems(d, [x.id])
  const again = await addToList(d, { name: 'borsó', qty: 1, unit: null, source: kezi(1, 'db') })
  expect(again.known).toBe(true); expect(again.item.dept).toBe('Zöldség')
})

test('setListDept: a hely a részleg alapján', async () => {
  const r = await addToList(d, { name: 'Kéksajt', qty: 1, unit: null, source: kezi(1, 'db') })
  expect((await setListDept(d, r.item.id, 'Hús')).place).toBe('Hűtő')
})

test('átírás és megvétel más hellyel megjegyzi', async () => {
  const { item } = await addToList(d, { name: 'Tej', qty: 1, unit: 'l', source: kezi(1, 'l') })
  await updateListItem(d, item.id, { qty: 1, unit: 'l', place: 'Kamra', dept: 'Italok' })
  expect(await guessFor(d, 'tej')).toMatchObject({ dept: 'Italok', place: 'Kamra' })
  expect((await listItems(d))[0]).toMatchObject({ dept: 'Italok', place: 'Kamra' })
  const b = await addToList(d, { name: 'Kenyér', qty: 1, unit: null, source: kezi(1, 'db') })
  await buyItem(d, b.item.id, { qty: 1, unit: 'db', place: 'Szekrény', dept: 'Pékáru' })
  expect(await guessFor(d, 'kenyér')).toMatchObject({ dept: 'Pékáru', place: 'Szekrény' })
})

test('változatlan hely nem jegyződik meg', async () => {
  const { item } = await addToList(d, { name: 'Tej', qty: 1, unit: 'l', source: kezi(1, 'l') })
  await updateListItem(d, item.id, { qty: 2, unit: 'l', place: item.place })
  expect(await d.learned.count()).toBe(0)
})

test('Háztartás részlegből megvéve háztartási készlettétel lesz', async () => {
  const { item } = await addToList(d, { name: 'Mosogatószer', qty: 1, unit: null, source: kezi(1, 'db') })
  expect(item).toMatchObject({ dept: 'Háztartás', place: 'Szekrény', unit: 'db' })
  const r = await buyItem(d, item.id, { qty: 1, unit: 'db', place: 'Szekrény' })
  expect(r.kind === 'bought' && r.pantry.kind).toBe('haztartas')
})

test('ismeretlen, de háztartásként vezetett tétel a Háztartásba kerül', async () => {
  await addPantry(d, { name: 'Tahini', qty: 1, unit: 'db', tags: ['Szekrény'], kind: 'haztartas' })
  expect((await addToList(d, { name: 'tahini', qty: 1, unit: null, source: kezi(1, 'db') })).item.dept).toBe('Háztartás')
})

test('recept hiányzói a listán, levétel csak a saját részt viszi', async () => {
  await addToList(d, { name: 'Tejföl', qty: 2, unit: 'dl', source: kezi(2, 'dl') })
  expect(await addMissingToList(d, [{ name: 'Tejföl', qty: 3, unit: 'dl', text: '' }], { kind: 'recept', label: 'Paprikás csirke', ref: 'recept:a' })).toBe(1)
  expect((await listItems(d))[0]).toMatchObject({ qty: 5, unit: 'dl' })
  expect(listedRefs(await listItems(d)).has('recept:a|tejfol')).toBe(true)
  await dropRef(d, 'recept:a', 'tejfol')
  const [x] = await listItems(d)
  expect(x).toMatchObject({ qty: 2 })
  expect(x.sources).toEqual([expect.objectContaining({ kind: 'kézi' })])
  await addMissingToList(d, [{ name: 'Zöldpaprika', qty: 2, unit: 'db', text: '' }, { name: 'Só', qty: 1, unit: null, text: '' }], { kind: 'recept', label: 'X', ref: 'recept:b' })
  await dropRef(d, 'recept:b')
  expect((await listItems(d)).map((i) => i.name)).toEqual(['Tejföl'])
})

test('a levétel átvált: a forrás más egységben is levonódik', async () => {
  await addToList(d, { name: 'Tej', qty: 1, unit: 'l', source: kezi(1, 'l') })
  await addMissingToList(d, [{ name: 'Tej', qty: 5, unit: 'dl', text: '' }], { kind: 'recept', label: 'P', ref: 'recept:p' })
  expect((await listItems(d))[0]).toMatchObject({ qty: 1.5, unit: 'l' })
  await dropRef(d, 'recept:p')
  expect((await listItems(d))[0]).toMatchObject({ qty: 1, unit: 'l' })
})

test('megvett sorhoz a levétel nem nyúl', async () => {
  await addMissingToList(d, [{ name: 'Zöldpaprika', qty: 2, unit: 'db', text: '' }], { kind: 'recept', label: 'X', ref: 'recept:b' })
  const [x] = await listItems(d)
  await buyItem(d, x.id, { qty: 2, unit: 'db', place: 'Kamra' })
  await dropRef(d, 'recept:b')
  expect((await listItems(d))[0]).toMatchObject({ name: 'Zöldpaprika', done: true })
  expect(listedRefs(await listItems(d)).size).toBe(0)
})

test('addMissingToList kétszer ugyanarra: nem duplázódik', async () => {
  const items = [{ name: 'Tejföl', qty: 3, unit: 'dl' as Unit, text: 'tejföl 3 dl' }]
  const src = { kind: 'recept' as const, label: 'Paprikás csirke', ref: 'recept:x' }
  await Promise.all([addMissingToList(d, items, src), addMissingToList(d, items, src)])
  expect((await listItems(d)).map((x) => [x.name, x.qty])).toEqual([['Tejföl', 3]])
})

test('megvételkor a választott hely a meglévő tételhez is hozzákerül', async () => {
  await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Kamra'] })
  const { item } = await addToList(d, { name: 'Tej', qty: 2, unit: 'l', source: kezi(2, 'l') })
  const r = await buyItem(d, item.id, { qty: 2, unit: 'l', place: 'Hűtő' })
  expect(r.kind === 'bought' && r.pantry.tags).toEqual(['Kamra', 'Hűtő'])
  expect((await listPantry(d))[0].tags).toEqual(['Kamra', 'Hűtő'])
})

test('pipa vissza: a közben csoportba tett új tétel 0-val megmarad a csoportban', async () => {
  const { item } = await addToList(d, { name: 'Kolbász', qty: 25, unit: 'dkg', source: kezi(25, 'dkg') })
  const r = await buyItem(d, item.id, { qty: 25, unit: 'dkg', place: 'Hűtő' })
  if (r.kind !== 'bought') throw new Error(r.kind)
  await d.groups.add({ id: 'g', name: 'Reggeli', itemIds: ['mas', r.pantry.id] })
  await unbuyItem(d, item.id)
  expect(await d.pantry.get(r.pantry.id)).toMatchObject({ qty: 0 })
  expect((await d.groups.get('g'))!.itemIds).toEqual(['mas', r.pantry.id])
})

test('pipa vissza: a közben kedvencnek jelölt vagy „legalább”-os új tétel 0-val megmarad', async () => {
  for (const [name, extra] of [['Tej', { min: 1 }], ['Vaj', { fav: true }]] as const) {
    const { item } = await addToList(d, { name, qty: 1, unit: 'db', source: kezi(1, 'db') })
    const r = await buyItem(d, item.id, { qty: 1, unit: 'db', place: 'Hűtő' })
    if (r.kind !== 'bought') throw new Error(r.kind)
    await d.pantry.update(r.pantry.id, extra)
    await unbuyItem(d, item.id)
    expect(await d.pantry.get(r.pantry.id)).toMatchObject({ qty: 0, ...extra })
  }
  expect(await listItems(d)).toHaveLength(2)
})
