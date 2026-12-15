import { pieceHint } from './recipe-text'
import { convertTool, convertWith, gPerDbFor } from './weights'

test('darab és tömeg között a darabsúllyal', () => {
  expect(convertWith(1, 'kg', 'db', 200)).toBe(5)
  expect(convertWith(1, 'db', 'kg', 200)).toBe(0.2)
  expect(convertWith(3, 'db', 'dkg', 150)).toBe(45)
  expect(convertWith(1, 'kg', 'db')).toBeNull()
  expect(convertWith(2, 'dl', 'ml')).toBe(200)
  expect(convertWith(1, 'kg', 'l', 200)).toBeNull()
  expect(convertWith(1, 'db', 'csomag', 200)).toBeNull()
})

test('Átváltó: sűrűséggel is', () => {
  expect(convertTool(1, 'bögre', 'dkg', { gPerMl: 0.55 })).toBe(13.75)
  expect(convertTool(1, 'kg', 'db', { gPerMl: 0.55 })).toBeNull()
  expect(convertTool(1, 'kg', 'db', { gPerDb: 200 })).toBe(5)
  expect(convertTool(1, 'l', 'kg', { gPerMl: 1 })).toBe(1)
  expect(convertTool(2, 'db', 'db', {})).toBe(2)
  expect(convertTool(1, 'ek', 'g', { gPerDb: 200 })).toBeNull()
})

test('darabsúly: a megjegyzett erősebb, a …hagyma is hagyma', () => {
  expect(gPerDbFor('Vöröshagyma', {})).toBe(100)
  expect(gPerDbFor('Krumpli', { krumpli: 250 })).toBe(250)
  expect(gPerDbFor('Cukkini', {})).toBeUndefined()
  expect(gPerDbFor('Cukkini', { cukkini: 300 })).toBe(300)
})

test('a „≈ n db” tipp a megjegyzett súllyal', () => {
  expect(pieceHint({ name: 'Krumpli', qty: 1, unit: 'kg' })).toBe('≈ 5 db')
  expect(pieceHint({ name: 'Krumpli', qty: 1, unit: 'kg' }, { krumpli: 250 })).toBe('≈ 4 db')
  expect(pieceHint({ name: 'Cukkini', qty: 60, unit: 'dkg' }, { cukkini: 300 })).toBe('≈ 2 db')
  expect(pieceHint({ name: 'Cukkini', qty: 60, unit: 'dkg' })).toBe('')
})

test('a fokhagyma, újhagyma, medvehagyma nem kapja a hagyma 10 dkg-ját', () => {
  for (const n of ['Fokhagyma', 'Újhagyma', 'Medvehagyma', 'Metélőhagyma']) expect(gPerDbFor(n, {})).toBeUndefined()
  for (const n of ['Hagyma', 'Vöröshagyma', 'Lilahagyma']) expect(gPerDbFor(n, {})).toBe(100)
})
