import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb } from '../../data/db'
import { setWeight } from '../../data/weights'
import { AtvaltoScreen } from './AtvaltoScreen'

let d: AppDb
const onBack = vi.fn()
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()); onBack.mockReset() })
afterEach(() => d.close())

const pick = (group: string, name: string) => screen.getByRole('group', { name: group }).querySelector(`button[data-u="${name}"]`) as HTMLElement
const result = () => screen.getByRole('status')

test('krumpli kg → db, megfordítás, saját darabsúly', async () => {
  const user = userEvent.setup()
  render(<AtvaltoScreen db={d} onBack={onBack} />)
  await user.click(screen.getByRole('button', { name: 'Krumpli' }))
  await user.click(pick('Ebből', 'kg')); await user.click(pick('Erre', 'db'))
  expect(result()).toHaveTextContent('1 kg krumpli =')
  expect(result()).toHaveTextContent('≈ 5 db')
  expect(result()).toHaveTextContent('1 db krumpli ≈ 20 dkg')
  await user.click(screen.getByRole('button', { name: 'Irány megfordítása' }))
  expect(result()).toHaveTextContent('0,2 kg')
  await user.click(screen.getByRole('button', { name: 'Irány megfordítása' }))
  const w = screen.getByLabelText('1 db krumpli súlya')
  await user.clear(w); await user.type(w, '25'); await user.tab()
  await waitFor(() => expect(result()).toHaveTextContent('≈ 4 db'))
  await waitFor(async () => expect((await d.learned.get('krumpli'))?.gPerDb).toBe(250))
  await user.clear(w); await user.type(w, '0'); await user.tab()
  expect(screen.getByText('Adj meg egy súlyt dkg-ban')).toBeVisible()
  expect((await d.learned.get('krumpli'))?.gPerDb).toBe(250)
  expect(screen.getByText('A darabsúlyokat egyszer beállítod, utána a receptek és a készlet is ezekkel számol.')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Vissza' })); expect(onBack).toHaveBeenCalled()
})

test('liszt: kg → db nem váltható, bögre → dkg', async () => {
  const user = userEvent.setup()
  render(<AtvaltoScreen db={d} onBack={onBack} />)
  await user.click(screen.getByRole('button', { name: 'Liszt' }))
  await user.click(pick('Ebből', 'kg')); await user.click(pick('Erre', 'db'))
  expect(result()).toHaveTextContent('Nem váltható')
  expect(result()).toHaveTextContent('Ehhez az alapanyaghoz ez a két egység nem váltható.')
  expect(screen.queryByLabelText(/súlya$/)).toBeNull()
  await user.click(pick('Ebből', 'bögre')); await user.click(pick('Erre', 'dkg'))
  expect(result()).toHaveTextContent('1 bögre liszt =')
  expect(result()).toHaveTextContent('13,75 dkg')
  expect(result()).toHaveTextContent('1 bögre liszt ≈ 14 dkg')
})

test('a megjegyzett darabsúlyos tétel is választható', async () => {
  await setWeight(d, 'Cukkini', 300)
  const user = userEvent.setup()
  render(<AtvaltoScreen db={d} onBack={onBack} />)
  await user.click(await screen.findByRole('button', { name: 'Cukkini' }))
  await user.click(pick('Ebből', 'kg')); await user.click(pick('Erre', 'db'))
  expect(result()).toHaveTextContent('≈ 3,33 db')
  expect(screen.getByLabelText('1 db cukkini súlya')).toHaveValue('30')
})
