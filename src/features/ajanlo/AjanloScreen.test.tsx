import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb, type Recipe } from '../../data/db'
import { listItems } from '../../data/list'
import { slotsBetween } from '../../data/menu'
import { addPantry } from '../../data/pantry'
import { normalize } from '../../domain/format'
import type { Unit } from '../../domain/units'
import { handleBack } from '../../platform/back'
import { AjanloScreen } from './AjanloScreen'

let d: AppDb
const rec = (name: string, minutes: number, ings: [string, number, string][]): Recipe => ({
  id: name, name, nameKey: normalize(name), category: 'Főétel', minutes, servings: 4, note: '', steps: ['Elkészítjük.'], createdAt: 0,
  ingredients: ings.map(([n, qty, unit]) => ({ name: n, qty, unit })),
})
beforeEach(async () => {
  d = openDb('t-' + crypto.randomUUID())
  await d.recipes.bulkPut([
    rec('Paprikás csirke', 55, [['Csirkecomb', 1, 'kg'], ['Vöröshagyma', 2, 'db'], ['Tejföl', 4, 'dl'], ['Zöldpaprika', 2, 'db']]),
    rec('Lecsó', 40, [['Zöldpaprika', 6, 'db'], ['Paradicsom', 4, 'db'], ['Vöröshagyma', 2, 'db'], ['Tojás', 3, 'db'], ['Kolbász', 20, 'dkg']]),
    rec('Rántotta', 10, [['Tojás', 4, 'db'], ['Vöröshagyma', 1, 'db']]),
    rec('Palacsinta', 30, [['Liszt', 30, 'dkg'], ['Tojás', 3, 'db'], ['Tej', 5, 'dl']]),
  ])
  for (const [name, qty, unit] of [['Csirkecomb', 1.2, 'kg'], ['Vöröshagyma', 5, 'db'], ['Tejföl', 1, 'dl'], ['Tojás', 10, 'db'], ['Liszt', 2, 'kg'], ['Tej', 1, 'l']] as [string, number, Unit][]) {
    await addPantry(d, { name, qty, unit, tags: ['Kamra'] })
  }
})
afterEach(() => d.close())

async function setup() {
  const user = userEvent.setup()
  render(<AjanloScreen db={d} today="2026-12-08" />)
  await screen.findByText('Most azonnal megy')
  return user
}

test('Mit főzzek: mást mutass, ezt főzöm ma, + Lista', async () => {
  const user = await setup()
  expect(await screen.findByRole('heading', { name: 'Rántotta' })).toBeVisible()
  expect(screen.getByText('10 perc · minden hozzávaló itthon van')).toBeVisible()
  expect(screen.getByText('Több dolog hiányzik')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Mást mutass' }))
  expect(screen.getByRole('heading', { name: 'Palacsinta' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Ezt főzöm ma' }))
  expect(await screen.findByText('Palacsinta bekerült a mai vacsorához')).toBeVisible()
  expect(await slotsBetween(d, '2026-12-08', '2026-12-08')).toMatchObject([{ meal: 'v', recipeId: 'Palacsinta' }])
  await user.click(await screen.findByRole('button', { name: 'A mai vacsora ✓' }))
  expect(await screen.findByText('Palacsinta lekerült a heti menüről')).toBeVisible()
  await waitFor(async () => expect(await slotsBetween(d, '2026-12-08', '2026-12-08')).toHaveLength(0))
  expect(screen.getByText('Hiányzik: tejföl 3 dl, zöldpaprika 2 db')).toBeVisible()
  await user.click(screen.getByRole('button', { name: '+ Lista' }))
  expect(await screen.findByText('Listára került: tejföl 3 dl, zöldpaprika 2 db')).toBeVisible()
  await user.click(await screen.findByRole('button', { name: 'listán ✓' }))
  expect(await screen.findByText('Lekerült a listáról: tejföl 3 dl, zöldpaprika 2 db')).toBeVisible()
  await waitFor(async () => expect(await listItems(d)).toHaveLength(0))
})

test('receptre koppintva a részletek nyílnak, vissza gombbal vissza', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Paprikás csirke' }))
  expect(await screen.findByRole('heading', { name: 'Paprikás csirke', level: 1 })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Szerkesztés' })).toBeNull()
  act(() => { handleBack() })
  expect(await screen.findByText('Most azonnal megy')).toBeVisible()
})

test('üres állapotok', async () => {
  await d.recipes.clear()
  render(<AjanloScreen db={d} today="2026-12-08" />)
  expect(await screen.findByText('Még nincs recepted. A Receptek fülön vehetsz fel.')).toBeVisible()
})

test('legfeljebb 3 hiányzót ír ki, a többit számmal', async () => {
  await d.recipes.put(rec('Gulyás', 90, [['Marha', 1, 'kg'], ['Burgonya', 1, 'kg'], ['Sárgarépa', 2, 'db'], ['Petrezselyem', 1, 'db'], ['Kömény', 1, 'tk']]))
  await setup()
  expect(screen.getByText('Hiányzik: marha 1 kg, burgonya 1 kg, sárgarépa 2 db + még 2')).toBeVisible()
  expect(screen.getByText('Hiányzik: zöldpaprika 6 db, paradicsom 4 db, kolbász 20 dkg')).toBeVisible()
})
