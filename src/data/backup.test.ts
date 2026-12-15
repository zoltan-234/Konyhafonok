import { strToU8, zipSync } from 'fflate'
// @ts-expect-error: a böngészős tsconfig nem ismeri a Node típusait
import { Blob as NodeBlob } from 'node:buffer'
import { backupName, makeBackup, readBackup, restoreBackup, saveToTarget, type Backup } from './backup'
import { setBackupIo } from '../platform/backup-file'
import { openDb, type AppDb } from './db'
import { addToList } from './list'
import { saveMenu, setSlot } from './menu'
import { addPantry } from './pantry'
import { saveRecipe } from './recipes'
import { setSetting } from './settings'
import { setWeight } from './weights'
import { listWords, seedWords } from './words'

let d: AppDb, e: AppDb
// a jsdom Blobját a fake-indexeddb nem tudja klónozni (sima objektum lesz belőle), a Node sajátját igen
beforeEach(() => { vi.stubGlobal('Blob', NodeBlob); d = openDb('t-' + crypto.randomUUID()); e = openDb('t-' + crypto.randomUUID()) })
afterEach(() => { d.close(); e.close(); vi.unstubAllGlobals() })

const TABLES = ['pantry', 'groups', 'list', 'learned', 'recipes', 'menu', 'menus'] as const
const ok = (b: ReturnType<typeof readBackup>): Backup => { if ('error' in b) throw new Error(b.error); return b }
const json = (data: unknown, files: Record<string, Uint8Array> = {}) => zipSync({ 'data.json': strToU8(JSON.stringify(data)), ...files })

test('oda-vissza: minden adat és fotó visszajön', async () => {
  const pic = new Uint8Array([255, 216, 1, 2, 3])
  const res = await saveRecipe(d, { name: 'Lecsó', category: 'Főétel', minutes: 30, servings: 4, steps: ['Főzd'], ingredients: [{ name: 'Paprika', qtyText: '6 db' }], photo: new Blob([pic], { type: 'image/jpeg' }) })
  if (!res.ok) throw new Error(JSON.stringify(res.error))
  const r = res.recipe
  await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Kamra'] })
  await addToList(d, { name: 'Tej', qty: 1, unit: 'l', source: { kind: 'kézi', label: 'kézi', qty: 1, unit: 'l' } })
  await setSlot(d, '2026-12-07', 'e', r.id)
  await saveMenu(d, 'Első hét', '2026-12-07')
  await seedWords(d)
  await setWeight(d, 'krumpli', 250)
  await setSetting(d, 'expDays', 5)
  await setSetting(d, 'backup', { auto: true, uri: 'regi' })
  await setSetting(e, 'backup', { auto: false, uri: 'uj' })
  await e.pantry.put({ ...(await d.pantry.toArray())[0], id: 'mas', name: 'Más' })

  const zip = await makeBackup(d, '2026-12-13')
  await restoreBackup(e, ok(readBackup(zip)))

  for (const t of TABLES) expect(await e[t].toArray()).toEqual(await d[t].toArray())
  expect(await e.settings.get('expDays')).toEqual({ key: 'expDays', value: 5 })
  expect((await e.settings.get('backup'))?.value).toEqual({ auto: false, uri: 'uj' })
  const photoId = (await e.recipes.get(r.id))!.photoId!
  expect(new Uint8Array(await (await e.photos.get(photoId))!.blob.arrayBuffer())).toEqual(pic)
  expect(ok(readBackup(zip)).createdAt).toBe('2026-12-13')
})

test('idegen és hibás fájl', () => {
  expect(readBackup(new Uint8Array([1, 2, 3, 4, 5]))).toEqual({ error: 'notOurs' })
  expect(readBackup(zipSync({ 'mas.txt': strToU8('x') }))).toEqual({ error: 'notOurs' })
  expect(readBackup(json({ app: 'mas', format: 1 }))).toEqual({ error: 'notOurs' })
  expect(readBackup(zipSync({ 'data.json': strToU8('{nem json') }))).toEqual({ error: 'broken' })
  const tables = Object.fromEntries([...TABLES, 'settings'].map((t) => [t, []]))
  expect(readBackup(json({ app: 'recept-app', format: 3, createdAt: '2026-12-13', tables }))).toEqual({ error: 'newer' })
  expect(readBackup(json({ app: 'recept-app', format: 1, createdAt: '2026-12-13', tables: { ...tables, recipes: 'x' } }))).toEqual({ error: 'broken' })
  const withPhoto = { ...tables, recipes: [{ id: 'a', name: 'A', photoId: 'p1' }] }
  expect(readBackup(json({ app: 'recept-app', format: 1, createdAt: '2026-12-13', tables: withPhoto }))).toEqual({ error: 'broken' })
  expect('error' in readBackup(json({ app: 'recept-app', format: 1, createdAt: '2026-12-13', tables: withPhoto }, { 'photos/p1': new Uint8Array([1]) }))).toBe(false)
})

test('félbeszakadt betöltés nem hagy félkész adatot', async () => {
  await addPantry(e, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Kamra'] })
  const before = await e.pantry.toArray()
  const b = ok(readBackup(await makeBackup(d, '2026-12-13')))
  b.tables.recipes = [{ name: 'id nélkül' }]
  await expect(restoreBackup(e, b)).rejects.toBeTruthy()
  expect(await e.pantry.toArray()).toEqual(before)
})

test('fájlnév', () => {
  expect(backupName('2026-12-13')).toBe('recept-mentes-2026-12-13.zip')
})

test('lassú fotóolvasás mellett is elkészül a mentés', async () => {
  await d.photos.bulkAdd([1, 2, 3].map((i) => ({ id: `p${i}`, blob: new Blob([new Uint8Array([i])], { type: 'image/jpeg' }) })))
  const slow = NodeBlob.prototype.arrayBuffer
  NodeBlob.prototype.arrayBuffer = async function (this: Blob) { await new Promise((r) => setTimeout(r, 20)); return slow.call(this) }
  try {
    const b = ok(readBackup(await makeBackup(d, '2026-12-13')))
    expect(Object.keys(b.photos).sort()).toEqual(['p1', 'p2', 'p3'])
  } finally { NodeBlob.prototype.arrayBuffer = slow }
})

test('egyszerre indított mentések: csak egyszer ír', async () => {
  const writes: string[] = []
  setBackupIo({ pick: async () => null, saveLocal: async () => {}, share: async () => {}, write: async (u) => { writes.push(u); await new Promise((r) => setTimeout(r, 20)) } })
  await setSetting(d, 'backup', { auto: true, uri: 'u', name: 'x.zip' })
  expect(await Promise.all([saveToTarget(d, '2026-12-13'), saveToTarget(d, '2026-12-13')])).toEqual(['ok', 'ok'])
  expect(writes).toEqual(['u'])
})

test('minden mentésből helyi másolat is készül, három hónap körben; ha az nem megy, a mentés jó, de szól', async () => {
  const local: string[] = []
  const io = { pick: async () => null, share: async () => {}, write: async () => {} }
  setBackupIo({ ...io, saveLocal: async (n) => { local.push(n) } })
  await setSetting(d, 'backup', { auto: true, uri: 'u', name: 'x.zip' })
  for (const day of ['2026-12-13', '2027-01-02', '2027-02-01', '2027-03-01']) await saveToTarget(d, day)
  expect(local).toEqual(['havi-0.zip', 'havi-1.zip', 'havi-2.zip', 'havi-0.zip'])
  setBackupIo({ ...io, saveLocal: async () => { throw new Error('nincs hely') } })
  expect(await saveToTarget(d, '2027-04-01')).toBe('ok')
  const s = (await d.settings.get('backup'))!.value as { last: { createdAt: string }; error?: string }
  expect(s.last.createdAt).toBe('2027-04-01')
  expect(s.error).toBe('A fő mentés kész, de a helyi másolat nem sikerült.')
})

test('a szókincs előtti mentés betöltése után is vannak induló szavak', async () => {
  await setWeight(d, 'krumpli', 250)
  await restoreBackup(e, ok(readBackup(await makeBackup(d, '2026-12-13'))))
  expect((await listWords(e)).find((w) => w.nameKey === 'krumpli')).toEqual({ nameKey: 'krumpli', name: 'Krumpli', dept: 'Zöldség', gPerDb: 250 })
})
