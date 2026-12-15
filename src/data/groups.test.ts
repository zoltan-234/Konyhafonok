import { openDb, type AppDb } from './db'
import { deleteGroup, listGroups, restoreGroup, saveGroup, toggleInGroup } from './groups'
import { addPantry, listPantry } from './pantry'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

test('csoport: név, foglalt, üres, törlés visszavonással', async () => {
  const r0 = await addPantry(d, { name: 'Tej', qty: 1, unit: 'l', tags: ['Hűtő'] })
  if (!('item' in r0)) throw new Error('x')
  const t = r0.item
  expect(await saveGroup(d, { name: ' ', itemIds: [t.id] })).toEqual({ ok: false, error: 'noName' })
  expect(await saveGroup(d, { name: 'hűtő', itemIds: [t.id] })).toEqual({ ok: false, error: 'taken' })
  expect(await saveGroup(d, { name: '★ Kedvencek', itemIds: [t.id] })).toEqual({ ok: false, error: 'taken' })
  expect(await saveGroup(d, { name: 'Reggeli', itemIds: [] })).toEqual({ ok: false, error: 'noItems' })
  const r = await saveGroup(d, { name: ' Reggeli ', itemIds: [t.id] })
  if (!r.ok) throw new Error('x')
  expect(r.group.name).toBe('Reggeli')
  expect(await saveGroup(d, { name: 'reggeli', itemIds: [t.id] })).toEqual({ ok: false, error: 'taken' })
  const same = await saveGroup(d, { id: r.group.id, name: 'Reggeli', itemIds: [t.id] })
  expect(same.ok).toBe(true)
  const g = await deleteGroup(d, r.group.id)
  expect(await listPantry(d)).toHaveLength(1); expect(await listGroups(d)).toHaveLength(0)
  await restoreGroup(d, g)
  expect(await listGroups(d)).toHaveLength(1)
})

test('tétel be és ki a csoportból', async () => {
  const r = await saveGroup(d, { name: 'Felvágottak', itemIds: ['a'] })
  if (!r.ok) throw new Error('x')
  expect((await toggleInGroup(d, r.group.id, 'b')).itemIds).toEqual(['a', 'b'])
  expect((await toggleInGroup(d, r.group.id, 'a')).itemIds).toEqual(['b'])
})
