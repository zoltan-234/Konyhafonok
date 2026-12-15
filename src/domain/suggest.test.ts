import type { PantryItem, Recipe } from '../data/db'
import { normalize } from './format'
import { rankRecipes } from './suggest'
import type { Unit } from './units'

const p = (name: string, qty: number, unit: Unit): PantryItem => ({ id: name, name, nameKey: normalize(name), qty, unit, tags: ['Kamra'], createdAt: 0, fav: false, kind: 'kaja' })
const rec = (name: string, minutes: number | null, ings: [string, number, string][]): Recipe => ({
  id: name, name, nameKey: normalize(name), category: 'Főétel', minutes, servings: 4, note: '', steps: [], createdAt: 0,
  ingredients: ings.map(([n, qty, unit]) => ({ name: n, qty, unit })),
})
const home = [p('Csirkecomb', 1.2, 'kg'), p('Vöröshagyma', 5, 'db'), p('Tejföl', 1, 'dl'), p('Tojás', 10, 'db'), p('Liszt', 2, 'kg'), p('Tej', 1, 'l')]
const csirke = rec('Paprikás csirke', 55, [['Csirkecomb', 1, 'kg'], ['Vöröshagyma', 2, 'db'], ['Tejföl', 4, 'dl'], ['Zöldpaprika', 2, 'db']])
const lecso = rec('Lecsó', 40, [['Zöldpaprika', 6, 'db'], ['Paradicsom', 4, 'db'], ['Vöröshagyma', 2, 'db'], ['Tojás', 3, 'db'], ['Kolbász', 20, 'dkg']])
const rantotta = rec('Rántotta', 10, [['Tojás', 4, 'db'], ['Vöröshagyma', 1, 'db']])
const palacsinta = rec('Palacsinta', 30, [['Liszt', 30, 'dkg'], ['Tojás', 3, 'db'], ['Tej', 5, 'dl']])
const pirittos = rec('Pirítós', null, [['Tojás', 1, 'db']])

test('rangsor', () => {
  const r = rankRecipes([lecso, rantotta, palacsinta, csirke, pirittos], home)
  expect(r.ready.map((x) => x.name)).toEqual(['Rántotta', 'Palacsinta', 'Pirítós'])
  expect(r.almost.map((x) => x.recipe.name)).toEqual(['Paprikás csirke'])
  expect(r.almost[0].missing.map((m) => m.text)).toEqual(['tejföl 3 dl', 'zöldpaprika 2 db'])
  expect(r.rest.map((x) => x.recipe.name)).toEqual(['Lecsó'])
})

test('háztartási tétel nem számít', () => {
  const r = rankRecipes([rantotta], [{ ...p('Tojás', 10, 'db'), kind: 'haztartas' }, p('Vöröshagyma', 5, 'db')])
  expect(r.ready).toHaveLength(0)
})
