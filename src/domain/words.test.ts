import { suggestWords } from './words'

const W = ['Krumpli', 'Krumplipüré', 'Kápia paprika', 'Pirospaprika', 'Paprika', 'Só', 'Sör', 'Bors', 'Tejföl', 'Tej', 'Parmezán', 'Vöröshagyma']

test('a szó eleje elöl, aztán a szó közepe', () => {
  expect(suggestWords(W, 'krum')).toEqual(['Krumpli', 'Krumplipüré'])
  expect(suggestWords(W, 'PAP')).toEqual(['Paprika', 'Kápia paprika', 'Pirospaprika'])
})
test('ékezet nélkül és elírva is megtalálja', () => {
  expect(suggestWords(W, 'tejfol')).toEqual([])
  expect(suggestWords(W, 'krumli')[0]).toBe('Krumpli')
  expect(suggestWords(W, 'krunp')[0]).toBe('Krumpli')
  expect(suggestWords(W, 'vöröshadma')).toEqual(['Vöröshagyma'])
})
test('rövid szónál nem találgat, a már jól beírtat nem ajánlja', () => {
  expect(suggestWords(W, 's')).toEqual([])
  expect(suggestWords(W, 'sóö')).toEqual([])
  expect(suggestWords(W, 'krumpli')).toEqual(['Krumplipüré'])
  expect(suggestWords(W, '  ')).toEqual([])
})
test('legfeljebb öt javaslat', () => {
  expect(suggestWords(['Alma', 'Almabor', 'Almalé', 'Almaecet', 'Almapüré', 'Almás pite'], 'al')).toHaveLength(5)
})
