import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { db } from './data/db'
import { saveRecipe } from './data/recipes'
import { DEFAULT_BACKUP, getSetting, setSetting, type BackupSetting } from './data/settings'
import { setBackupIo } from './platform/backup-file'
import { setWidgetBridge } from './platform/widget'
import { setNotifier } from './platform/alarm'
import { addPantry } from './data/pantry'
import { addToList } from './data/list'
import type { QueueItem, WidgetSummary } from './data/widget-sync'
import { handleBack } from './platform/back'

test('fülváltás az alsó menüvel', async () => {
  render(<App />)
  expect(screen.getByRole('link', { name: 'Itthon' })).toHaveAttribute('aria-current', 'page')
  await userEvent.click(screen.getByRole('link', { name: 'Heti menü' }))
  expect(screen.getByRole('heading', { name: 'Heti menü' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'Itthon' })).not.toHaveAttribute('aria-current')
  expect(screen.getByRole('link', { name: 'Heti menü' })).toHaveAttribute('aria-current', 'page')
})

test('a menü sorrendje a tervé', () => {
  render(<App />)
  expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Receptek', 'Itthon', 'Mit főzzek', 'Heti menü', 'Lista'])
})

test('az Itthon felírt tétele a Lista fülön is megjelenik', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Lista' }))
  expect(screen.getByRole('heading', { name: 'Bevásárlólista' })).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Itthon' }))
  await user.type(screen.getByLabelText('Keresés a készletben'), 'zabpehely')
  await user.click(await screen.findByRole('button', { name: 'Felírom a listára: zabpehely' }))
  await screen.findByText('zabpehely felkerült a listára')
  await user.click(screen.getByRole('link', { name: 'Lista' }))
  expect(await screen.findByText('Zabpehely')).toBeVisible()
})

test('nyitott billentyűzetnél eltűnik az alsó menü', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Lista' }))
  const set = (h: number) => { Object.defineProperty(window, 'innerHeight', { configurable: true, value: h }); window.dispatchEvent(new Event('resize')) }
  set(800)
  await user.click(screen.getByLabelText('Új tétel'))
  act(() => set(450))
  expect(screen.queryByRole('navigation', { name: 'Fő menü' })).toBeNull()
  act(() => { (document.activeElement as HTMLElement).blur(); set(800) })
  expect(screen.getByRole('navigation', { name: 'Fő menü' })).toBeVisible()
  set(768)
})

test('a Receptek fül a receptlistát mutatja', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  expect(screen.getByRole('heading', { name: 'Receptek' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Új recept' })).toBeVisible()
})

test('fülváltás után megmarad a félkész recept', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  await user.click(screen.getByRole('button', { name: 'Új recept' }))
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  await user.type(screen.getByLabelText('Recept neve'), 'Félkész')
  await user.click(screen.getByRole('link', { name: 'Lista' }))
  expect(screen.getByRole('heading', { name: 'Bevásárlólista' })).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  expect(screen.getByLabelText('Recept neve')).toHaveValue('Félkész')
})

test('a recept hiányzói a listára, és a gomb a Lista fülre visz', async () => {
  const r = await saveRecipe(db, { name: 'Próbaleves ' + crypto.randomUUID().slice(0, 6), category: 'Leves', minutes: 10, servings: 2, ingredients: [{ name: 'Zellergumó', qtyText: '1 db' }], steps: [] })
  if (!r.ok) throw new Error('nem mentett')
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  await user.click(await screen.findByRole('button', { name: r.recipe.name }))
  await user.click(await screen.findByRole('button', { name: 'Hiányzók a listára (1)' }))
  await user.click(await screen.findByRole('button', { name: 'Listán ✓ – megnézem' }))
  expect(screen.getByRole('heading', { name: 'Bevásárlólista' })).toBeVisible()
  // a rejtett receptoldalon is szerepel, a listán a második
  await waitFor(() => expect(screen.getAllByText('Zellergumó')).toHaveLength(2))
})

test('lebegő időzítő: lépésből indítva minden képernyőn, koppintásra az Időzítő', async () => {
  let now = 2e12
  const r = await saveRecipe(db, { name: 'Paprikás csirke', category: 'Főétel', minutes: 55, servings: 4, ingredients: [{ name: 'Csirkecomb', qtyText: '1 kg' }], steps: ['a', 'b', 'Kevés vízzel 40 percig főzzük.'] })
  if (!r.ok) throw new Error('nem mentett')
  const user = userEvent.setup()
  render(<App getNow={() => now} />)
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  await user.click(await screen.findByText('Paprikás csirke'))
  await user.click(await screen.findByRole('tab', { name: 'Elkészítés' }))
  await user.click(screen.getByRole('button', { name: '40 perc indítása' }))
  const fl = await screen.findByRole('button', { name: 'Paprikás csirke, 3. lépés, 40:00 van hátra, időzítők megnyitása' })
  await user.click(fl)
  expect(await screen.findByText('1 fut egyszerre')).toBeVisible()
  expect(screen.queryByRole('button', { name: /időzítők megnyitása/ })).toBeNull()
  act(() => handleBack())
  expect(await screen.findByRole('button', { name: /40:00 van hátra/ })).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Itthon' }))
  expect(screen.getByRole('button', { name: /40:00 van hátra/ })).toBeVisible()
  now += 2400000
  expect(await screen.findByRole('button', { name: 'Paprikás csirke, 3. lépés lejárt, időzítők megnyitása' })).toBeVisible()
  await db.timers.clear(); await db.recipes.clear()
})

test('a Receptek fejlécéből nyílik az Időzítő', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  await user.click(screen.getByRole('button', { name: 'Időzítő' }))
  expect(await screen.findByText('egyik sem fut')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Vissza' }))
  expect(screen.getByRole('heading', { name: 'Receptek' })).toBeVisible()
})

test('a Receptek fejlécéből nyílik az Átváltó, a vissza gomb zárja', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('link', { name: 'Receptek' }))
  await user.click(screen.getByRole('button', { name: 'Átváltó' }))
  expect(screen.getByRole('heading', { name: 'Átváltó' })).toBeVisible()
  act(() => handleBack())
  expect(screen.getByRole('heading', { name: 'Receptek' })).toBeVisible()
})

// --- havi mentés megnyitáskor ---
const NOW = () => new Date('2026-12-13T10:00:00').getTime()
function fakeWrite(fail = false) {
  const writes: string[] = []
  setBackupIo({ pick: async () => null, saveLocal: async () => {}, share: async () => {}, write: async (uri) => { writes.push(uri); if (fail) throw new Error('nem') } })
  return writes
}
const backupNow = () => getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP)
afterEach(async () => { await db.settings.delete('backup') })

test('induláskor esedékes mentés lefut, egyszer', async () => {
  const writes = fakeWrite()
  await setSetting(db, 'backup', { auto: true, uri: 'u', name: 'x.zip', last: { createdAt: '2026-11-02', bytes: 1 } })
  render(<App getNow={NOW} />)
  await waitFor(async () => expect((await backupNow()).last?.createdAt).toBe('2026-12-13'))
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await new Promise((r) => setTimeout(r, 50))
  expect(writes).toEqual(['u'])
})

test('ebben a hónapban már volt: nem ment', async () => {
  const writes = fakeWrite()
  await setSetting(db, 'backup', { auto: true, uri: 'u', name: 'x.zip', last: { createdAt: '2026-12-01', bytes: 1 } })
  render(<App getNow={NOW} />)
  await new Promise((r) => setTimeout(r, 100))
  expect(writes).toEqual([])
})

test('sikertelen automatikus mentés: hiba a beállításban, nincs üzenet', async () => {
  fakeWrite(true)
  await setSetting(db, 'backup', { auto: true, uri: 'u', name: 'x.zip' })
  render(<App getNow={NOW} />)
  await waitFor(async () => expect((await backupNow()).error).toBe('Nem sikerült menteni ide: x.zip. Válassz új helyet.'))
  expect(screen.queryByText('Nem sikerült menteni ide: x.zip. Válassz új helyet.')).toBeNull()
})

// --- widget ---
function fakeBridge(items: QueueItem[] = []) {
  let q = [...items]
  const f = { summaries: [] as WidgetSummary[], acks: [] as number[], open: null as null | (() => void) }
  setWidgetBridge({
    setSummary: async (s) => { f.summaries.push(s) },
    peekQueue: async () => [...q],
    ackQueue: async (n) => { f.acks.push(n); q = q.slice(n) },
    onOpenList: (fn) => { f.open = fn; return () => {} },
  })
  return f
}
afterEach(async () => { fakeBridge(); await db.list.clear(); await db.pantry.clear() })

test('induláskor átveszi a widget sorát, egyszer', async () => {
  const f = fakeBridge([{ mode: 'lista', name: 'vaj', qty: '1 db' }])
  render(<App />)
  await waitFor(() => expect(f.acks).toEqual([1]))
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await new Promise((r) => setTimeout(r, 50))
  expect((await db.list.toArray()).filter((x) => x.name === 'Vaj')).toHaveLength(1)
})

test('amit nem tudott felvenni, arról szól', async () => {
  await addPantry(db, { name: 'Sajt', qty: 1, unit: 'db', tags: ['Hűtő'] })
  fakeBridge([{ mode: 'itthon', name: 'sajt', qty: '20 dkg', place: 'Hűtő' }])
  render(<App />)
  expect(await screen.findByText('Widgetről nem tudtam felvenni: sajt 20 dkg – add hozzá kézzel')).toBeInTheDocument()
})

test('a lista változása a widgethez megy', async () => {
  const f = fakeBridge()
  render(<App />)
  await act(() => addToList(db, { name: 'Vaj', qty: 1, unit: 'db', source: { kind: 'kézi', label: 'kézi', qty: 1, unit: 'db' } }))
  await waitFor(() => expect(f.summaries.at(-1)).toMatchObject({ count: 1, names: ['Vaj'] }))
})

test('a widget Lista gombja a Lista fület nyitja', async () => {
  const f = fakeBridge()
  render(<App />)
  await waitFor(() => expect(f.open).not.toBeNull())
  act(() => f.open!())
  expect(screen.getByRole('heading', { name: 'Bevásárlólista' })).toBeVisible()
})

// --- időzítő riasztás ---
test('a riasztás értesítésére koppintva az Időzítő nyílik', async () => {
  let open: (() => void) | null = null
  setNotifier({ schedule: async () => {}, cancel: async () => {}, onOpen: (fn) => { open = fn; return () => {} } })
  render(<App />)
  await waitFor(() => expect(open).not.toBeNull())
  act(() => open!())
  expect(await screen.findByRole('heading', { name: 'Időzítő' })).toBeVisible()
})

test('induláskor a futó időzítők riasztása újra beütemeződik (frissítés, újraindítás után)', async () => {
  const at = Date.now() + 5 * 60000
  await db.timers.bulkPut([
    { id: 'fut', nid: 77, name: 'Krumpli', total: 600000, left: 600000, end: at, createdAt: 1 },
    { id: 'all', nid: 78, name: 'Rizs', total: 600000, left: 300000, end: null, createdAt: 2 },
    { id: 'lejart', nid: 79, name: 'Tojás', total: 600000, left: 600000, end: Date.now() - 1000, createdAt: 3 },
  ])
  const calls: string[] = []
  setNotifier({ schedule: async (nid, when, title) => { calls.push(`${nid} ${when} ${title}`) }, cancel: async () => {} })
  render(<App />)
  await waitFor(() => expect(calls).toEqual([`77 ${at} Lejárt: Krumpli`]))
  await db.timers.clear()
})
