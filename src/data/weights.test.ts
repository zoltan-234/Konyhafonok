import { openDb, type AppDb } from './db'
import { learn } from './learned'
import { loadWeights, setWeight } from './weights'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

test('darabsúly mentése, hibás érték nem ment', async () => {
  await learn(d, 'Krumpli', { place: 'Kamra' })
  expect(await setWeight(d, 'Krumpli', 250)).toBe(true)
  expect(await d.learned.get('krumpli')).toMatchObject({ place: 'Kamra', gPerDb: 250 })
  expect(await setWeight(d, 'Krumpli', 0)).toBe(false)
  expect(await setWeight(d, 'Krumpli', -5)).toBe(false)
  expect(await setWeight(d, 'Krumpli', NaN)).toBe(false)
  expect(await setWeight(d, 'Cukkini', 300)).toBe(true)
  expect(await loadWeights(d)).toEqual({ krumpli: 250, cukkini: 300 })
})
