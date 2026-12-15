import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb } from '../../data/db'
import { addPantry } from '../../data/pantry'
import { listItems } from '../../data/list'
import { getRecipe, saveRecipe } from '../../data/recipes'
import { handleBack } from '../../platform/back'
import { RecipeDetail } from './RecipeDetail'

let d: AppDb
let id: string
const onClose = vi.fn()
beforeEach(async () => {
  d = openDb('t-' + crypto.randomUUID())
  onClose.mockReset()
  // a Recept.dc.html receptje és készlete
  const r = await saveRecipe(d, {
    name: 'Paprikás csirke', category: 'Főétel', minutes: 55, servings: 4,
    ingredients: [['Csirkecomb', '1 kg'], ['Vöröshagyma', '2 db'], ['Pirospaprika', '2 ek'], ['Tejföl', '4 dl'], ['Zöldpaprika', '2 db'], ['Paradicsom', '1 db']].map(([name, qtyText]) => ({ name, qtyText })),
    steps: [
      'A hagymát apróra vágjuk, és kevés olajon üvegesre pároljuk.',
      'Lehúzzuk a tűzről, belekeverjük a pirospaprikát.',
      'Rátesszük a csirkét, a paprikát és a paradicsomot, kevés vízzel 40 percig főzzük.',
      'A tejfölt liszttel csomómentesre keverjük, behabarjuk, és még 5 percig főzzük.',
    ],
  })
  if (!r.ok) throw new Error('nem mentett')
  id = r.recipe.id
  for (const [name, qty, unit, tag] of [['Csirkecomb', 1.2, 'kg', 'Hűtő'], ['Vöröshagyma', 5, 'db', 'Kamra'], ['Pirospaprika', 3, 'tasak', 'Fűszer'], ['Tejföl', 1, 'dl', 'Hűtő'], ['Paradicsom', 2, 'db', 'Kamra']] as const) {
    await addPantry(d, { name, qty, unit, tags: [tag] })
  }
})
afterEach(() => d.close())

async function setup() {
  const user = userEvent.setup()
  render(<RecipeDetail db={d} id={id} onClose={onClose} />)
  await screen.findByRole('heading', { name: 'Paprikás csirke' })
  await screen.findByText('Hiányzik: 3 dl')
  return user
}

test('fejléc, hiányzók 4 és 6 adagnál', async () => {
  const user = await setup()
  expect(screen.getByText('55 perc · Főétel · saját recept')).toBeVisible()
  expect(screen.getByText('Itthon: 3 tasak')).toBeVisible()
  expect(screen.getByText('Itthon: 1,2 kg')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Több adag' }))
  await user.click(screen.getByRole('button', { name: 'Több adag' }))
  expect(screen.getByText('6 dl')).toBeVisible()
  expect(screen.getByText('Hiányzik: 5 dl')).toBeVisible()
  expect(screen.getByText('Hiányzik: 0,3 kg')).toBeVisible()
  for (let i = 0; i < 8; i++) await user.click(screen.getByRole('button', { name: 'Kevesebb adag' }))
  expect(screen.getByText('0,25 kg')).toBeVisible()
})

test('szerkesztés: mennyiség és lépés törlése', async () => {
  const user = await setup()
  expect(screen.queryByRole('button', { name: 'Recept törlése' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  expect(screen.getByText('Mennyiségek 4 adagra megadva')).toBeVisible()
  const q = screen.getAllByLabelText('Mennyiség')[0]
  await user.clear(q); await user.type(q, '2')
  await user.click(screen.getByRole('button', { name: 'Kész' }))
  expect(await screen.findByText('Recept elmentve')).toBeVisible()
  expect(await screen.findByText('2 kg')).toBeVisible()
  expect(screen.getByText('Hiányzik: 0,8 kg')).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'Elkészítés' }))
  expect(screen.getByText('A hagymát apróra vágjuk, és kevés olajon üvegesre pároljuk.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  await user.click(screen.getAllByRole('button', { name: 'Lépés törlése' })[0])
  await user.click(screen.getByRole('button', { name: 'Kész' }))
  await screen.findByText('Recept elmentve')
  await waitFor(() => expect(screen.queryByText(/A hagymát apróra/)).toBeNull())
  expect((await getRecipe(d, id))!.steps).toHaveLength(3)
})

test('szerkesztés: név, idő, kategória, egységváltás, új hozzávaló', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  await user.clear(screen.getByLabelText('Recept neve')); await user.type(screen.getByLabelText('Recept neve'), 'Csirkepaprikás')
  await user.clear(screen.getByLabelText('Idő percben')); await user.type(screen.getByLabelText('Idő percben'), '60')
  await user.click(screen.getByRole('button', { name: 'Leves' }))
  await user.click(screen.getAllByRole('button', { name: /^Mértékegység: / })[3])
  await user.click(within(screen.getByRole('group', { name: 'Mértékegység' })).getByRole('button', { name: 'l' }))
  await user.click(screen.getByRole('button', { name: '+ Hozzávaló' }))
  const names = screen.getAllByLabelText('Hozzávaló neve')
  await user.type(names[names.length - 1], 'só')
  await user.click(screen.getAllByRole('button', { name: /^Mértékegység: / })[6])
  await user.click(screen.getByRole('button', { name: 'nincs mennyiség' }))
  expect(screen.getAllByLabelText('Mennyiség')).toHaveLength(6)
  await user.click(screen.getByRole('button', { name: 'Kész' }))
  expect(await screen.findByRole('heading', { name: 'Csirkepaprikás' })).toBeVisible()
  expect(screen.getByText('60 perc · Leves · saját recept')).toBeVisible()
  const r = (await getRecipe(d, id))!
  expect(r.ingredients[3]).toEqual({ name: 'Tejföl', qty: 4, unit: 'l' })
  expect(r.ingredients[6]).toEqual({ name: 'Só', qty: null, unit: '' })
  expect(screen.getByText('ízlés szerint')).toBeVisible()
})

test('rossz mennyiség és üres név nem ment', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  const q = screen.getAllByLabelText('Mennyiség')[0]
  await user.clear(q); await user.type(q, 'kb sok')
  await user.click(screen.getByRole('button', { name: 'Kész' }))
  expect(await screen.findByText('Ezt a mennyiséget nem értem: kb sok. Írd így: 2 db, 25 dkg, vagy hagyd üresen.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Kész' })).toBeVisible()
  await user.clear(q); await user.type(q, '1')
  await user.click(screen.getByRole('button', { name: 'Név és kép megjelenítése' }))
  await user.clear(screen.getByLabelText('Recept neve'))
  await user.click(q)
  await user.click(screen.getByRole('button', { name: 'Kész' }))
  expect(await screen.findByText('Adj nevet a receptnek')).toBeVisible()
  // a hiányzó név mezője előjön
  expect(screen.getByLabelText('Recept neve')).toBeVisible()
  expect((await getRecipe(d, id))!.name).toBe('Paprikás csirke')
})

test('jegyzet mentődik', async () => {
  const user = await setup()
  await user.click(screen.getByRole('tab', { name: 'Jegyzet' }))
  expect(screen.getByText('Utoljára főzve: még nem')).toBeVisible()
  await user.type(screen.getByLabelText('Saját jegyzetem'), 'új')
  await waitFor(async () => expect((await getRecipe(d, id))!.note).toBe('új'), { timeout: 2000 })
})

test('törlés rákérdezéssel és visszavonással', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  await user.click(screen.getByRole('button', { name: 'Recept törlése' }))
  const ask = within(screen.getByRole('dialog', { name: 'Biztos törlöd a receptet?' }))
  expect(ask.getByText('A Paprikás csirke a hozzávalókkal, a lépésekkel, a jegyzeteddel és a fotóval együtt törlődik.')).toBeVisible()
  await user.click(ask.getByRole('button', { name: 'Mégse' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await getRecipe(d, id)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Recept törlése' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Törlés' }))
  expect(await screen.findByRole('heading', { name: 'Recept törölve' })).toBeVisible()
  expect(screen.getByText('A Paprikás csirke már nincs a receptjeid között.')).toBeVisible()
  expect(await getRecipe(d, id)).toBeUndefined()
  await user.click(screen.getByRole('button', { name: 'Törlés visszavonása' }))
  expect(await screen.findByText('Recept visszaállítva')).toBeVisible()
  expect(await getRecipe(d, id)).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Paprikás csirke' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  await user.click(screen.getByRole('button', { name: 'Recept törlése' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Törlés' }))
  await user.click(await screen.findByRole('button', { name: 'Vissza a receptekhez' }))
  expect(onClose).toHaveBeenCalled()
})

test('a vissza gomb előbb a rákérdezést zárja', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  await user.click(screen.getByRole('button', { name: 'Recept törlése' }))
  act(() => { handleBack() })
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Vissza' }))
  expect(onClose).toHaveBeenCalled()
})

test('hiányzók listára és levétel', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Hiányzók a listára (2)' }))
  expect(await screen.findByText('Listára került: tejföl 3 dl, zöldpaprika 2 db')).toBeVisible()
  expect(await screen.findByRole('button', { name: 'Listán ✓ – megnézem' })).toBeVisible()
  await user.click(screen.getAllByRole('button', { name: 'Levétel a listáról' })[0])
  expect(await screen.findByText('Tejföl lekerült a listáról')).toBeVisible()
  expect(await screen.findByRole('button', { name: 'Hiányzók a listára (1)' })).toBeVisible()
  expect((await listItems(d)).map((x) => x.name)).toEqual(['Zöldpaprika'])
  await user.click(screen.getByRole('button', { name: '+ Lista' }))
  expect(await screen.findByText('Tejföl 3 dl felkerült a listára')).toBeVisible()
})

test('megfőztem és visszavonás', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Megfőztem ✓' }))
  expect(await screen.findByText('Levonva a készletből: csirkecomb 1 kg, vöröshagyma 2 db, tejföl 1 dl, paradicsom 1 db')).toBeVisible()
  expect(screen.getByText('Maradt itthon: 0,2 kg')).toBeVisible()
  expect(screen.getByText('Maradt itthon: 3 tasak')).toBeVisible()
  expect(screen.getAllByText('Maradt itthon: semmi')).toHaveLength(2)
  expect(screen.queryByRole('button', { name: /Hiányzók a listára/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Visszavonás' }))
  expect(await screen.findByText('Visszavonva, a készlet a régi')).toBeVisible()
  expect(await screen.findByText('Itthon: 1,2 kg')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Megfőztem ✓' })).toBeVisible()
})

test('szerkesztés nélküli nézet', async () => {
  render(<RecipeDetail db={d} id={id} onClose={onClose} canEdit={false} />)
  await screen.findByRole('heading', { name: 'Paprikás csirke' })
  expect(screen.queryByRole('button', { name: 'Szerkesztés' })).toBeNull()
})

test('időzítő a lépésből', async () => {
  const onTimers = vi.fn()
  const user = userEvent.setup()
  render(<RecipeDetail db={d} id={id} onClose={onClose} onTimers={onTimers} getNow={() => 1e12} />)
  await screen.findByRole('heading', { name: 'Paprikás csirke' })
  await user.click(screen.getByRole('tab', { name: 'Elkészítés' }))
  expect(screen.getByRole('button', { name: '5 perc indítása' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: '40 perc indítása' }))
  expect(await screen.findByRole('button', { name: 'Fut: 40:00' })).toBeVisible()
  expect(screen.getByText('40 perc elindítva')).toBeVisible()
  const [t] = await d.timers.toArray()
  expect(t).toMatchObject({ name: 'Paprikás csirke, 3. lépés', from: { recipeId: id, step: 3, min: 40 }, end: 1e12 + 2400000 })
  await user.click(screen.getByRole('button', { name: 'Fut: 40:00' }))
  expect(onTimers).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Időzítő' }))
  expect(onTimers).toHaveBeenCalledTimes(2)
})

test('netes receptnél a fejlécben az oldal neve áll', async () => {
  const r = await saveRecipe(d, {
    name: 'Krumplisaláta', category: 'Főétel', minutes: 60, servings: 8, url: 'https://www.nosalty.hu/recept/krumplisalata',
    ingredients: [{ name: 'Krumpli', qtyText: '1 kg' }], steps: ['Megfőzzük.'],
  })
  if (!r.ok) throw new Error('nem mentett')
  render(<RecipeDetail db={d} id={r.recipe.id} onClose={onClose} />)
  expect(await screen.findByText('60 perc · Főétel · nosalty.hu')).toBeVisible()
})

test('a lépés időzítőjére duplán koppintva csak egy indul', async () => {
  const user = await setup()
  await user.click(screen.getByRole('tab', { name: 'Elkészítés' }))
  const b = screen.getByRole('button', { name: /40 perc indítása/ })
  await user.dblClick(b)
  await screen.findByText(/Fut:/)
  await new Promise((r) => setTimeout(r, 50))
  expect(await d.timers.count()).toBe(1)
})

// --- összecsukódó kép ---
function scroll(top: number, room = 1000) {
  const p = screen.getByRole('tabpanel')
  Object.defineProperty(p, 'scrollHeight', { configurable: true, value: room + 400 })
  Object.defineProperty(p, 'clientHeight', { configurable: true, value: 400 })
  p.scrollTop = top
  fireEvent.scroll(p)
}

test('görgetésre összecsukódik a kép, a tetején visszanyílik', async () => {
  await setup()
  scroll(60)
  expect(screen.queryByRole('heading', { name: 'Paprikás csirke' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Kevesebb adag' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Vissza' })).toBeInTheDocument()
  expect(screen.getByText('Paprikás csirke')).toBeInTheDocument()
  scroll(0)
  expect(screen.getByRole('heading', { name: 'Paprikás csirke' })).toBeInTheDocument()
})

test('rövid receptnél nem csukódik össze', async () => {
  await setup()
  scroll(60, 200)
  expect(screen.getByRole('heading', { name: 'Paprikás csirke' })).toBeInTheDocument()
  // két-három soros névnél az összecsukás ~350 px-t szabadít fel: ennyi görgetnivalónál még villogna
  scroll(60, 340)
  expect(screen.getByRole('heading', { name: 'Paprikás csirke' })).toBeInTheDocument()
})

test('szerkesztéskor a mezőbe lépve összecsukódik a kép, a névre koppintva visszanyílik', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  expect(screen.getByLabelText('Recept neve')).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'Elkészítés' }))
  await user.click(screen.getAllByLabelText('Lépés szövege')[0])
  expect(screen.queryByLabelText('Recept neve')).toBeNull()
  // írás közben a lista teteje nem nyitja vissza, és a mezőből kilépve sem ugrik el semmi
  scroll(0)
  await user.click(screen.getByRole('button', { name: '+ Lépés' }))
  expect(screen.getAllByLabelText('Lépés szövege')).toHaveLength(5)
  expect(screen.queryByLabelText('Recept neve')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Név és kép megjelenítése' }))
  expect(screen.getByLabelText('Recept neve')).toHaveValue('Paprikás csirke')
})

test('összecsukva is menthető a szerkesztés, utána a kép újra látszik', async () => {
  const user = await setup()
  await user.click(screen.getByRole('button', { name: 'Szerkesztés' }))
  scroll(60)
  expect(screen.queryByLabelText('Recept neve')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Kész' }))
  expect(await screen.findByRole('heading', { name: 'Paprikás csirke' })).toBeVisible()
})

test('jegyzet írásakor a kép összecsukódik, kilépve visszanyílik', async () => {
  const user = await setup()
  await user.click(screen.getByRole('tab', { name: 'Jegyzet' }))
  fireEvent.focus(screen.getByLabelText('Saját jegyzetem'))
  expect(screen.queryByRole('heading', { name: 'Paprikás csirke' })).toBeNull()
  // a jegyzet fül rövid: egy görgetés a tetején se nyissa vissza írás közben
  scroll(0)
  expect(screen.queryByRole('heading', { name: 'Paprikás csirke' })).toBeNull()
  fireEvent.blur(screen.getByLabelText('Saját jegyzetem'))
  expect(screen.getByRole('heading', { name: 'Paprikás csirke' })).toBeInTheDocument()
})
