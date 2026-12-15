import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeBackup } from '../../data/backup'
import { openDb, type AppDb } from '../../data/db'
import { addWord, listWords } from '../../data/words'
import { addPantry } from '../../data/pantry'
import { DEFAULT_BACKUP, getSetting, setSetting, type BackupSetting } from '../../data/settings'
import { handleBack } from '../../platform/back'
import { setBackupIo, type BackupIo } from '../../platform/backup-file'
import { BeallitasokScreen } from './BeallitasokScreen'

let d: AppDb
const onBack = vi.fn()
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()); onBack.mockReset() })
afterEach(() => d.close())

test('napok és adag lépnek, a határon megállnak', async () => {
  const user = userEvent.setup()
  await setSetting(d, 'servings', 20)
  render(<BeallitasokScreen db={d} onBack={onBack} />)
  await screen.findByText('3 nap')
  await user.click(screen.getByRole('button', { name: 'Több nap' }))
  await waitFor(async () => expect(await getSetting(d, 'expDays', 3)).toBe(4))
  await screen.findByText('20 adag')
  await user.click(screen.getByRole('button', { name: 'Több adag' }))
  expect(await getSetting(d, 'servings', 4)).toBe(20)
})

test('az utolsó étkezés nem kapcsolható ki', async () => {
  const user = userEvent.setup()
  render(<BeallitasokScreen db={d} onBack={onBack} />)
  await user.click(await screen.findByRole('button', { name: 'Ebéd', pressed: true }))
  await screen.findByRole('button', { name: 'Ebéd', pressed: false })
  await user.click(screen.getByRole('button', { name: 'Vacsora', pressed: true }))
  expect(await screen.findByText('Legalább egy étkezés maradjon')).toBeInTheDocument()
  expect(await getSetting(d, 'meals', [])).toEqual(['v'])
  await user.click(screen.getByRole('button', { name: 'Reggeli' }))
  await waitFor(async () => expect(await getSetting(d, 'meals', [])).toEqual(['r', 'v']))
})

test('hang és kijelző kapcsolók', async () => {
  const user = userEvent.setup()
  render(<BeallitasokScreen db={d} onBack={onBack} />)
  const beep = await screen.findByRole('switch', { name: 'Időzítő hangja' })
  expect(beep).toHaveAttribute('aria-checked', 'true')
  await user.click(beep)
  await waitFor(() => expect(beep).toHaveAttribute('aria-checked', 'false'))
  expect(await getSetting(d, 'beep', true)).toBe(false)
  const wake = screen.getByRole('switch', { name: 'Ne aludjon el a kijelző' })
  await user.click(wake)
  await waitFor(async () => expect(await getSetting(d, 'wake', true)).toBe(false))
})

test('a vissza gomb bezárja', async () => {
  const user = userEvent.setup()
  render(<BeallitasokScreen db={d} onBack={onBack} />)
  await user.click(screen.getByRole('button', { name: 'Vissza' }))
  expect(onBack).toHaveBeenCalled()
})

// --- Adatok mentése ---
const TODAY = '2026-12-14'
function fakeIo(over: Partial<BackupIo> = {}) {
  const calls = { write: [] as string[], saveLocal: [] as string[], share: [] as string[] }
  const io: BackupIo = {
    pick: async () => ({ uri: 'content://x', name: 'recept-mentes.zip' }),
    write: async (uri) => { calls.write.push(uri); await new Promise((r) => setTimeout(r, 20)) },
    saveLocal: async (n) => { calls.saveLocal.push(n) },
    share: async (n) => { calls.share.push(n) },
    ...over,
  }
  setBackupIo(io)
  return calls
}
async function openSave() {
  const user = userEvent.setup()
  render(<BeallitasokScreen db={d} onBack={onBack} today={TODAY} />)
  await user.click(await screen.findByRole('button', { name: 'Adatok mentése' }))
  await screen.findByRole('heading', { name: 'Adatok mentése' })
  // a fejléc előbb látszik, mint az oldal tartalma
  await screen.findByRole('button', { name: 'Mentés most' })
  return user
}
const fileInput = () => screen.getByLabelText('Mentésfájl betöltése') as HTMLInputElement
const backup = () => getSetting<BackupSetting>(d, 'backup', DEFAULT_BACKUP)

test('hely kiválasztása és mentés most; dupla koppintásra egyszer ment', async () => {
  const calls = fakeIo()
  const user = await openSave()
  await user.click(screen.getByRole('button', { name: 'Hely kiválasztása' }))
  expect(await screen.findByText('Fájl: recept-mentes.zip')).toBeInTheDocument()
  await waitFor(() => expect(calls.write).toHaveLength(1))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Mentés most' })).toBeEnabled())
  const btn = screen.getByRole('button', { name: 'Mentés most' })
  await user.dblClick(btn)
  // a „Mentve ide” üzenet az előző mentésből még kint lehet: a gomb visszaállását várjuk
  await waitFor(() => expect(screen.getByRole('button', { name: 'Mentés most' })).toBeEnabled())
  expect(screen.getByText('Mentve ide: recept-mentes.zip')).toBeInTheDocument()
  expect(calls.write).toEqual(['content://x', 'content://x'])
  expect((await backup()).last?.createdAt).toBe(TODAY)
  expect(screen.getByText(/^dec\. 14\. · /)).toBeInTheDocument()
})

test('sikertelen mentés: látszik a hiba, nem írja, hogy sikerült', async () => {
  fakeIo({ write: async () => { throw new Error('nincs engedély') } })
  await setSetting(d, 'backup', { auto: true, uri: 'content://x', name: 'recept-mentes.zip' })
  const user = await openSave()
  await user.click(screen.getByRole('button', { name: 'Mentés most' }))
  expect(await screen.findAllByText('Nem sikerült menteni ide: recept-mentes.zip. Válassz új helyet.')).not.toHaveLength(0)
  expect(screen.queryByText(/^Mentve ide/)).toBeNull()
  expect((await backup()).last).toBeUndefined()
  expect(screen.getByRole('button', { name: 'Másik hely' })).toBeInTheDocument()
  expect(screen.getAllByText(/Válassz új helyet/)).not.toHaveLength(0)
})

test('betöltés: rákérdez, előtte ment, aztán cserél', async () => {
  const calls = fakeIo()
  const src = openDb('t-' + crypto.randomUUID())
  await addPantry(src, { name: 'Sajt', qty: 2, unit: 'db', tags: ['Hűtő'] })
  const zip = await makeBackup(src, '2026-12-01')
  src.close()
  await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Kamra'] })
  const user = await openSave()
  const file = () => new File([zip as BlobPart], 'recept-mentes-2026-12-01.zip', { type: 'application/zip' })
  await user.upload(fileInput(), file())
  expect(await screen.findByRole('dialog', { name: 'Betöltöd a mentést?' })).toHaveTextContent('Kiválasztott fájl: recept-mentes-2026-12-01.zip')
  await user.click(screen.getByRole('button', { name: 'Mégse' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await d.pantry.toArray()).map((p) => p.name)).toEqual(['Tojás'])
  await user.upload(fileInput(), file())
  await user.click(await screen.findByRole('button', { name: 'Betöltés' }))
  expect(await screen.findByText('Mentés betöltve: dec. 1. állapot. A korábbit is elmentettem.')).toBeInTheDocument()
  expect(calls.saveLocal).toHaveLength(1)
  expect(calls.saveLocal[0]).toMatch(new RegExp(`^betoltes-elott-${TODAY}-\\d+\\.zip$`))
  expect((await d.pantry.toArray()).map((p) => p.name)).toEqual(['Sajt'])
})

test('betöltés: ha az előtte-mentés nem sikerül, nem tölt be', async () => {
  fakeIo({ saveLocal: async () => { throw new Error('nincs hely') } })
  const src = openDb('t-' + crypto.randomUUID())
  const zip = await makeBackup(src, '2026-12-01')
  src.close()
  await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Kamra'] })
  const user = await openSave()
  await user.upload(fileInput(), new File([zip as BlobPart], 'm.zip', { type: 'application/zip' }))
  await user.click(await screen.findByRole('button', { name: 'Betöltés' }))
  expect(await screen.findByText('Nem tudtam elmenteni a mostani állapotot, ezért nem töltöttem be')).toBeInTheDocument()
  expect((await d.pantry.toArray()).map((p) => p.name)).toEqual(['Tojás'])
})

test('idegen fájl betöltése csak üzenet', async () => {
  fakeIo()
  const user = await openSave()
  await user.upload(fileInput(), new File(['szia'], 'level.zip', { type: 'application/zip' }))
  expect(await screen.findByText('Ez nem a Konyhafőnök mentése')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('exportálás megosztással', async () => {
  const calls = fakeIo()
  const user = await openSave()
  await user.click(screen.getByRole('button', { name: 'Exportálás fájlba' }))
  expect(await screen.findByText(`Kész: recept-mentes-${TODAY}.zip. Küldd el magadnak, vagy tedd fel a Drive-ra.`)).toBeInTheDocument()
  expect(calls.share).toEqual([`recept-mentes-${TODAY}.zip`])
})

test('automatikus mentés kapcsoló', async () => {
  fakeIo()
  await setSetting(d, 'backup', { auto: true, uri: 'content://x', name: 'recept-mentes.zip' })
  const user = await openSave()
  await user.click(screen.getByRole('switch', { name: 'Havi automatikus mentés' }))
  expect(await screen.findByText('Kikapcsolva, csak kézzel mentesz')).toBeInTheDocument()
  expect(screen.getByText('nincs beállítva')).toBeInTheDocument()
  expect(screen.getByText('Automatikus mentés kikapcsolva')).toBeInTheDocument()
})

test('vissza: előbb a fő oldalra', async () => {
  fakeIo()
  const user = await openSave()
  act(() => { handleBack() })
  expect(await screen.findByRole('heading', { name: 'Beállítások' })).toBeInTheDocument()
  expect(onBack).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Vissza' }))
  expect(onBack).toHaveBeenCalled()
})

test('két betöltés ugyanazon a napon: a betöltés előtti mentések nem írják felül egymást', async () => {
  const calls = fakeIo()
  const src = openDb('t-' + crypto.randomUUID())
  const zip = await makeBackup(src, '2026-12-01')
  src.close()
  const user = await openSave()
  for (let i = 0; i < 2; i++) {
    await user.upload(fileInput(), new File([zip as BlobPart], 'm.zip', { type: 'application/zip' }))
    await user.click(await screen.findByRole('button', { name: 'Betöltés' }))
    await screen.findByText(/^Mentés betöltve/)
    // a második körben az első üzenete még látszhat: a mentést magát várjuk meg
    await waitFor(() => expect(calls.saveLocal).toHaveLength(i + 1))
  }
  expect(new Set(calls.saveLocal).size).toBe(2)
})

test('másik hely választása után azonnal ment oda', async () => {
  const calls = fakeIo()
  await setSetting(d, 'backup', { auto: true, uri: 'content://regi', name: 'regi.zip', last: { createdAt: TODAY, bytes: 1 } })
  const user = await openSave()
  await user.click(screen.getByRole('button', { name: 'Másik hely' }))
  expect(await screen.findByText('Mentve ide: recept-mentes.zip')).toBeInTheDocument()
  expect(calls.write).toEqual(['content://x'])
})

test('a fő oldal sora jelzi a sikertelen mentést', async () => {
  await setSetting(d, 'backup', { auto: true, uri: 'u', name: 'x.zip', error: 'Nem sikerült menteni ide: x.zip. Válassz új helyet.' })
  render(<BeallitasokScreen db={d} onBack={onBack} today={TODAY} />)
  expect(await screen.findByText(/Nem sikerült menteni/)).toBeInTheDocument()
})

test('Szókincs: keresés, felvétel, módosítás, törlés visszavonással', async () => {
  const user = userEvent.setup()
  await addWord(d, 'Krumli'); await addWord(d, 'Alma')
  render(<BeallitasokScreen db={d} onBack={onBack} />)
  await user.click(await screen.findByRole('button', { name: 'Szókincs' }))
  const find = await screen.findByLabelText('Keresés a szókincsben')
  await user.type(find, 'kru')
  expect(screen.queryByText('Alma')).toBeNull()
  await user.click(screen.getByRole('button', { name: /^Krumli/ }))
  await user.clear(screen.getByLabelText('Szó')); await user.type(screen.getByLabelText('Szó'), 'alma')
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByRole('dialog', { name: 'Alma már van a szókincsben' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Mégse' }))
  await user.click(screen.getByRole('button', { name: /^Krumli/ }))
  await user.clear(screen.getByLabelText('Szó')); await user.type(screen.getByLabelText('Szó'), 'krumpli')
  await user.click(within(screen.getByRole('group', { name: 'Részleg' })).getByRole('button', { name: 'Zöldség' }))
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Krumpli elmentve')).toBeVisible()
  await user.click(await screen.findByRole('button', { name: /^Krumpli/ }))
  await user.click(screen.getByRole('button', { name: 'Törlés' }))
  await waitFor(async () => expect((await listWords(d)).map((w) => w.name)).toEqual(['Alma']))
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  await waitFor(async () => expect(await listWords(d)).toContainEqual({ nameKey: 'krumpli', name: 'Krumpli', dept: 'Zöldség' }))
  await user.clear(find); await user.type(find, 'mangó')
  await user.click(screen.getByRole('button', { name: '+ Felveszem: Mangó' }))
  expect(await screen.findByRole('button', { name: /^Mangó/ })).toBeVisible()
})

test('Szókincs: átíráskor rákérdez, és mindenhol átírja; nemre marad', async () => {
  const user = userEvent.setup()
  await addWord(d, 'Krumli'); await addWord(d, 'Krumpli'); await addWord(d, 'Alna')
  await addPantry(d, { name: 'krumli', qty: 1, unit: 'kg', tags: ['Kamra'] }); await addPantry(d, { name: 'alna', qty: 1, unit: 'kg', tags: ['Kamra'] })
  render(<BeallitasokScreen db={d} onBack={onBack} />)
  await user.click(await screen.findByRole('button', { name: 'Szókincs' }))
  const edit = async (from: RegExp, to: string) => {
    await user.click(await screen.findByRole('button', { name: from }))
    await user.clear(screen.getByLabelText('Szó')); await user.type(screen.getByLabelText('Szó'), to)
    await user.click(screen.getByRole('button', { name: 'Mentés' }))
  }
  await edit(/^Alna/, 'alma')
  expect(await screen.findByText('1 itthoni tétel')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Nem, maradjon' }))
  await edit(/^Krumli/, 'krumpli')
  await user.click(await screen.findByRole('button', { name: 'Összevonom' }))
  expect(await screen.findByText('Krumli → Krumpli, mindenhol átírva')).toBeVisible()
  expect((await d.pantry.toArray()).map((p) => p.name).sort()).toEqual(['Alna', 'Krumpli'])
  expect((await listWords(d)).map((w) => w.name)).toEqual(['Alma', 'Krumpli'])
})
