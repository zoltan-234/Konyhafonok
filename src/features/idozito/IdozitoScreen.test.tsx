import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { handleBack } from '../../platform/back'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb, type Timer } from '../../data/db'
import { listTimers } from '../../data/timers'
import { IdozitoScreen } from './IdozitoScreen'

let d: AppDb
let now = 1e12
const onBack = vi.fn()
const mk = (name: string, min: number, createdAt: number): Timer => ({ id: name, nid: createdAt, name, total: min * 60000, left: min * 60000, end: null, createdAt })
beforeEach(async () => {
  d = openDb('t-' + crypto.randomUUID()); now = 1e12; onBack.mockReset()
  await d.timers.bulkPut([mk('Csirke', 45, 1), mk('Krumpli', 20, 2)])
})
afterEach(() => d.close())

async function setup() {
  const user = userEvent.setup()
  render(<IdozitoScreen db={d} getNow={() => now} onBack={onBack} />)
  await screen.findByText('20:00')
  return user
}
const go = (sec: number) => { now += sec * 1000 }
const card = (name: string) => screen.getAllByText(name).map((e) => e.closest('[data-timer]')).find(Boolean) as HTMLElement
function btn(name: string, text: string): HTMLElement {
  const b = [...card(name).querySelectorAll('button')].find((x) => x.textContent === text || x.getAttribute('aria-label') === text)
  if (!b) throw new Error(`nincs „${text}” gomb: ${name}`)
  return b
}

test('több fut egyszerre, szünet, lejárat, +1 perc, leállítás', async () => {
  const user = await setup()
  expect(screen.getByText('20:00')).toBeVisible(); expect(screen.getByText('45:00')).toBeVisible()
  expect(screen.getByText('egyik sem fut')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Mind indul' }))
  expect(await screen.findByText('2 fut egyszerre')).toBeVisible()
  go(60); expect(await screen.findByText('19:00')).toBeVisible(); expect(screen.getByText('44:00')).toBeVisible()
  await user.click(btn('Krumpli', 'Szünet'))
  go(60); expect(await screen.findByText('43:00')).toBeVisible(); expect(screen.getByText('19:00')).toBeVisible()
  expect(screen.getByText('1 fut egyszerre')).toBeVisible()
  await user.click(btn('Krumpli', 'Folytatás')); go(1); expect(await screen.findByText('18:59')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  await user.click(screen.getByRole('button', { name: 'Rizs' }))
  await user.click(screen.getByRole('button', { name: '5 perc' }))
  await user.click(screen.getByRole('button', { name: 'Indítás' }))
  expect(await screen.findByText('3 fut egyszerre')).toBeVisible(); expect(screen.getByText('05:00')).toBeVisible()
  go(301); expect(await screen.findByText('Lejárt: Rizs')).toBeVisible(); expect(screen.getByText('00:00')).toBeVisible()
  await user.click(btn('Rizs', 'Még egy perc')); expect(await screen.findByText('01:00')).toBeVisible()
  expect(screen.queryByText('Lejárt: Rizs')).toBeNull()
  go(61); await user.click(await waitFor(() => btn('Rizs', 'Leállítás')))
  expect(await screen.findByText('indításra vár')).toBeVisible(); expect(screen.getByText('05:00')).toBeVisible()
})

test('saját idő és név, törlés rákérdezéssel', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  await user.click(screen.getByRole('button', { name: '30 perc' }))
  fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Óra' }), { key: 'ArrowUp' })
  await user.type(screen.getByLabelText('Mire állítod?'), 'bab')
  await user.click(screen.getByRole('button', { name: 'Indítás' }))
  expect(await screen.findByText('1:30:00')).toBeVisible(); expect(screen.getByText('Bab')).toBeVisible()
  await user.click(btn('Bab', 'Időzítő törlése'))
  expect(screen.getByText('Biztos törlöd? Bab')).toBeVisible()
  go(5); await user.click(btn('Biztos törlöd? Bab', 'Mégse'))
  expect(screen.queryByText(/Biztos/)).toBeNull(); expect(screen.getByText('Bab')).toBeVisible()
  await user.click(btn('Bab', 'Időzítő törlése')); await user.click(btn('Biztos törlöd? Bab', 'Törlés'))
  await waitFor(() => expect(screen.queryByText('Bab')).toBeNull())
  // el sem indult: rögtön törlődik
  await user.click(btn('Krumpli', 'Időzítő törlése'))
  await waitFor(() => expect(screen.queryByText('20:00')).toBeNull())
  // lejárt közben a kérdés eltűnik
  await user.click(btn('Csirke', 'Indítás'))
  await user.click(btn('Csirke', 'Időzítő törlése')); expect(screen.getByText('Biztos törlöd? Csirke')).toBeVisible()
  go(3600); expect(await screen.findByText('Lejárt: Csirke')).toBeVisible(); expect(screen.queryByText(/Biztos/)).toBeNull()
  await user.click(btn('Csirke', 'Időzítő törlése'))
  expect(await screen.findByText(/^Nincs időzítő\./)).toBeVisible()
  expect(await listTimers(d)).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Vissza' })); expect(onBack).toHaveBeenCalled()
})

const wheel = (name: string) => screen.getByRole('spinbutton', { name })
const val = (name: string) => wheel(name).getAttribute('aria-valuenow')

test('a + gomb teljes lapot nyit: legfelül a tekerők, a lista nem látszik', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  const page = screen.getByRole('dialog', { name: 'Új időzítő' })
  expect(page).toBeVisible()
  expect(screen.queryByText('20:00')).toBeNull()
  expect([val('Óra'), val('Perc'), val('Másodperc')]).toEqual(['0', '10', '0'])
  // a tekerők a lap tetején, a név mező előtt
  expect(wheel('Másodperc').compareDocumentPosition(screen.getByLabelText('Mire állítod?')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Krumpli' }))
  expect(screen.getByLabelText('Mire állítod?')).toHaveValue('Krumpli')
  expect([val('Óra'), val('Perc'), val('Másodperc')]).toEqual(['0', '20', '0'])
})

test('másodpercre pontos; 0:00:00 nem indítható', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  await user.click(screen.getByRole('button', { name: '5 perc' }))
  for (let i = 0; i < 5; i++) fireEvent.keyDown(wheel('Perc'), { key: 'ArrowDown' })
  expect(screen.getByRole('button', { name: 'Indítás' })).toBeDisabled()
  fireEvent.keyDown(wheel('Másodperc'), { key: 'ArrowDown' })
  await user.click(screen.getByRole('button', { name: 'Indítás' }))
  expect(await screen.findByText('00:59')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('a telefon Vissza gombja a lapot zárja, nem az Időzítőt', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  await waitFor(() => expect(handleBack()).toBe(true))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByText('20:00')).toBeVisible()
  expect(onBack).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  await user.click(screen.getByRole('button', { name: 'Bezárás' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
