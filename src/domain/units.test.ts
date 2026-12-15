import { addQty, best, canConvert, convert, dimOf, stepFor, unitIn, UNITS } from './units'

test('átváltás', () => {
  expect(convert(25, 'dkg', 'g')).toBe(250); expect(convert(2.5, 'dl', 'l')).toBe(0.25); expect(convert(1, 'bögre', 'dl')).toBe(2.5); expect(convert(3, 'ek', 'tk')).toBe(9)
  expect(() => convert(1, 'db', 'g')).toThrow('nem váltható'); expect(canConvert('tasak', 'db')).toBe(false)
  expect(canConvert('db', 'db')).toBe(true); expect(convert(2, 'gerezd', 'gerezd')).toBe(2)
  expect(dimOf('tk')).toBe('volume'); expect(dimOf('dkg')).toBe('mass')
})

test('legjobb egység', () => {
  expect(best(1500, 'g')).toEqual({ q: 1.5, u: 'kg' }); expect(best(150, 'g')).toEqual({ q: 15, u: 'dkg' }); expect(best(50, 'g')).toEqual({ q: 50, u: 'g' }); expect(best(250, 'ml')).toEqual({ q: 2.5, u: 'dl' })
  expect(best(2, 'ek')).toEqual({ q: 2, u: 'ek' }); expect(best(3, 'db')).toEqual({ q: 3, u: 'db' })
  expect(best(0.5, 'kg')).toEqual({ q: 50, u: 'dkg' })
})

test('összeadás', () => {
  expect(addQty({ q: 2, u: 'l' }, { q: 5, u: 'dl' })).toEqual({ q: 2.5, u: 'l' })
  expect(addQty({ q: 3, u: 'dl' }, { q: 2, u: 'dl' })).toEqual({ q: 5, u: 'dl' })
  expect(addQty({ q: 2, u: 'db' }, { q: 1, u: 'db' })).toEqual({ q: 3, u: 'db' })
  expect(addQty({ q: 1, u: 'db' }, { q: 1, u: 'kg' })).toBeNull()
  expect(addQty({ q: 1, u: 'ek' }, { q: 3, u: 'tk' })).toEqual({ q: 2, u: 'ek' })
})

test('lépésköz és sorrend', () => {
  expect(stepFor('kg')).toBe(0.5); expect(stepFor('tasak')).toBe(1); expect(stepFor('g')).toBe(50); expect(stepFor('ml')).toBe(100)
  expect(UNITS).toEqual(['g', 'dkg', 'kg', 'ml', 'dl', 'l', 'tk', 'ek', 'bögre', 'db', 'csomag', 'tasak', 'gerezd'])
})

test('toldalék: kg-ban, l-ben, bögrében', () => {
  expect(unitIn('l')).toBe('l-ben'); expect(unitIn('ml')).toBe('ml-ben'); expect(unitIn('dl')).toBe('dl-ben')
  expect(unitIn('bögre')).toBe('bögrében'); expect(unitIn('kg')).toBe('kg-ban'); expect(unitIn('dkg')).toBe('dkg-ban')
  expect(unitIn('g')).toBe('g-ban'); expect(unitIn('tk')).toBe('tk-ban'); expect(unitIn('ek')).toBe('ek-ban')
  expect(unitIn('db')).toBe('db-ban'); expect(unitIn('csomag')).toBe('csomagban'); expect(unitIn('tasak')).toBe('tasakban'); expect(unitIn('gerezd')).toBe('gerezdben')
})
