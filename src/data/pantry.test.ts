import { openDb, type AppDb } from './db'
import { addPantry, changeQty, deletePantry, restorePantry, listPantry, setExp, setMin, setQty, setTags, stepMin, setKind, toggleFav, toggleTag } from './pantry'
import { guessFor } from './learned'
import { buyItem, listItems, unbuyItem } from './list'
import type { Unit } from '../domain/units'
import { defaultUnitForTag } from '../domain/tags'
import { setWeight } from './weights'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

test('felvétel és összeadás azonos névnél', async () => {
  await addPantry(d, { name: 'tojás', qty: 10, unit: 'db', tags: ['Hűtő'] })
  const r = await addPantry(d, { name: ' TOJAS ', qty: 10, unit: 'db', tags: ['Hűtő'] })
  expect(r.kind).toBe('merged')
  const all = await listPantry(d)
  expect(all).toHaveLength(1)
  expect(all[0]).toMatchObject({ name: 'Tojás', qty: 20, unit: 'db' })
})

test('átváltva adja hozzá', async () => {
  await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Hűtő'] })
  await addPantry(d, { name: 'tej', qty: 5, unit: 'dl', tags: ['Hűtő'] })
  expect((await listPantry(d))[0]).toMatchObject({ qty: 1.5, unit: 'l' })
})

test('nem váltható egység: nem ír', async () => {
  await addPantry(d, { name: 'Vaj', qty: 25, unit: 'dkg', tags: ['Hűtő'] })
  const r = await addPantry(d, { name: 'vaj', qty: 1, unit: 'l', tags: ['Hűtő'] })
  expect(r.kind).toBe('unitMismatch')
  expect((await listPantry(d))[0].qty).toBe(25)
})

test('nulla alá nem megy, pontosan 0', async () => {
  const r0 = await addPantry(d, { name: 'Csirkecomb', qty: 1.2, unit: 'kg', tags: ['Fagyasztó'] })
  if (!('item' in r0)) throw new Error('váratlan')
  let q = 1.2, ran = 0
  for (let i = 0; i < 13; i++) { const r = await setQty(d, r0.item.id, q - 0.1); q = r.item.qty; if (r.ranOut) ran++ }
  expect(q).toBe(0); expect(Object.is(q, -0)).toBe(false); expect(ran).toBe(1)
})

test('hibás bevitel', async () => {
  await expect(addPantry(d, { name: '  ', qty: 1, unit: 'db', tags: [] })).rejects.toThrow()
  await expect(addPantry(d, { name: 'x', qty: 0, unit: 'db', tags: [] })).rejects.toThrow()
  await expect(addPantry(d, { name: 'x', qty: Number.NaN, unit: 'db', tags: [] })).rejects.toThrow()
})

test('újranyitás után megmarad', async () => {
  const name = 't-' + crypto.randomUUID()
  const a = openDb(name)
  await addPantry(a, { name: 'Liszt', qty: 2, unit: 'kg', tags: ['Száraz'] })
  a.close()
  const b = openDb(name)
  expect((await listPantry(b))[0].name).toBe('Liszt')
  b.close()
})

test('a legújabb elöl', async () => {
  await addPantry(d, { name: 'Alma', qty: 1, unit: 'db', tags: [] })
  await addPantry(d, { name: 'Banán', qty: 1, unit: 'db', tags: [] })
  expect((await listPantry(d)).map((i) => i.name)).toEqual(['Banán', 'Alma'])
})

test('címkék alapegysége', () => {
  expect(defaultUnitForTag('Fűszer')).toBe('tasak'); expect(defaultUnitForTag('Zöldség')).toBe('db'); expect(defaultUnitForTag('Gyümölcs')).toBe('db'); expect(defaultUnitForTag('Hűtő')).toBeNull()
})

test('setQty nem fogad el nem számot', async () => {
  const r = await addPantry(d, { name: 'Só', qty: 1, unit: 'csomag', tags: [] })
  if (!('item' in r)) throw new Error('váratlan')
  await expect(setQty(d, r.item.id, Number.NaN)).rejects.toThrow()
  expect((await listPantry(d))[0].qty).toBe(1)
})

test('gyors egymás utáni változtatások mind számítanak', async () => {
  const r = await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: [] })
  if (!('item' in r)) throw new Error('váratlan')
  const res = await Promise.all([changeQty(d, r.item.id, -0.5), changeQty(d, r.item.id, -0.5), changeQty(d, r.item.id, -0.5)])
  expect((await listPantry(d))[0].qty).toBe(0)
  expect(res.filter((x) => x.ranOut)).toHaveLength(1)
})

test('kerekítve nullás mennyiséget nem vesz fel', async () => {
  await expect(addPantry(d, { name: 'Só', qty: 0.004, unit: 'kg', tags: [] })).rejects.toThrow()
  expect(await listPantry(d)).toHaveLength(0)
})

test('a név belső szóközei nem számítanak', async () => {
  await addPantry(d, { name: 'piros alma', qty: 1, unit: 'db', tags: [] })
  const r = await addPantry(d, { name: 'Piros   alma', qty: 1, unit: 'db', tags: [] })
  expect(r.kind).toBe('merged')
  expect(await listPantry(d)).toHaveLength(1)
})

async function added(name: string, qty: number, unit: Unit) {
  const r = await addPantry(d, { name, qty, unit, tags: ['Hűtő'] })
  if (!('item' in r)) throw new Error('váratlan')
  return r.item
}

test('minimum alá: egyszer kerül listára', async () => {
  const t = await added('Tojás', 7, 'db'); await setMin(d, t.id, 6)
  let r = await changeQty(d, t.id, -1); expect(r.listed).toBe(false)
  r = await changeQty(d, t.id, -1); expect(r.listed).toBe(true)
  expect((await listItems(d))[0]).toMatchObject({ name: 'Tojás', qty: 1, unit: 'db' })
  r = await changeQty(d, t.id, -1); expect(r.listed).toBe(false)
  expect(await listItems(d)).toHaveLength(1)
})

test('kipipálás után újra felírja', async () => {
  const t = await added('Tojás', 5, 'db'); await setMin(d, t.id, 6)
  const [x] = await listItems(d)
  await buyItem(d, x.id, { qty: 1, unit: 'db', place: 'Hűtő' })
  await changeQty(d, t.id, -2)
  expect((await listItems(d)).filter((i) => !i.done)).toHaveLength(1)
})

test('pipa visszavétele nem ír fel második sort', async () => {
  const t = await added('Tojás', 5, 'db'); await setMin(d, t.id, 6)
  const [x] = await listItems(d)
  await buyItem(d, x.id, { qty: 1, unit: 'db', place: 'Hűtő' })
  await unbuyItem(d, x.id)
  expect(await listItems(d)).toHaveLength(1)
})

test('minimum beállítása a mostani alá felírja, törlése nem', async () => {
  const t = await added('Alma', 4, 'db')
  expect((await setMin(d, t.id, 5)).listed).toBe(true)
  const r = await setMin(d, t.id, undefined)
  expect(r.item.min).toBeUndefined(); expect(r.listed).toBe(false)
})

test('setQty is felírja', async () => {
  const t = await added('Tej', 2, 'l'); await setMin(d, t.id, 1)
  expect((await setQty(d, t.id, 0.5)).listed).toBe(true)
  expect((await listItems(d))[0]).toMatchObject({ qty: 0.5, unit: 'l' })
})

test('kedvenc és lejárat', async () => {
  const t = await added('Tej', 1, 'l')
  expect((await toggleFav(d, t.id)).fav).toBe(true)
  expect((await toggleFav(d, t.id)).fav).toBe(false)
  expect((await setExp(d, t.id, '2026-12-10')).exp).toBe('2026-12-10')
  expect((await setExp(d, t.id, 'rossz')).exp).toBeUndefined()
})

test('a minimum emelése a listán lévő utántöltő sort is emeli', async () => {
  const t = await added('Tojás', 2, 'db')
  await setQty(d, t.id, 0)
  await setMin(d, t.id, 1)
  expect((await listItems(d))[0].qty).toBe(1)
  await setMin(d, t.id, 4)
  expect(await listItems(d)).toHaveLength(1)
  expect((await listItems(d))[0].qty).toBe(4)
})

test('setTags megjegyzi az első címkét', async () => {
  const r = await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Hűtő'] })
  if (!('item' in r)) throw 0
  expect((await setTags(d, r.item.id, ['Kamra', 'Polc'])).tags).toEqual(['Kamra', 'Polc'])
  expect((await guessFor(d, 'tojás')).place).toBe('Kamra')
})

test('stepMin: gyors egymás utáni lépések mind számítanak, a legkevesebb egy lépés', async () => {
  const r = await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Hűtő'] })
  if (!('item' in r)) throw 0
  await setMin(d, r.item.id, 1)
  await Promise.all([1, 2, 3, 4, 5].map(() => stepMin(d, r.item.id, 1)))
  expect((await listPantry(d))[0].min).toBe(6)
  for (let i = 0; i < 9; i++) await stepMin(d, r.item.id, -1)
  expect((await listPantry(d))[0].min).toBe(1)
})

test('toggleTag: gyors koppintások mind számítanak, az utolsó hely nem vehető le', async () => {
  const r = await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Hűtő'] })
  if (!('item' in r)) throw 0
  await Promise.all([toggleTag(d, r.item.id, 'Kamra'), toggleTag(d, r.item.id, 'Hűtő')])
  expect((await listPantry(d))[0].tags).toEqual(['Kamra'])
  expect(await toggleTag(d, r.item.id, 'Kamra')).toBe('last')
  expect((await listPantry(d))[0].tags).toEqual(['Kamra'])
})

test('addPantry kind és setKind', async () => {
  const r = await addPantry(d, { name: 'Mosogatószer', qty: 1, unit: 'db', tags: ['Szekrény'], kind: 'haztartas' })
  expect('item' in r && r.item.kind).toBe('haztartas')
  const t = await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Hűtő'] })
  expect('item' in t && t.item.kind).toBe('kaja')
  if ('item' in r) expect((await setKind(d, r.item.id, 'kaja')).kind).toBe('kaja')
})

test('darab és tömeg: darabsúly nélkül rákérdez, vele átváltja', async () => {
  await addPantry(d, { name: 'Cukkini', qty: 2, unit: 'db', tags: ['Kamra'] })
  const r = await addPantry(d, { name: 'Cukkini', qty: 1, unit: 'kg', tags: ['Kamra'] })
  expect(r.kind).toBe('needWeight')
  expect((await listPantry(d))[0].qty).toBe(2)
  await setWeight(d, 'Cukkini', 200)
  expect(await addPantry(d, { name: 'Cukkini', qty: 1, unit: 'kg', tags: ['Kamra'] })).toMatchObject({ kind: 'merged', item: { qty: 7, unit: 'db' } })
  // alap darabsúly: krumpli 20 dkg
  await addPantry(d, { name: 'Krumpli', qty: 1, unit: 'kg', tags: ['Kamra'] })
  expect(await addPantry(d, { name: 'Krumpli', qty: 2, unit: 'db', tags: ['Kamra'] })).toMatchObject({ kind: 'merged', item: { qty: 1.4, unit: 'kg' } })
  expect((await addPantry(d, { name: 'Krumpli', qty: 1, unit: 'l', tags: ['Kamra'] })).kind).toBe('unitMismatch')
})

test('megvétel darabsúly nélkül: rákérdez; pipa vissza átváltva', async () => {
  await addPantry(d, { name: 'Cukkini', qty: 2, unit: 'db', tags: ['Kamra'] })
  const { item } = await (await import('./list')).addToList(d, { name: 'Cukkini', qty: 1, unit: 'kg', source: { kind: 'kézi', label: 'kézi', qty: 1, unit: 'kg' } })
  expect((await buyItem(d, item.id, { qty: 1, unit: 'kg', place: 'Kamra' })).kind).toBe('needWeight')
  await setWeight(d, 'Cukkini', 250)
  expect((await buyItem(d, item.id, { qty: 1, unit: 'kg', place: 'Kamra' })).kind).toBe('bought')
  expect((await listPantry(d))[0].qty).toBe(6)
  await unbuyItem(d, item.id)
  expect((await listPantry(d))[0].qty).toBe(2)
})

test('törlés kiveszi a csoportból, visszaállítás visszateszi', async () => {
  const r = await addPantry(d, { name: 'Sonka', qty: 20, unit: 'dkg', tags: ['Hűtő'] })
  if (r.kind !== 'added') throw new Error('nem vett fel')
  const other = await addPantry(d, { name: 'Sajt', qty: 1, unit: 'db', tags: ['Hűtő'] })
  if (other.kind !== 'added') throw new Error('nem vett fel')
  await setExp(d, r.item.id, '2026-12-20')
  await toggleFav(d, r.item.id)
  const before = (await d.pantry.get(r.item.id))!
  await d.groups.bulkPut([{ id: 'g1', name: 'Reggeli', itemIds: [r.item.id, other.item.id] }, { id: 'g2', name: 'Egyedül', itemIds: [r.item.id] }])
  const gone = await deletePantry(d, r.item.id)
  expect(await d.pantry.get(r.item.id)).toBeUndefined()
  expect((await d.groups.get('g1'))!.itemIds).toEqual([other.item.id])
  expect((await d.groups.get('g2'))!.itemIds).toEqual([])
  await restorePantry(d, gone)
  expect(await d.pantry.get(r.item.id)).toEqual(before)
  expect((await d.groups.get('g1'))!.itemIds).toContain(r.item.id)
  expect((await d.groups.get('g2'))!.itemIds).toEqual([r.item.id])
})
