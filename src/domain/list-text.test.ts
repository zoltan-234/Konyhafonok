import { defaultListUnit, guessDept, isKnownName, parseListText, sourcesText, listName, replaceListName } from './list-text'

test('szöveg felbontása', () => {
  expect(parseListText('tej 2 l')).toEqual({ name: 'Tej', qty: 2, unit: 'l' }); expect(parseListText('3 alma')).toEqual({ name: 'Alma', qty: 3, unit: null })
  expect(parseListText('25 dkg kolbász')).toEqual({ name: 'Kolbász', qty: 25, unit: 'dkg' }); expect(parseListText('tejföl 2,5 DL')).toEqual({ name: 'Tejföl', qty: 2.5, unit: 'dl' })
  expect(parseListText('bors')).toEqual({ name: 'Bors', qty: 1, unit: null }); expect(parseListText('  ')).toEqual({ error: 'empty' }); expect(parseListText('tej 0')).toEqual({ error: 'qty' })
  expect(parseListText('2 gerezd fokhagyma')).toEqual({ name: 'Fokhagyma', qty: 2, unit: 'gerezd' })
  expect(parseListText('tej -3')).toEqual({ error: 'qty' }); expect(parseListText('piros  alma 3')).toEqual({ name: 'Piros alma', qty: 3, unit: null })
  expect(parseListText('2 l')).toEqual({ error: 'empty' })
})

test('részleg és hely', () => {
  expect(guessDept('Kolbasz')).toEqual({ dept: 'Hús', place: 'Hűtő' }); expect(guessDept('Zöldpaprika').dept).toBe('Zöldség'); expect(guessDept('Ásványvíz')).toEqual({ dept: 'Italok', place: 'Italok' })
  expect(guessDept('Bors').dept).toBe('Fűszer'); expect(guessDept('Tej').dept).toBe('Tejtermék')
  expect(defaultListUnit('Fűszer')).toBe('tasak'); expect(defaultListUnit('Gyümölcs')).toBe('db')
})

test('források szövege', () => {
  expect(sourcesText([{ kind: 'widget', label: 'widget', qty: 2, unit: 'l' }, { kind: 'kézi', label: 'kézi', qty: 5, unit: 'dl' }])).toBe('widget 2 l + kézi 5 dl')
  expect(sourcesText([{ kind: 'kézi', label: 'kézi', qty: 1, unit: 'db' }])).toBe('')
})

test('egybeírt szám és egység', () => {
  expect(parseListText('tej 1l')).toEqual({ name: 'Tej', qty: 1, unit: 'l' })
  expect(parseListText('50dkg liszt')).toEqual({ name: 'Liszt', qty: 50, unit: 'dkg' })
  expect(parseListText('tejföl 2,5dl')).toEqual({ name: 'Tejföl', qty: 2.5, unit: 'dl' })
  expect(parseListText('3x alma')).toEqual({ name: '3x alma', qty: 1, unit: null })
})

test('a só szó csak egészben fűszer', () => {
  expect(guessDept('Só').dept).toBe('Fűszer'); expect(guessDept('tengeri só').dept).toBe('Fűszer')
  expect(guessDept('Borsó').dept).toBe('Egyéb')
})

test('háztartási szavak', () => {
  for (const n of ['Mosogatószer', 'wc-papír', 'Papírtörlő', 'fogkrém', 'Tusfürdő', 'Vízkőoldó', 'alufólia', 'Elem', 'szivacs'])
    expect(guessDept(n)).toEqual({ dept: 'Háztartás', place: 'Szekrény' })
  expect(guessDept('Balzsamecet').dept).not.toBe('Háztartás')
  expect(guessDept('Elemlámpa').dept).not.toBe('Háztartás')
  expect(isKnownName('mosópor')).toBe(true)
  expect(defaultListUnit('Háztartás')).toBe('db')
})

test('ami kerekítve nulla vagy nem véges szám, az rossz mennyiség', () => {
  expect(parseListText('tej 0,001 kg')).toEqual({ error: 'qty' })
  expect(parseListText(`tej ${'9'.repeat(400)}`)).toEqual({ error: 'qty' })
  expect(parseListText('tej 0,01 kg')).toEqual({ name: 'Tej', qty: 0.01, unit: 'kg' })
})

test('a név kiolvasása és cseréje a mennyiség megtartásával', () => {
  expect(listName('krumli 2 kg')).toBe('Krumli'); expect(listName('')).toBe('')
  expect(replaceListName('krumli 2 kg', 'Krumpli')).toBe('Krumpli 2 kg')
  expect(replaceListName('3 alm', 'Alma')).toBe('Alma 3')
  expect(replaceListName('krumli', 'Krumpli')).toBe('Krumpli')
})
