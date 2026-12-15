import { AppDb } from './db'
import { guessFor, learn } from './learned'
import { addPantry } from './pantry'
import { addWord, deleteWord, listWords, restoreWord, seedWords, updateWord } from './words'

let db: AppDb
beforeEach(() => { db = new AppDb('t-' + crypto.randomUUID()) })
afterEach(() => db.delete())
const names = async () => (await listWords(db)).map((w) => w.name)

test('új szó: megmarad a korábban megjegyzett részleg, kétszer nem kerül be', async () => {
  await learn(db, 'Csicseriborsó', { dept: 'Egyéb' })
  expect(await names()).toEqual([])
  await addWord(db, ' csicseriborsó '); await addWord(db, 'CSICSERIBORSÓ')
  expect(await listWords(db)).toEqual([{ nameKey: 'csicseriborso', name: 'Csicseriborsó', dept: 'Egyéb' }])
})

test('induló szavak: egyszer, a sajátot nem írja felül, a törölt nem jön vissza', async () => {
  await addPantry(db, { name: 'Anyu lekvárja', qty: 1, unit: 'db', tags: ['Kamra'] })
  await learn(db, 'Krumpli', { dept: 'Egyéb' })
  await seedWords(db)
  const all = await listWords(db)
  expect(all.length).toBeGreaterThan(120)
  expect(all.map((w) => w.name)).toContain('Anyu lekvárja')
  expect(all.find((w) => w.name === 'Krumpli')!.dept).toBe('Egyéb')
  expect((await guessFor(db, 'Tejföl')).dept).toBe('Tejtermék')
  await deleteWord(db, 'krumpli'); await seedWords(db)
  expect(await names()).not.toContain('Krumpli')
})

test('módosítás: új név, foglalt név, üres név; törlés visszavonva', async () => {
  await addWord(db, 'Krumli'); await addWord(db, 'Alma')
  expect(await updateWord(db, 'krumli', { name: 'alma' })).toBe('taken')
  expect(await updateWord(db, 'krumli', { name: ' ' })).toBe('noName')
  expect(await updateWord(db, 'krumli', { name: 'krumpli', dept: 'Zöldség', place: 'Kamra', gPerDb: 180 })).toBe('ok')
  expect(await names()).toEqual(['Alma', 'Krumpli'])
  expect((await listWords(db))[1]).toEqual({ nameKey: 'krumpli', name: 'Krumpli', dept: 'Zöldség', place: 'Kamra', gPerDb: 180 })
  // a darabsúly üresen hagyva törlődik
  await updateWord(db, 'krumpli', { name: 'Krumpli', dept: 'Zöldség' })
  expect((await listWords(db))[1]).toEqual({ nameKey: 'krumpli', name: 'Krumpli', dept: 'Zöldség' })
  const gone = await deleteWord(db, 'krumpli')
  expect(await names()).toEqual(['Alma'])
  await restoreWord(db, gone!)
  expect(await names()).toEqual(['Alma', 'Krumpli'])
})
