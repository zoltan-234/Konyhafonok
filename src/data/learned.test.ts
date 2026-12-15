import { openDb, type AppDb } from './db'
import { guessFor, learn } from './learned'
import { addPantry } from './pantry'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

test('ismeretlen tétel', async () => {
  expect(await guessFor(d, 'Borsó')).toEqual({ dept: 'Egyéb', place: 'Kamra', known: false })
})

test('a megjegyzett erősebb a szólistánál, név szerint ékezet- és szóközfüggetlen', async () => {
  expect((await guessFor(d, 'Őrölt paprika')).dept).toBe('Zöldség')
  await learn(d, 'Őrölt paprika', { dept: 'Fűszer', place: 'Polc' })
  expect(await guessFor(d, 'orolt  PAPRIKA')).toEqual({ dept: 'Fűszer', place: 'Polc', known: true })
})

test('csak a hely megjegyezve: a részleg a szólistából', async () => {
  await learn(d, 'Tej', { place: 'Kamra' })
  expect(await guessFor(d, 'tej')).toEqual({ dept: 'Tejtermék', place: 'Kamra', known: true })
})

test('a megjegyzés összefésül', async () => {
  await learn(d, 'Borsó', { dept: 'Zöldség' }); await learn(d, 'borsó', { place: 'Fagyasztó' })
  expect(await guessFor(d, 'Borsó')).toEqual({ dept: 'Zöldség', place: 'Fagyasztó', known: true })
})

test('készletbeli hely', async () => {
  await addPantry(d, { name: 'Almalé', qty: 1, unit: 'l', tags: ['Italok'] })
  expect((await guessFor(d, 'almalé')).place).toBe('Italok')
})
