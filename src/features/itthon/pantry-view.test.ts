import type { PantryItem } from '../../data/db'
import { normalize } from '../../domain/format'
import type { Tag } from '../../domain/tags'
import type { Unit } from '../../domain/units'
import { filterPantry, soonList, summaryText } from './pantry-view'

const it = (name: string, qty: number, unit: Unit, tags: Tag[], more: Partial<PantryItem> = {}): PantryItem => ({ id: name, name, nameKey: normalize(name), qty, unit, tags, createdAt: 0, fav: false, kind: 'kaja', ...more })
const ctx = { today: '2026-12-08', expDays: 3, sortDesc: false }
const items = [it('Tojás', 10, 'db', ['Hűtő']), it('Alma', 4, 'db', ['Gyümölcs']), it('Banán', 3, 'db', ['Gyümölcs']), it('Bors', 1, 'tasak', ['Polc', 'Fűszer'])]

test('szűrés címkére és keresésre', () => {
  expect(filterPantry(items, 'Gyümölcs', '', ctx).map((i) => i.name)).toEqual(['Alma', 'Banán'])
  expect(filterPantry(items, 'Mind', 'tojas', ctx).map((i) => i.name)).toEqual(['Tojás'])
  expect(filterPantry(items, 'Mind', '  BAN ', ctx).map((i) => i.name)).toEqual(['Banán'])
  expect(filterPantry(items, 'Fűszer', 'tojás', ctx)).toEqual([])
  expect(filterPantry(items, 'Mind', '', ctx)).toHaveLength(4)
})

test('összesítő', () => {
  const itemsWithOneZero = [it('Tej', 0, 'l', ['Hűtő']), it('Vaj', 25, 'dkg', ['Hűtő']), it('Só', 1, 'csomag', ['Kamra'])]
  expect(summaryText(itemsWithOneZero, '2026-12-08', 3)).toBe('3 alapanyag · 1 kifogyóban')
  expect(summaryText([], '2026-12-08', 3)).toBe('0 alapanyag · 0 kifogyóban')
})

const dated = [
  it('Szalámi', 20, 'dkg', ['Hűtő'], { exp: '2026-12-20', fav: true }),
  it('Tej', 0.5, 'l', ['Hűtő'], { exp: '2026-12-11', min: 1 }),
  it('Sonka', 15, 'dkg', ['Hűtő'], { exp: '2026-12-10' }),
  it('Tejföl', 1, 'dl', ['Hűtő'], { exp: '2026-12-09' }),
  it('Liszt', 2, 'kg', ['Száraz']),
]

test('kedvencek elöl, stabilan', () => {
  const xs = [it('A', 1, 'db', []), it('B', 1, 'db', [], { fav: true }), it('C', 1, 'db', []), it('D', 1, 'db', [], { fav: true })]
  expect(filterPantry(xs, 'Mind', '', ctx).map((i) => i.name)).toEqual(['B', 'D', 'A', 'C'])
  expect(filterPantry(xs, '★ Kedvencek', '', ctx).map((i) => i.name)).toEqual(['B', 'D'])
})

test('lejárat szerint, mindkét irányban', () => {
  expect(filterPantry(dated, 'Lejárat szerint', '', ctx).map((i) => i.name)).toEqual(['Tejföl', 'Sonka', 'Tej', 'Szalámi'])
  expect(filterPantry(dated, 'Lejárat szerint', '', { ...ctx, sortDesc: true }).map((i) => i.name)).toEqual(['Szalámi', 'Tej', 'Sonka', 'Tejföl'])
})

test('csoport szűrő', () => {
  const group = { id: 'g', name: 'Felvágottak', itemIds: ['Sonka', 'Szalámi'] }
  expect(filterPantry(dated, { group }, '', ctx).map((i) => i.name)).toEqual(['Szalámi', 'Sonka'])
})

test('összesítő lejárattal és kevéssel, közeli lista', () => {
  expect(summaryText(dated.slice(0, 4), '2026-12-08', 3)).toBe('4 alapanyag · 1 kifogyóban · 3 lejár')
  expect(soonList(dated, '2026-12-08', 3).map((x) => [x.item.name, x.days])).toEqual([['Tejföl', 1], ['Sonka', 2], ['Tej', 3]])
})
