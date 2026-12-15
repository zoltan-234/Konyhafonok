import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { handleBack } from '../../platform/back'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb } from '../../data/db'
import { addPantry, listPantry, setExp } from '../../data/pantry'
import { listItems } from '../../data/list'
import { guessFor, learn } from '../../data/learned'
import { addWord, listWords } from '../../data/words'
import { ItthonScreen } from './ItthonScreen'

let d: AppDb
beforeEach(async () => {
  d = openDb('t-' + crypto.randomUUID())
  await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Hűtő'] })
  await addPantry(d, { name: 'Bors', qty: 1, unit: 'tasak', tags: ['Fűszer'] })
})
afterEach(() => d.close())

async function setup() {
  const user = userEvent.setup()
  render(<ItthonScreen db={d} />)
  await screen.findByText('Tojás')
  return user
}
const sheet = () => within(screen.getByRole('dialog', { name: 'Mi van itthon?' }))
const unit = async (user: ReturnType<typeof userEvent.setup>, u: string) => {
  await user.click(screen.getByRole('button', { name: /^Mértékegység: / }))
  await user.click(within(screen.getByRole('group', { name: 'Mértékegység' })).getByRole('button', { name: u }))
}

test('felvétel tizedesvesszővel', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'tej')
  await user.clear(screen.getByLabelText('Mennyiség'))
  await user.type(screen.getByLabelText('Mennyiség'), '0,5')
  await unit(user, 'l')
  await user.click(sheet().getByRole('button', { name: 'Tejtermék' }))
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('Tej felvéve: Tejtermék')).toBeVisible()
  expect(await screen.findByText('0,5 l')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('meglévőhöz adja', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'tojás')
  await user.clear(screen.getByLabelText('Mennyiség'))
  await user.type(screen.getByLabelText('Mennyiség'), '10')
  await unit(user, 'db')
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('Tojás már volt, hozzáadtam')).toBeVisible()
  expect(await screen.findByText('20 db')).toBeVisible()
})

test('nem váltható egység: szól és nyitva marad', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'tojas')
  await unit(user, 'l')
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('Tojás már szerepel, db-ban vezeted. Válaszd azt az egységet.')).toBeVisible()
  expect(screen.getByRole('dialog')).toBeVisible()
})

test('darabban vezetett tételhez kilóban: megkérdezi a darabsúlyt, utána hozzáadja', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'tojas')
  await unit(user, 'kg')
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  const w = within(await screen.findByRole('dialog', { name: 'Hány dkg 1 db Tojás?' }))
  await user.type(w.getByLabelText('Darabsúly dkg-ban'), '6')
  await user.click(w.getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Tojás már volt, hozzáadtam')).toBeVisible()
})

test('elfogyott egyszer', async () => {
  const user = await setup()
  await user.type(screen.getByLabelText('Keresés a készletben'), 'bors')
  await user.click(screen.getByRole('button', { name: 'Kevesebb' }))
  expect(await screen.findByText('Bors elfogyott')).toBeVisible()
  expect(await screen.findByText('0 tasak')).toBeVisible()
  expect(screen.getByText('2 alapanyag · 1 kifogyóban')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Több' }))
  expect(await screen.findByText('1 tasak')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Kevesebb' }))
  await user.click(screen.getByRole('button', { name: 'Kevesebb' }))
  expect(await screen.findByText('0 tasak')).toBeVisible()
})

test('nulláról csökkentve nem szól újra', async () => {
  const user = await setup()
  await user.type(screen.getByLabelText('Keresés a készletben'), 'bors')
  await user.click(screen.getByRole('button', { name: 'Kevesebb' }))
  expect(await screen.findByText('Bors elfogyott')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.click(sheet().getByRole('button', { name: 'Mégse' }))
  expect(screen.queryByText('Bors elfogyott')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Kevesebb' }))
  expect(await screen.findByText('0 tasak')).toBeVisible()
  expect(screen.queryByText('Bors elfogyott')).toBeNull()
})

test('nincs találat → felvétel a keresett névvel', async () => {
  const user = await setup()
  await user.type(screen.getByLabelText('Keresés a készletben'), 'zab')
  expect(await screen.findByText('Nincs ilyen itthon.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Mégis van itthon, felveszem' }))
  expect(screen.getByLabelText('Alapanyag neve')).toHaveValue('zab')
})

test('üres név és rossz mennyiség', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('Írd be, mi az')).toBeVisible()
  await user.type(screen.getByLabelText('Alapanyag neve'), 'x')
  await user.clear(screen.getByLabelText('Mennyiség'))
  await user.type(screen.getByLabelText('Mennyiség'), 'abc')
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('Adj meg egy mennyiséget')).toBeVisible()
})

test('a Fűszer címke tasakra állítja az egységet', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.click(sheet().getByRole('button', { name: 'Fűszer' }))
  expect(sheet().getByRole('button', { name: 'Mértékegység: tasak' })).toBeVisible()
})

test('kiválasztott szűrővel nyílik a felvétel, Enterrel is felvesz', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Kamra' }))
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  expect(sheet().getByRole('button', { name: 'Kamra' })).toHaveAttribute('aria-pressed', 'true')
  await user.type(screen.getByLabelText('Alapanyag neve'), 'liszt{Enter}')
  expect(await screen.findByText('Liszt felvéve: Kamra')).toBeVisible()
})

test('két gyors koppintás két lépés', async () => {
  const user = await setup()
  await user.type(screen.getByLabelText('Keresés a készletben'), 'tojás')
  const dec = screen.getByRole('button', { name: 'Kevesebb' })
  dec.click(); dec.click()
  expect(await screen.findByText('8 db')).toBeVisible()
})

test('a hibaüzenet a felvételi ablak fölött látszik', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  await screen.findByText('Írd be, mi az'); const toast = screen.getByRole('status')
  expect(Number(toast.style.zIndex)).toBeGreaterThan(Number(screen.getByRole('dialog').style.zIndex))
})

test('a vissza gomb bezárja a felvételi ablakot', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  expect(screen.getByRole('dialog')).toBeVisible()
  act(() => { expect(handleBack()).toBe(true) })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(handleBack()).toBe(false)
})

async function setup2() {
  const user = userEvent.setup()
  render(<ItthonScreen db={d} today="2026-12-08" />)
  await screen.findByText('Tojás')
  return user
}
const idOf = async (name: string) => (await listPantry(d)).find((x) => x.name === name)!.id
const rowNames = () => screen.getAllByRole('button', { name: / részletei$/ }).map((b) => b.getAttribute('aria-label')!.replace(' részletei', ''))

test('értesítő sáv és Megnézem', async () => {
  await addPantry(d, { name: 'Tejföl', qty: 1, unit: 'dl', tags: ['Hűtő'] })
  await setExp(d, await idOf('Tejföl'), '2026-12-09')
  const user = await setup2()
  expect(await screen.findByText('1 tétel hamarosan lejár')).toBeVisible()
  expect(screen.getByText('Tejföl (holnap)')).toBeVisible()
  expect(screen.getByText('holnap lejár')).toBeVisible()
  expect(screen.getByText('3 alapanyag · 0 kifogyóban · 1 lejár')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Megnézem' }))
  expect(screen.getByRole('button', { name: 'Lejárat szerint' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByText('1 tétel hamarosan lejár')).toBeNull()
  expect(screen.getByText('1 tétel dátummal')).toBeVisible()
  expect(rowNames()).toEqual(['Tejföl'])
})

test('értesítő bezárása', async () => {
  await addPantry(d, { name: 'Tejföl', qty: 1, unit: 'dl', tags: ['Hűtő'] })
  await setExp(d, await idOf('Tejföl'), '2026-12-07')
  const user = await setup2()
  expect(await screen.findByText('Tejföl (lejárt)')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Értesítés bezárása' }))
  expect(screen.queryByText('1 tétel hamarosan lejár')).toBeNull()
})

test('csillag: kedvenc elöl', async () => {
  const user = await setup2()
  expect(rowNames()).toEqual(['Bors', 'Tojás'])
  await user.click(screen.getByRole('button', { name: 'Kedvencnek jelölés: Tojás' }))
  expect(await screen.findByRole('button', { name: 'Kedvenc: Tojás' })).toHaveAttribute('aria-pressed', 'true')
  expect(rowNames()).toEqual(['Tojás', 'Bors'])
  await user.click(screen.getByRole('button', { name: '★ Kedvencek' }))
  expect(rowNames()).toEqual(['Tojás'])
})

test('üres kedvencek és lejárat szöveg', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: '★ Kedvencek' }))
  expect(screen.getByText('Még nincs kedvenced. Koppints egy tétel csillagára.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Lejárat szerint' }))
  expect(screen.getByText('Egyik tételnél sincs lejárati dátum. Koppints egy tétel nevére, és add meg.')).toBeVisible()
})

test('minimum alá csökkentve felírja és szól', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  const dlg = within(screen.getByRole('dialog', { name: 'Tojás' }))
  expect(dlg.getByText('Hűtő · most 10 db')).toBeVisible()
  await user.click(dlg.getByRole('switch', { name: 'Mindig legyen itthon' }))
  await waitFor(() => expect(dlg.getByRole('switch', { name: 'Mindig legyen itthon' })).toHaveAttribute('aria-checked', 'true'))
  for (let i = 0; i < 5; i++) await user.click(dlg.getByRole('button', { name: 'Több legyen a legkevesebb' }))
  expect(await dlg.findByText('6 db')).toBeVisible()
  await user.click(dlg.getByRole('button', { name: 'Kész' }))
  expect(await screen.findByText('Hűtő · legalább 6 db')).toBeVisible()
  const row = () => within(screen.getByRole('button', { name: 'Tojás részletei' }).closest('.row') as HTMLElement)
  for (let i = 0; i < 5; i++) await user.click(row().getByRole('button', { name: 'Kevesebb' }))
  expect(await screen.findByText('Tojás: kevesebb van itthon, mint 6 db, felírtam a listára')).toBeVisible()
  expect(await screen.findByRole('button', { name: 'listán ✓' })).toBeVisible()
  expect(screen.getByText('kevés')).toBeVisible()
  expect((await listItems(d)).map((x) => [x.name, x.qty])).toEqual([['Tojás', 1]])
  await user.click(screen.getByRole('button', { name: 'listán ✓' }))
  expect(await screen.findByText('Tojás lekerült a listáról')).toBeVisible()
  expect(await screen.findByRole('button', { name: '+ Listára' })).toBeVisible()
  expect(await listItems(d)).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  expect(await screen.findByRole('button', { name: 'listán ✓' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'listán ✓' }))
  await screen.findByRole('button', { name: '+ Listára' })
  await user.click(screen.getByRole('button', { name: '+ Listára' }))
  expect(await screen.findByText('Tojás felkerült a listára')).toBeVisible()
  expect((await listItems(d)).map((x) => [x.name, x.qty])).toEqual([['Tojás', 1]])
})

test('felírom a listára a keresett szót', async () => {
  const user = await setup2()
  await user.type(screen.getByLabelText('Keresés a készletben'), 'zab')
  await user.click(screen.getByRole('button', { name: 'Felírom a listára: zab' }))
  expect(await screen.findByText('zab felkerült a listára')).toBeVisible()
  expect(screen.getByLabelText('Keresés a készletben')).toHaveValue('')
  expect((await listItems(d)).map((x) => x.name)).toEqual(['Zab'])
})

test('csoport: hibák, mentés, törlés visszavonással', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: '+ Csoport' }))
  const g = () => within(screen.getByRole('dialog', { name: /csoport/i }))
  await user.click(g().getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Adj nevet a csoportnak')).toBeVisible()
  await user.type(g().getByLabelText('Csoport neve'), 'Hűtő')
  await user.click(g().getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Ilyen nevű szűrő már van')).toBeVisible()
  await user.clear(g().getByLabelText('Csoport neve'))
  await user.type(g().getByLabelText('Csoport neve'), 'Reggeli')
  await user.click(g().getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Válassz legalább egy tételt')).toBeVisible()
  await user.click(g().getByRole('button', { name: 'Tojás' }))
  expect(g().getByText('Mi tartozzon bele? · 1 kiválasztva')).toBeVisible()
  await user.click(g().getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Reggeli elmentve, 1 tétel')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('Reggeli · 1 tétel')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Reggeli' })).toHaveAttribute('aria-pressed', 'true')
  expect(rowNames()).toEqual(['Tojás'])
  await user.click(screen.getByRole('button', { name: 'Csoport szerkesztése' }))
  await user.click(g().getByRole('button', { name: 'Csoport törlése' }))
  expect(await screen.findByText('Reggeli csoport törölve, a tételek megmaradtak')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Mind' })).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Reggeli' })).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  expect(await screen.findByRole('button', { name: 'Reggeli' })).toBeVisible()
})

test('új csoport a részletekből, a tétel már benne', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: 'Bors részletei' }))
  await user.click(screen.getByRole('button', { name: '+ Új csoport' }))
  const g = within(screen.getByRole('dialog', { name: 'Új csoport' }))
  expect(g.getByText('Mi tartozzon bele? · 1 kiválasztva')).toBeVisible()
  await user.type(g.getByLabelText('Csoport neve'), 'Fűszerek')
  await user.click(g.getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Fűszerek elmentve, 1 tétel')).toBeVisible()
  const dlg = within(screen.getByRole('dialog', { name: 'Bors' }))
  expect(dlg.getByRole('button', { name: 'Fűszerek' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(dlg.getByRole('button', { name: 'Fűszerek' }))
  expect(await dlg.findByRole('button', { name: 'Fűszerek', pressed: false })).toBeVisible()
})

test('lejárat a részletekben', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  const dlg = within(screen.getByRole('dialog', { name: 'Tojás' }))
  expect(dlg.getByText('Csak szól, ha 3 napon belül lejár. A tervezés és az ajánló nem számol vele.')).toBeVisible()
  const inp = dlg.getByLabelText('Lejárat dátuma')
  await user.type(inp, '2026-12-10')
  expect(await dlg.findByText('2 nap múlva lejár, szólok róla')).toBeVisible()
  await user.clear(inp); await user.type(inp, '2026-12-20')
  expect(await dlg.findByText('lejár 12 nap múlva, 3 nappal előtte szólok')).toBeVisible()
  await user.click(dlg.getByRole('button', { name: 'Nem figyelem' }))
  await waitFor(() => expect(dlg.queryByText(/szólok/)).toBeNull())
  expect((await listPantry(d)).find((x) => x.name === 'Tojás')!.exp).toBeUndefined()
})

test('kedvenc a részletekben', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  const dlg = within(screen.getByRole('dialog', { name: 'Tojás' }))
  await user.click(dlg.getByRole('button', { name: 'Kedvencnek jelölés' }))
  expect(await dlg.findByRole('button', { name: 'Kedvenc, levétel a kedvencekről' })).toHaveTextContent('Kedvenc')
})

test('hely átírása a részletekben', async () => {
  const user = await setup2()
  await user.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  const dlg = within(screen.getByRole('dialog', { name: 'Tojás' }))
  const tags = within(dlg.getByRole('group', { name: 'Hova tartozik?' }))
  await user.click(tags.getByRole('button', { name: 'Kamra' }))
  await user.click(tags.getByRole('button', { name: 'Hűtő' }))
  await waitFor(async () => expect((await listPantry(d)).find((x) => x.name === 'Tojás')!.tags).toEqual(['Kamra']))
  await user.click(tags.getByRole('button', { name: 'Kamra' }))
  expect(await screen.findByText('Legalább egy hely kell')).toBeVisible()
  expect((await listPantry(d)).find((x) => x.name === 'Tojás')!.tags).toEqual(['Kamra'])
  expect((await guessFor(d, 'tojás')).place).toBe('Kamra')
})

test('felvételnél a megjegyzett hely előre kijelölve', async () => {
  await learn(d, 'Vaj', { place: 'Kamra' })
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'vaj')
  await waitFor(() => expect(sheet().getByRole('button', { name: 'Kamra' })).toHaveAttribute('aria-pressed', 'true'))
  await user.click(sheet().getByRole('button', { name: 'Polc' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'x')
  expect(sheet().getByRole('button', { name: 'Polc' })).toHaveAttribute('aria-pressed', 'true')
})

test('a háztartási tételek külön nézetben vannak', async () => {
  await addPantry(d, { name: 'Mosogatószer', qty: 1, unit: 'db', tags: ['Szekrény'], kind: 'haztartas' })
  const user = await setup()
  expect(screen.getByRole('tab', { name: 'Kaja' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.queryByText('Mosogatószer')).toBeNull()
  expect(screen.getByText(/^2 alapanyag/)).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'Háztartás' }))
  expect(await screen.findByText('Mosogatószer')).toBeVisible()
  expect(screen.queryByText('Tojás')).toBeNull()
  expect(screen.getByText(/^1 alapanyag/)).toBeVisible()
})

test('Háztartás nézetben felvett tétel háztartási, Szekrény az alap hely', async () => {
  const user = await setup()
  await user.click(screen.getByRole('tab', { name: 'Háztartás' }))
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  expect(sheet().getByRole('button', { name: 'Szekrény' })).toHaveAttribute('aria-pressed', 'true')
  await user.type(screen.getByLabelText('Alapanyag neve'), 'szivacs')
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('Szivacs')).toBeVisible()
  expect((await listPantry(d)).find((p) => p.name === 'Szivacs')?.kind).toBe('haztartas')
})

test('a részletekben átrakható a másik nézetbe', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  await user.click(screen.getByRole('button', { name: 'Háztartáshoz teszem' }))
  expect(await screen.findByText('Tojás átkerült a Háztartáshoz')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText('Tojás')).toBeNull()
  await user.click(screen.getByRole('tab', { name: 'Háztartás' }))
  await user.click(await screen.findByRole('button', { name: 'Tojás részletei' }))
  await user.click(screen.getByRole('button', { name: 'Kajához teszem' }))
  expect(await screen.findByText('Tojás átkerült a Kajához')).toBeVisible()
})

// --- elhúzásos törlés ---
function swipe(name: string, dx: number, dy = 5) {
  const el = screen.getByText(name).closest('[data-testid="pantry-swipe"]') as HTMLElement
  fireEvent.pointerDown(el, { clientX: 300, clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(el, { clientX: 300 + dx, clientY: 100 + dy, pointerId: 1 })
  fireEvent.pointerUp(el, { clientX: 300 + dx, clientY: 100 + dy, pointerId: 1 })
}

test('balra húzva előjön a kuka, koppintásra törlődik, visszavonható', async () => {
  const user = await setup()
  expect(screen.queryByRole('button', { name: 'Törlés: Tojás' })).toBeNull()
  swipe('Tojás', -100)
  await user.click(screen.getByRole('button', { name: 'Törlés: Tojás' }))
  expect(await screen.findByText('Tojás törölve')).toBeVisible()
  await waitFor(() => expect(screen.queryByText('Tojás')).toBeNull())
  expect((await listPantry(d)).map((x) => x.name)).toEqual(['Bors'])
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  expect(await screen.findByText('Tojás')).toBeVisible()
})

test('függőleges mozgás nem húzza el a sort', async () => {
  await setup()
  swipe('Tojás', -10, 100)
  expect(screen.queryByRole('button', { name: 'Törlés: Tojás' })).toBeNull()
})

test('kis húzás visszaugrik, másik sor elhúzásakor az előző bezárul', async () => {
  await setup()
  swipe('Tojás', -20)
  expect(screen.queryByRole('button', { name: 'Törlés: Tojás' })).toBeNull()
  swipe('Tojás', -100)
  expect(screen.getByRole('button', { name: 'Törlés: Tojás' })).toBeInTheDocument()
  swipe('Bors', -100)
  expect(screen.getByRole('button', { name: 'Törlés: Bors' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Törlés: Tojás' })).toBeNull()
})

test('a húzás végén érkező kattintás nem csukja vissza és nem nyit részleteket', async () => {
  await setup()
  swipe('Tojás', -100)
  fireEvent.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  expect(screen.getByRole('button', { name: 'Törlés: Tojás' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('az eltolás nem a .row elemen van (annak belépő animációja felülírná)', async () => {
  await setup()
  swipe('Tojás', -100)
  const moved = [...(screen.getByText('Tojás').closest('[data-testid="pantry-swipe"]') as HTMLElement).querySelectorAll<HTMLElement>('*')].find((x) => x.style.transform)
  expect(moved).toBeDefined()
  expect(moved!.classList.contains('row')).toBe(false)
})

test('nincs mennyiség: „van” látszik, a − elfogyottra teszi, a + vissza', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  await user.type(screen.getByLabelText('Alapanyag neve'), 'só')
  await unit(user, 'nincs mennyiség')
  expect(screen.queryByLabelText('Mennyiség')).toBeNull()
  await user.click(sheet().getByRole('button', { name: 'Fűszer' }))
  await user.click(sheet().getByRole('button', { name: 'Felvétel' }))
  expect(await screen.findByText('van')).toBeVisible()
  const row = within(screen.getByText('Só').closest('.row') as HTMLElement)
  await user.click(row.getByRole('button', { name: 'Kevesebb' }))
  expect(await row.findByText('elfogyott')).toBeVisible()
  await user.click(row.getByRole('button', { name: 'Több' }))
  expect(await row.findByText('van')).toBeVisible()
})

test('a részletekben átírható a mennyiség és az egység', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Tojás részletei' }))
  await user.clear(screen.getByLabelText('Mennyiség')); await user.type(screen.getByLabelText('Mennyiség'), '7{Enter}')
  expect(await screen.findByText('7 db')).toBeVisible()
  await unit(user, 'nincs mennyiség')
  expect(await screen.findByText('van')).toBeVisible()
  expect((await listPantry(d)).find((p) => p.name === 'Tojás')).toMatchObject({ qty: 1, unit: 'van' })
})

test('szókincs: elírt névre javasol, az ismeretlent a ⊕ megjegyzi', async () => {
  await addWord(d, 'Krumpli')
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Alapanyag hozzáadása' }))
  const name = screen.getByLabelText('Alapanyag neve')
  await user.type(name, 'krumli')
  await user.click(await screen.findByRole('button', { name: 'Krumpli' }))
  expect(name).toHaveValue('Krumpli')
  expect(screen.queryByRole('group', { name: 'Javaslatok' })).toBeNull()
  expect(screen.queryByRole('button', { name: /^Megjegyzem/ })).toBeNull()
  await user.clear(name); await user.type(name, 'mangó')
  await user.click(screen.getByRole('button', { name: 'Megjegyzem a szókincsbe: Mangó' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Megjegyzem/ })).toBeNull())
  expect((await listWords(d)).map((w) => w.name)).toEqual(['Krumpli', 'Mangó'])
})
