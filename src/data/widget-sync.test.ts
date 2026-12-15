import { openDb, type AppDb, type ListItem } from './db'
import { addToList, listItems } from './list'
import { addPantry } from './pantry'
import { importQueue, widgetSummary } from './widget-sync'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

const kezi = (name: string, qty: number, unit: 'db' | 'dl' | 'l') => addToList(d, { name, qty, unit, source: { kind: 'kézi', label: 'kézi', qty, unit } })
const row = async (name: string) => (await listItems(d)).find((x) => x.name === name)

test('összefoglaló: csak a nem kész tételek', () => {
  const it = (name: string, done: boolean) => ({ name, done }) as ListItem
  expect(widgetSummary([it('Tej', false), it('Vaj', true), it('Sajt', false)], ['Alma'])).toEqual({ count: 2, names: ['Tej', 'Sajt'], words: ['Alma'] })
})

test('widgetről a listára: összeadás és forrás', async () => {
  await kezi('Tej', 5, 'dl')
  expect(await importQueue(d, [{ mode: 'lista', name: 'tej', qty: '2 l' }])).toEqual({ done: 1, failed: [] })
  const t = await row('Tej')
  expect(t).toMatchObject({ qty: 2.5, unit: 'l' })
  expect(t!.sources.map((s) => s.kind)).toContain('widget')
})

test('widgetről itthonra a választott helyre', async () => {
  await importQueue(d, [{ mode: 'itthon', name: 'sajt', qty: '20 dkg', place: 'Fagyasztó' }])
  expect(await d.pantry.toArray()).toEqual([expect.objectContaining({ name: 'Sajt', qty: 20, unit: 'dkg', tags: ['Fagyasztó'] })])
})

test('ami nem vehető fel, az üzenetbe kerül, a sor megy tovább', async () => {
  await addPantry(d, { name: 'Sajt', qty: 1, unit: 'db', tags: ['Hűtő'] })
  const r = await importQueue(d, [
    { mode: 'itthon', name: 'sajt', qty: '20 dkg', place: 'Hűtő' },
    { mode: 'lista', name: 'vaj', qty: '1 db' },
    { mode: 'lista', name: 'x', qty: '0 db' },
  ])
  expect(r).toEqual({ done: 3, failed: ['sajt 20 dkg', 'x 0 db'] })
  expect(await row('Vaj')).toBeTruthy()
})

test('adatbázis-hiba: ott megáll, a többi a sorban marad', async () => {
  const add = d.list.add.bind(d.list)
  let n = 0
  vi.spyOn(d.list, 'add').mockImplementation((...a: Parameters<typeof add>) => { if (++n === 2) throw new Error('db'); return add(...a) })
  const r = await importQueue(d, [{ mode: 'lista', name: 'vaj', qty: '1 db' }, { mode: 'lista', name: 'kenyér', qty: '1 db' }, { mode: 'lista', name: 'tej', qty: '1 l' }])
  expect(r.done).toBe(1)
})

test('furcsa mennyiség', async () => {
  const r = await importQueue(d, [{ mode: 'lista', name: 'tej', qty: '1,5 l' }, { mode: 'lista', name: 'rizs', qty: '2 csomag' }, { mode: 'lista', name: 'x', qty: '0 db' }])
  expect(r.failed).toEqual(['x 0 db'])
  expect(await row('Tej')).toMatchObject({ qty: 1.5, unit: 'l' })
  expect(await row('Rizs')).toMatchObject({ qty: 2, unit: 'csomag' })
})

test('ismeretlen egység: üzenetbe kerül, nem lesz belőle furcsa nevű tétel', async () => {
  const r = await importQueue(d, [{ mode: 'lista', name: 'tej', qty: '2 üveg' }, { mode: 'itthon', name: 'bor', qty: '1 karton', place: 'Kamra' }])
  expect(r).toEqual({ done: 2, failed: ['tej 2 üveg', 'bor 1 karton'] })
  expect(await d.list.count()).toBe(0)
  expect(await d.pantry.count()).toBe(0)
})

test('a rossz mennyiségű tétel nem akasztja el a mögötte állókat', async () => {
  const q = [{ mode: 'itthon', name: 'bors', qty: '0,001 kg' }, { mode: 'lista', name: 'só', qty: '0,001 kg' }, { mode: 'itthon', name: 'sajt', qty: '20 dkg' }] as const
  expect(await importQueue(d, [...q])).toEqual({ done: 3, failed: ['bors 0,001 kg', 'só 0,001 kg'] })
  expect((await d.pantry.toArray()).map((p) => p.name)).toEqual(['Sajt'])
})

test('widgetről „nincs mennyiség”: Itthon „van”, a listán mennyiség nélkül', async () => {
  const r = await importQueue(d, [{ mode: 'itthon', name: 'só', qty: 'van', place: 'Kamra' }, { mode: 'lista', name: 'bors', qty: 'van' }, { mode: 'lista', name: ' ', qty: 'van' }])
  expect(r.done).toBe(3)
  expect(await d.pantry.toArray()).toMatchObject([{ name: 'Só', qty: 1, unit: 'van' }])
  expect(await listItems(d)).toMatchObject([{ name: 'Bors', qty: 1, unit: 'van' }])
})
