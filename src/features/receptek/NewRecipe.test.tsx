import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb } from '../../data/db'
import { getRecipe, listRecipes } from '../../data/recipes'
import { setSetting } from '../../data/settings'
import { NewRecipe } from './NewRecipe'
import { PhotoButtons } from './RecipeEditor'

vi.mock('../../platform/photo', () => ({ resizeImage: vi.fn(async () => new Blob(['kicsi'], { type: 'image/jpeg' })) }))

const RAKOTT = 'Rakott krumpli (4 főre)\n1 kg krumpli, 6 tojás, 25 dkg kolbász, 4 dl tejföl, só, vaj a tálhoz\n\nA krumplit és a tojást héjában megfőzzük. Meghámozzuk, karikára vágjuk. Kivajazott tálba rétegezzük a krumplit, tojást, kolbászt, mindegyik réteget megkenjük tejföllel. 180 fokon 30 percig sütjük.'

let d: AppDb
const onClose = vi.fn()
const onOpen = vi.fn()
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()); onClose.mockReset(); onOpen.mockReset() })
afterEach(() => d.close())

function setup() {
  const user = userEvent.setup()
  render(<NewRecipe db={d} onClose={onClose} onOpen={onOpen} />)
  return user
}
const paste = () => screen.getByLabelText('Másold be ide az egész receptet, az app szétszedi')

test('beillesztés, felismerés, mentés, még egy recept', async () => {
  const user = setup()
  expect(screen.getByRole('heading', { name: 'Új recept' })).toBeVisible()
  expect(screen.getByRole('tab', { name: 'Beillesztés' })).toHaveAttribute('aria-selected', 'true')
  await user.click(paste()); await user.paste(RAKOTT)
  await user.click(screen.getByRole('button', { name: 'Felismerés' }))
  expect(screen.getByText('Felismerve, nézd át mentés előtt')).toBeVisible()
  expect(screen.getByText('6 hozzávaló · 4 lépés – minden mező javítható')).toBeVisible()
  expect(screen.getByText('≈ 5 db')).toBeVisible()
  expect(screen.getByLabelText('Recept neve')).toHaveValue('Rakott krumpli')
  expect(screen.getAllByLabelText('Mennyiség').map((x) => (x as HTMLInputElement).value)).toEqual(['1', '6', '25', '4'])
  expect(screen.getAllByRole('button', { name: /^Mértékegység: / }).map((x) => x.getAttribute('aria-label')!.slice(14))).toEqual(['kg', 'db', 'dkg', 'dl', 'nincs mennyiség', 'nincs mennyiség'])
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('4 adag · 6 hozzávaló · 4 lépés elmentve')).toBeVisible()
  const [r] = await listRecipes(d)
  expect(r).toMatchObject({ name: 'Rakott krumpli', servings: 4, category: 'Főétel' })
  expect(r.ingredients[4]).toEqual({ name: 'Só', qty: null, unit: '' })
  await user.click(screen.getByRole('button', { name: 'Recept megnyitása' }))
  expect(onOpen).toHaveBeenCalledWith(r.id)
  await user.click(screen.getByRole('button', { name: 'Még egy recept' }))
  expect(paste()).toHaveValue('')
  await user.click(screen.getByRole('button', { name: 'Felismerés' }))
  expect(screen.getByText('Előbb másold be a recept szövegét')).toBeVisible()
})

test('adag nélküli és értelmetlen szöveg, vissza a szöveghez', async () => {
  const user = setup()
  await user.click(paste()); await user.paste('blabla')
  await user.click(screen.getByRole('button', { name: 'Felismerés' }))
  expect(screen.getByText('Ebben nem találtam hozzávalót vagy lépést')).toBeVisible()
  await user.clear(paste()); await user.click(paste()); await user.paste('Teszt\n1 kg liszt')
  await user.click(screen.getByRole('button', { name: 'Felismerés' }))
  expect(screen.getByText('Nem volt benne adagszám, 4-re állítottam')).toBeVisible()
  await user.click(screen.getAllByRole('button', { name: 'Vissza' })[1])
  expect(paste()).toHaveValue('Teszt\n1 kg liszt')
})

test('kézzel: hibák, aztán mentés, adag és idő', async () => {
  const user = setup()
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  expect(screen.getByText('Töltsd ki, amit tudsz')).toBeVisible()
  expect(screen.getAllByLabelText('Hozzávaló neve')).toHaveLength(3)
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(screen.getByText('Adj nevet a receptnek')).toBeVisible()
  await user.type(screen.getByLabelText('Recept neve'), 'Teszt')
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(screen.getByText('Legalább egy hozzávaló kell')).toBeVisible()
  await user.type(screen.getAllByLabelText('Hozzávaló neve')[0], 'liszt')
  await user.type(screen.getAllByLabelText('Mennyiség')[0], 'kb sok')
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(screen.getByText('Ezt a mennyiséget nem értem: kb sok. Írd így: 2 db, 25 dkg, vagy hagyd üresen.')).toBeVisible()
  await user.clear(screen.getAllByLabelText('Mennyiség')[0]); await user.type(screen.getAllByLabelText('Mennyiség')[0], '50 dkg')
  await user.click(screen.getByRole('button', { name: 'Több adag' }))
  await user.type(screen.getByLabelText('Idő percben'), '20 perc')
  await user.click(screen.getByRole('button', { name: 'Desszert' }))
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  expect(await screen.findByText('5 adag · 1 hozzávaló · 0 lépés elmentve')).toBeVisible()
  expect((await listRecipes(d))[0]).toMatchObject({ name: 'Teszt', servings: 5, minutes: 20, category: 'Desszert', ingredients: [{ name: 'Liszt', qty: 50, unit: 'dkg' }] })
})

test('fotó választása', async () => {
  const user = setup()
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  await user.upload(screen.getByLabelText('Fotó választása'), new File(['nagy'], 'kep.jpg', { type: 'image/jpeg' }))
  await user.type(screen.getByLabelText('Recept neve'), 'Fotós')
  await user.type(screen.getAllByLabelText('Hozzávaló neve')[0], 'tojás')
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByText(/elmentve/)
  const [r] = await listRecipes(d)
  await waitFor(async () => expect((await getRecipe(d, r.id))!.photoId).toBeTruthy())
  expect(await d.photos.count()).toBe(1)
})

test('a fejléc Vissza gombja bezár', async () => {
  const user = setup()
  await user.click(screen.getAllByRole('button', { name: 'Vissza' })[0])
  expect(onClose).toHaveBeenCalled()
})

test('dupla koppintás a Mentésre egy receptet ment', async () => {
  const user = setup()
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  await user.type(screen.getByLabelText('Recept neve'), 'Egyszer')
  await user.type(screen.getAllByLabelText('Hozzávaló neve')[0], 'liszt')
  await user.dblClick(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByText(/elmentve/)
  expect(await listRecipes(d)).toHaveLength(1)
})

const JSONLD = `<script type="application/ld+json">{"@type":"Recipe","name":"Sütőtökkrémleves","recipeYield":"6 adag","totalTime":"PT40M","image":"https://kep.hu/a.jpg",
  "recipeIngredient":["1 kg sütőtök","2 db hagyma","1 l alaplé","só","1 dl tejszín","2 ek olaj"],
  "recipeInstructions":[{"@type":"HowToStep","text":"Felkockázzuk."},{"@type":"HowToStep","text":"Megpirítjuk."},{"@type":"HowToStep","text":"Megfőzzük."}]}</script>`

test('linkről: behúzás, kép, mentés az url-lel', async () => {
  const fetchPage = vi.fn(async () => JSONLD)
  const fetchImage = vi.fn(async () => new Blob(['kep'], { type: 'image/jpeg' }))
  const user = userEvent.setup()
  render(<NewRecipe db={d} onClose={onClose} onOpen={onOpen} url="https://nosalty.hu/x" fetchPage={fetchPage} fetchImage={fetchImage} />)
  expect(await screen.findByText('6 hozzávaló · 3 lépés – minden mező javítható')).toBeVisible()
  expect(fetchPage).toHaveBeenCalledWith('https://nosalty.hu/x')
  expect(fetchImage).toHaveBeenCalledWith('https://kep.hu/a.jpg')
  expect(screen.getByLabelText('Recept neve')).toHaveValue('Sütőtökkrémleves')
  await user.click(screen.getByRole('button', { name: 'Mentés' }))
  await screen.findByText(/elmentve/)
  const [r] = await listRecipes(d)
  expect(r).toMatchObject({ name: 'Sütőtökkrémleves', url: 'https://nosalty.hu/x', servings: 6, minutes: 40 })
  expect(r.photoId).toBeTruthy()
})

test('linkről: hibák', async () => {
  let page: () => Promise<string> = async () => { throw new Error('letöltés') }
  const user = userEvent.setup()
  render(<NewRecipe db={d} onClose={onClose} onOpen={onOpen} fetchPage={() => page()} fetchImage={async () => null} />)
  await user.click(screen.getByRole('tab', { name: 'Linkről' }))
  await user.click(screen.getByRole('button', { name: 'Behúzás' }))
  expect(await screen.findByText('Illessz be egy linket, pl. nosalty.hu/recept/…')).toBeVisible()
  await user.type(screen.getByLabelText('A recept linkje'), 'nosalty.hu/y')
  await user.click(screen.getByRole('button', { name: 'Behúzás' }))
  expect(await screen.findByText('Nem sikerült letölteni az oldalt. Van internet?')).toBeVisible()
  page = async () => '<p>Szia</p>'
  await user.click(screen.getByRole('button', { name: 'Behúzás' }))
  expect(await screen.findByText('Ezen az oldalon nem találtam receptet. Másold be a szövegét a Beillesztés fülön.')).toBeVisible()
  let release!: (s: string) => void
  page = () => new Promise((res) => { release = res })
  await user.click(screen.getByRole('button', { name: 'Behúzás' }))
  expect(screen.getByRole('button', { name: 'Behúzás…' })).toBeDisabled()
  release(JSONLD)
  expect(await screen.findByText('6 hozzávaló · 3 lépés – minden mező javítható')).toBeVisible()
})

test('telefonon a „+ Fotó” a kamerát kéri; megszakításra nincs üzenet', async () => {
  const kep = new Blob(['kamera'], { type: 'image/jpeg' })
  let next: Blob | null = kep
  const takePhoto = vi.fn(async () => next)
  const onPhoto = vi.fn(), onError = vi.fn()
  const user = userEvent.setup()
  const { rerender } = render(<PhotoButtons hasPhoto={false} onPhoto={onPhoto} onError={onError} native takePhoto={takePhoto} />)
  await user.click(screen.getByRole('button', { name: '+ Fotó' }))
  expect(takePhoto).toHaveBeenCalledTimes(1)
  expect(onPhoto).toHaveBeenCalledWith(kep)
  next = null
  rerender(<PhotoButtons hasPhoto onPhoto={onPhoto} onError={onError} native takePhoto={takePhoto} />)
  await user.click(screen.getByRole('button', { name: 'Másik fotó' }))
  expect(onPhoto).toHaveBeenCalledTimes(1)
  expect(onError).not.toHaveBeenCalled()
})

test('linkről: az oldalon belüli (relatív) képlink is letöltődik', async () => {
  const fetchImage = vi.fn(async () => null)
  render(<NewRecipe db={d} onClose={onClose} onOpen={onOpen} url="https://pelda.hu/recept/leves" fetchPage={async () => JSONLD.replace('https://kep.hu/a.jpg', '/kepek/leves.jpg')} fetchImage={fetchImage} />)
  await screen.findByText('6 hozzávaló · 3 lépés – minden mező javítható')
  expect(fetchImage).toHaveBeenCalledWith('https://pelda.hu/kepek/leves.jpg')
})

test('kézi új recept a beállított alap adaggal', async () => {
  await setSetting(d, 'servings', 6)
  const user = setup()
  await new Promise((r) => setTimeout(r, 50))
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kevesebb adag' }).nextSibling).toHaveTextContent('6'))
})

test('linkről: hibás képcímmel a recept kép nélkül jön be', async () => {
  const fetchImage = vi.fn(async () => null)
  render(<NewRecipe db={d} onClose={onClose} onOpen={onOpen} url="https://pelda.hu/recept/leves" fetchPage={async () => JSONLD.replace('https://kep.hu/a.jpg', 'https://')} fetchImage={fetchImage} />)
  await screen.findByText('6 hozzávaló · 3 lépés – minden mező javítható')
  expect(fetchImage).not.toHaveBeenCalled()
})

test('íráskor a fülek összecsukódnak, a névre koppintva visszajönnek', async () => {
  const user = setup()
  await user.click(screen.getByRole('tab', { name: 'Kézzel' }))
  await user.type(screen.getByLabelText('Recept neve'), 'Leves')
  expect(screen.queryByRole('tab', { name: 'Kézzel' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '+ Lépés' }))
  expect(screen.getAllByLabelText('Lépés')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: 'Fülek megjelenítése' }))
  expect(screen.getByRole('tab', { name: 'Kézzel' })).toBeVisible()
  expect(screen.getByLabelText('Recept neve')).toHaveValue('Leves')
})
