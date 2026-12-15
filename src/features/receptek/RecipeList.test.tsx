import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb } from '../../data/db'
import { addPantry } from '../../data/pantry'
import { saveRecipe, type RecipeDraft } from '../../data/recipes'
import { handleBack } from '../../platform/back'
import { RecipesTab } from './RecipesTab'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

const add = (name: string, category: RecipeDraft['category'], minutes: number, ings: string[]) =>
  saveRecipe(d, { name, category, minutes, servings: 4, steps: [], ingredients: ings.map((n) => ({ name: n, qtyText: '1 db' })) })

async function setup() {
  await add('Gulyásleves', 'Leves', 90, ['marhahús', 'krumpli', 'vöröshagyma'])
  await add('Lecsó', 'Főétel', 35, ['zöldpaprika', 'paradicsom', 'vöröshagyma', 'tojás'])
  await add('Rakott krumpli', 'Főétel', 70, ['krumpli', 'tojás', 'kolbász', 'tejföl'])
  await addPantry(d, { name: 'Tojás', qty: 10, unit: 'db', tags: ['Hűtő'] })
  const user = userEvent.setup()
  render(<RecipesTab db={d} />)
  await screen.findByRole('button', { name: 'Lecsó' })
  return user
}

test('üres receptkönyv', async () => {
  render(<RecipesTab db={d} />)
  expect(await screen.findByText('Még nincs recepted. Koppints a + gombra.')).toBeVisible()
})

test('szűrő, kereső, szűrők törlése', async () => {
  const user = await setup()
  expect(screen.getByRole('heading', { name: 'Receptek' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Leves' }))
  expect(screen.getByRole('button', { name: 'Gulyásleves' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Lecsó' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Mind' }))
  await user.type(screen.getByLabelText('Keresés'), 'kolbász')
  expect(screen.getByRole('button', { name: 'Rakott krumpli' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Lecsó' })).toBeNull()
  await user.clear(screen.getByLabelText('Keresés'))
  await user.type(screen.getByLabelText('Keresés'), 'zzz')
  expect(screen.getByText('Nincs ilyen recept.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Szűrők törlése' }))
  expect(screen.getByRole('button', { name: 'Lecsó' })).toBeVisible()
  expect(screen.getByLabelText('Keresés')).toHaveValue('')
})

test('kártya: meta és itthon csík', async () => {
  await setup()
  const card = within(screen.getByRole('button', { name: 'Rakott krumpli' }))
  expect(card.getByText('70 perc · 4 adag · Főétel')).toBeVisible()
  expect(await card.findByText('1/4 itthon')).toBeVisible()
})

test('kártyára koppintva a részletek, a vissza gomb visszahozza a listát', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Lecsó' }))
  expect(await screen.findByRole('heading', { name: 'Lecsó' })).toBeVisible()
  expect(screen.queryByRole('heading', { name: 'Receptek' })).toBeNull()
  act(() => { handleBack() })
  expect(await screen.findByRole('heading', { name: 'Receptek' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Új recept' }))
  expect(await screen.findByRole('heading', { name: 'Új recept' })).toBeVisible()
  act(() => { handleBack() })
  expect(await screen.findByRole('heading', { name: 'Receptek' })).toBeVisible()
})

test('nem mentett szerkesztésnél a vissza rákérdez', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Lecsó' }))
  await user.click(await screen.findByRole('button', { name: 'Szerkesztés' }))
  await user.type(screen.getByLabelText('Recept neve'), ' 2')
  act(() => { handleBack() })
  const ask = within(screen.getByRole('dialog', { name: 'Elveted a módosításokat?' }))
  await user.click(ask.getByRole('button', { name: 'Mégse' }))
  expect(screen.getByLabelText('Recept neve')).toHaveValue('Lecsó 2')
  await user.click(screen.getByRole('button', { name: 'Vissza' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Elveted a módosításokat?' })).getByRole('button', { name: 'Elvetem' }))
  expect(await screen.findByRole('heading', { name: 'Receptek' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Lecsó' })).toBeVisible()
})

test('mentetlen új receptnél is rákérdez, üresnél nem', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Új recept' }))
  act(() => { handleBack() })
  expect(await screen.findByRole('heading', { name: 'Receptek' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Új recept' }))
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  await user.type(screen.getByLabelText('Recept neve'), 'Félkész')
  act(() => { handleBack() })
  expect(screen.getByRole('dialog', { name: 'Elveted a módosításokat?' })).toBeVisible()
})

test('Saját és Netről, linkdoboz', async () => {
  await add('Lecsó', 'Főétel', 35, ['zöldpaprika'])
  await saveRecipe(d, { name: 'Sütőtökkrémleves', category: 'Leves', minutes: 40, servings: 6, steps: [], ingredients: [{ name: 'Sütőtök', qtyText: '1 kg' }], url: 'https://www.nosalty.hu/recept/sutotok' })
  const fetchPage = vi.fn(async () => { throw new Error('letöltés') })
  const user = userEvent.setup()
  render(<RecipesTab db={d} fetchPage={fetchPage} />)
  await screen.findByRole('button', { name: 'Lecsó' })
  expect(screen.getByRole('tab', { name: 'Saját · 1' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.queryByRole('button', { name: 'Sütőtökkrémleves' })).toBeNull()
  expect(screen.queryByLabelText('Recept linkje')).toBeNull()
  await user.click(screen.getByRole('tab', { name: 'Netről · 1' }))
  expect(screen.getByRole('button', { name: 'Sütőtökkrémleves' })).toHaveTextContent('40 perc · nosalty.hu · Leves')
  expect(screen.queryByRole('button', { name: 'Lecsó' })).toBeNull()
  expect(screen.getByText('Recept behúzása linkről')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Behúzás' }))
  expect(await screen.findByText('Előbb illeszd be a recept linkjét')).toBeVisible()
  await user.type(screen.getByLabelText('Recept linkje'), 'zzz{Enter}')
  expect(await screen.findByText('Ez nem tűnik linknek. Így nézzen ki: nosalty.hu/recept/…')).toBeVisible()
  await user.clear(screen.getByLabelText('Recept linkje'))
  await user.type(screen.getByLabelText('Recept linkje'), 'nosalty.hu/x{Enter}')
  expect(await screen.findByRole('heading', { name: 'Új recept' })).toBeVisible()
  expect(screen.getByRole('tab', { name: 'Linkről' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByLabelText('A recept linkje')).toHaveValue('https://nosalty.hu/x')
  expect(await screen.findByText('Nem sikerült letölteni az oldalt. Van internet?')).toBeVisible()
  expect(fetchPage).toHaveBeenCalledWith('https://nosalty.hu/x')
})

test('fejléc gombjai sorrendben', async () => {
  const onTool = vi.fn()
  render(<RecipesTab db={d} onTool={onTool} />)
  const head = screen.getByRole('heading', { name: 'Receptek' }).parentElement!
  expect([...head.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Időzítő', 'Átváltó', 'Új recept', 'Beállítások'])
  await userEvent.setup().click(screen.getByRole('button', { name: 'Beállítások' }))
  expect(onTool).toHaveBeenCalledWith('beallitasok')
})
