import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb, type Recipe } from '../../data/db'
import { listItems } from '../../data/list'
import { listMenus, setSlot, slotsBetween } from '../../data/menu'
import { addPantry } from '../../data/pantry'
import { setSetting } from '../../data/settings'
import { normalize } from '../../domain/format'
import type { Unit } from '../../domain/units'
import { handleBack } from '../../platform/back'
import { HetiScreen } from './HetiScreen'

let d: AppDb
const onShowList = vi.fn()
const rec = (id: string, name: string, ings: [string, number, string][]): Recipe => ({
  id, name, nameKey: normalize(name), category: 'Főétel', minutes: 30, servings: 4, note: '', steps: [], createdAt: 0,
  ingredients: ings.map(([n, qty, unit]) => ({ name: n, qty, unit })),
})
const csirke = rec('csirke', 'Paprikás csirke', [['Csirkecomb', 1, 'kg'], ['Vöröshagyma', 2, 'db'], ['Tejföl', 4, 'dl'], ['Zöldpaprika', 2, 'db']])
const lecso = rec('lecso', 'Lecsó', [['Zöldpaprika', 6, 'db'], ['Paradicsom', 4, 'db'], ['Vöröshagyma', 2, 'db'], ['Tojás', 3, 'db']])

beforeEach(async () => {
  d = openDb('t-' + crypto.randomUUID())
  onShowList.mockReset()
  await d.recipes.bulkPut([csirke, lecso])
  for (const [name, qty, unit] of [['Csirkecomb', 1.2, 'kg'], ['Vöröshagyma', 5, 'db'], ['Tejföl', 1, 'dl'], ['Tojás', 10, 'db']] as [string, number, Unit][]) {
    await addPantry(d, { name, qty, unit, tags: ['Kamra'] })
  }
})
afterEach(() => d.close())

async function setup() {
  const user = userEvent.setup()
  render(<HetiScreen db={d} today="2026-12-08" onShowList={onShowList} />)
  await screen.findByText('dec. 7. – dec. 13.')
  return user
}
const dialog = (name: string) => within(screen.getByRole('dialog', { name }))

test('hét: választás, összesítő, listára, másik hét', async () => {
  const user = await setup()
  expect(screen.getByText('Még üres ez a hét')).toBeVisible()
  await user.click(screen.getAllByRole('button', { name: /^Ebéd/ })[0])
  expect(dialog('Hétfő, ebéd').getByRole('button', { name: 'Paprikás csirke 2 dolog hiányzik' })).toBeVisible()
  expect(dialog('Hétfő, ebéd').getByRole('button', { name: /Maradék/ })).toBeVisible()
  await user.click(dialog('Hétfő, ebéd').getByRole('button', { name: /Paprikás csirke/ }))
  expect(await screen.findByText('Paprikás csirke – hétfő ebéd')).toBeVisible()
  expect(await screen.findByText('2 tétel hiányzik a héthez')).toBeVisible()
  await user.click(screen.getByRole('button', { name: /tétel hiányzik a héthez/ }))
  expect(screen.getByText('3 dl')).toBeVisible()
  // a kinyitott összesítőt nem takarhatja a buborék
  expect(screen.queryByText('Paprikás csirke – hétfő ebéd')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Listára' }))
  expect(await screen.findByText('2 tétel felkerült a listára')).toBeVisible()
  expect((await listItems(d)).map((x) => x.name).sort()).toEqual(['Tejföl', 'Zöldpaprika'])
  await user.click(await screen.findByRole('button', { name: 'Megnézem' }))
  expect(onShowList).toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Következő hét' }))
  expect(screen.getByText('dec. 14. – dec. 20.')).toBeVisible()
  expect(await screen.findByText('Még üres ez a hét')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Következő hét' }))
  await user.click(screen.getByRole('button', { name: 'Következő hét' }))
  expect(screen.getByText('dec. 28. – jan. 3.')).toBeVisible()
})

test('fogás törlése visszavonással, csak az ő része jön le a listáról', async () => {
  await setSlot(d, '2026-12-07', 'e', csirke.id)
  const user = await setup()
  await user.click(await screen.findByRole('button', { name: 'Listára' }))
  await screen.findByText('2 tétel felkerült a listára')
  await user.click(screen.getByRole('button', { name: /Ebéd Paprikás csirke/ }))
  await user.click(dialog('Hétfő, ebéd').getByRole('button', { name: 'Törlés innen' }))
  expect(await screen.findByText('Törölve a menüből')).toBeVisible()
  await waitFor(async () => expect(await listItems(d)).toHaveLength(0))
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  expect(await screen.findByRole('button', { name: /Ebéd Paprikás csirke/ })).toBeVisible()
})

test('hónap: naptár és napválasztás', async () => {
  await setSlot(d, '2026-12-08', 'e', lecso.id)
  const user = await setup()
  await user.click(screen.getByRole('tab', { name: 'Hónap' }))
  expect(screen.getByText('2026. december')).toBeVisible()
  expect(screen.getByText(/tétel hiányzik a hónaphoz/)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'dec. 8., ebéd: Lecsó, vacsora: nincs' }))
  await user.click(dialog('Kedd, dec. 8.').getByRole('button', { name: /Vacsora/ }))
  await user.click(dialog('Kedd, vacsora').getByRole('button', { name: /Paprikás csirke/ }))
  expect(await screen.findByRole('button', { name: 'dec. 8., ebéd: Lecsó, vacsora: Paprikás csirke' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Következő hónap' }))
  expect(screen.getByText('2027. január')).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'Hét' }))
  expect(screen.getByText('dec. 28. – jan. 3.')).toBeVisible()
})

test('mentett menük: mentés, betöltés másik hétre, törlés visszavonással', async () => {
  await setSlot(d, '2026-12-07', 'e', csirke.id)
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Mentett menük' }))
  const m = () => dialog('Mentett menük')
  expect(m().getByText('Még nincs mentett menüd.')).toBeVisible()
  expect(m().getByText('Betöltés ide: dec. 7. – dec. 13. · a mostani menüt lecseréli')).toBeVisible()
  await user.click(m().getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Adj nevet a menünek')).toBeVisible()
  await user.type(m().getByLabelText('Menü neve'), 'Szokásos hét{Enter}')
  expect(await screen.findByText('Szokásos hét elmentve')).toBeVisible()
  expect(await m().findByText('1 étel · Paprikás csirke')).toBeVisible()
  await user.click(m().getByRole('button', { name: 'Bezárás' }))
  await user.click(screen.getByRole('button', { name: 'Következő hét' }))
  await user.click(screen.getByRole('button', { name: 'Mentett menük' }))
  await user.click(m().getByRole('button', { name: 'Betöltés' }))
  expect(await screen.findByText('Szokásos hét betöltve erre a hétre')).toBeVisible()
  expect((await slotsBetween(d, '2026-12-14', '2026-12-20')).map((s) => s.recipeId)).toEqual([csirke.id])
  await user.click(screen.getByRole('button', { name: 'Mentett menük' }))
  await user.click(m().getByRole('button', { name: 'Szokásos hét törlése' }))
  expect(await screen.findByText('Szokásos hét törölve')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  await waitFor(async () => expect(await listMenus(d)).toHaveLength(1))
})

test('üres héten a mentés szól', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Mentett menük' }))
  await user.type(dialog('Mentett menük').getByLabelText('Menü neve'), 'Üres')
  await user.click(dialog('Mentett menük').getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('Ez a hét még üres, nincs mit menteni')).toBeVisible()
})

test('vissza gomb: előbb az ablak zárul', async () => {
  const user = await setup()
  await user.click(screen.getAllByRole('button', { name: /^Ebéd/ })[0])
  expect(screen.getByRole('dialog', { name: 'Hétfő, ebéd' })).toBeVisible()
  act(() => { handleBack() })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('reggeli bekapcsolva megjelenik, ebéd kikapcsolva elrejtődik, a fogás megmarad', async () => {
  await setSlot(d, '2026-12-08', 'e', lecso.id)
  await setSetting(d, 'meals', ['r', 'v'])
  await setup()
  await waitFor(() => expect(screen.getAllByText('Reggeli')).toHaveLength(7))
  expect(screen.queryByText('Ebéd')).toBeNull()
  expect(screen.queryByText('Lecsó')).toBeNull()
  expect(await d.menu.get('2026-12-08-e')).toBeTruthy()
  await act(() => setSetting(d, 'meals', ['e', 'v']))
  expect(await screen.findByText('Lecsó')).toBeInTheDocument()
  expect(screen.queryByText('Reggeli')).toBeNull()
})
