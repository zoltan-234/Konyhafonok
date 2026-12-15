import type { Ingredient, PantryItem, Recipe } from '../data/db'
import type { Unit } from './units'
import { haveCount, ingredientStock, missingItems, scaleQty } from './recipe-stock'
import { normalize } from './format'

const p = (name: string, qty: number, unit: Unit): PantryItem => ({ id: name, name, nameKey: normalize(name), qty, unit, tags: ['Kamra'], createdAt: 0, fav: false, kind: 'kaja' })
const ing = (name: string, qty: number | null, unit: string): Ingredient => ({ name, qty, unit })
// a Recept.dc.html készlete
const home = [p('Csirkecomb', 1.2, 'kg'), p('Vöröshagyma', 5, 'db'), p('Pirospaprika', 3, 'tasak'), p('Tejföl', 1, 'dl'), p('Paradicsom', 2, 'db'), p('Vaj', 1, 'db'), p('Só', 1, 'csomag'), p('Cukor', 0, 'kg')]
const recipe: Recipe = {
  id: 'r', name: 'Paprikás csirke', nameKey: 'paprikas csirke', category: 'Főétel', minutes: 55, servings: 4, note: '', steps: [], createdAt: 0,
  ingredients: [ing('Csirkecomb', 1, 'kg'), ing('Vöröshagyma', 2, 'db'), ing('Pirospaprika', 2, 'ek'), ing('Tejföl', 4, 'dl'), ing('Zöldpaprika', 2, 'db'), ing('Paradicsom', 1, 'db')],
}

test('arányos adagolás', () => {
  expect(scaleQty(1, 4, 3)).toBe(0.75); expect(scaleQty(4, 4, 6)).toBe(6); expect(scaleQty(null, 4, 6)).toBeNull(); expect(scaleQty(1, 3, 1)).toBe(0.33)
})

test('hiányzók 4 és 6 adagnál', () => {
  expect(ingredientStock(ing('Tejföl', 4, 'dl'), 4, home)).toEqual({ ok: false, note: 'Hiányzik: 3 dl', missing: 3 })
  expect(ingredientStock(ing('Tejföl', 4, 'dl'), 6, home).note).toBe('Hiányzik: 5 dl')
  expect(ingredientStock(ing('Csirkecomb', 1, 'kg'), 1, home)).toEqual({ ok: true, note: 'Itthon: 1,2 kg', missing: null })
  expect(ingredientStock(ing('Csirkecomb', 1, 'kg'), 1.5, home).note).toBe('Hiányzik: 0,3 kg')
  expect(ingredientStock(ing('Zöldpaprika', 2, 'db'), 2, home)).toEqual({ ok: false, note: 'Hiányzik: 2 db', missing: 2 })
})

test('nem összevethető egységek', () => {
  expect(ingredientStock(ing('Pirospaprika', 2, 'ek'), 2, home)).toMatchObject({ ok: true, note: 'Itthon: 3 tasak' })
  expect(ingredientStock(ing('Vaj', 25, 'dkg'), 25, home)).toMatchObject({ ok: false, note: 'Hiányzik: 25 dkg' })
  expect(ingredientStock(ing('Só', null, ''), null, home)).toEqual({ ok: true, note: 'Itthon: 1 csomag', missing: null })
  expect(ingredientStock(ing('Bors', null, ''), null, [])).toEqual({ ok: false, note: 'Nincs itthon', missing: null })
  expect(ingredientStock(ing('Cukor', 1, 'ek'), 1, home)).toMatchObject({ ok: false, note: 'Hiányzik: 1 ek' })
  expect(ingredientStock(ing('cukor', null, ''), null, home)).toMatchObject({ ok: false, note: 'Nincs itthon' })
})

test('x/y itthon', () => {
  expect(haveCount(recipe, home)).toEqual({ have: 4, total: 6 })
  expect(haveCount({ ...recipe, ingredients: [] }, home)).toEqual({ have: 0, total: 0 })
})

test('darabos és csipetnyi recept-egységek', () => {
  expect(ingredientStock(ing('Vöröshagyma', 1, 'fej'), 1, home)).toMatchObject({ ok: true, note: 'Itthon: 5 db' })
  expect(ingredientStock(ing('Vöröshagyma', 6, 'fej'), 6, home)).toMatchObject({ ok: false, note: 'Hiányzik: 1 fej' })
  expect(ingredientStock(ing('Paradicsom', 2, 'szelet'), 2, home)).toMatchObject({ ok: true })
  expect(ingredientStock(ing('Só', 1, 'csipet'), 1, home)).toMatchObject({ ok: true, note: 'Itthon: 1 csomag' })
  expect(ingredientStock(ing('Tejföl', 2, 'kk'), 2, home)).toMatchObject({ ok: true })
  expect(ingredientStock(ing('Bors', 1, 'csipet'), 1, [])).toMatchObject({ ok: false, note: 'Hiányzik: 1 csipet' })
  expect(ingredientStock(ing('Tejföl', 1, 'doboz'), 1, home)).toMatchObject({ ok: false })
})

test('háztartási tételt a recept nem lát', () => {
  const h = [{ ...p('Só', 1, 'csomag'), kind: 'haztartas' as const }]
  expect(ingredientStock(ing('Só', null, ''), null, h).ok).toBe(false)
})

test('missingItems adagolva', () => {
  // a közös Paprikás csirke + „só ízlés szerint”
  const kozos = [p('Csirkecomb', 1.2, 'kg'), p('Vöröshagyma', 5, 'db'), p('Tejföl', 1, 'dl')]
  const csirke: Recipe = { ...recipe, ingredients: [ing('Csirkecomb', 1, 'kg'), ing('Vöröshagyma', 2, 'db'), ing('Tejföl', 4, 'dl'), ing('Zöldpaprika', 2, 'db'), ing('Só', null, '')] }
  expect(missingItems(csirke, 4, kozos).map((m) => m.text)).toEqual(['tejföl 3 dl', 'zöldpaprika 2 db', 'só'])
  expect(missingItems(csirke, 4, kozos)[2]).toMatchObject({ name: 'Só', qty: 1, unit: null })
  expect(missingItems(csirke, 6, kozos).slice(0, 2)).toMatchObject([{ name: 'Csirkecomb', qty: 0.3, unit: 'kg' }, { name: 'Tejföl', qty: 5, unit: 'dl' }])
  expect(missingItems({ ...csirke, ingredients: [ing('Vöröshagyma', 7, 'fej')] }, 4, kozos)[0]).toMatchObject({ qty: 2, unit: 'db', text: 'vöröshagyma 2 fej' })
  expect(missingItems({ ...csirke, ingredients: [ing('Bors', 1, 'csipet')] }, 4, kozos)[0]).toMatchObject({ qty: 1, unit: null, text: 'bors 1 csipet' })
})

test('darab és tömeg a darabsúllyal', () => {
  const krumpli6db = p('Krumpli', 6, 'db')
  expect(ingredientStock(ing('Krumpli', 1, 'kg'), 1, [krumpli6db], { krumpli: 200 }).ok).toBe(true)
  expect(ingredientStock(ing('Krumpli', 2, 'kg'), 2, [krumpli6db], { krumpli: 200 }).note).toBe('Hiányzik: 0,8 kg')
  expect(ingredientStock(ing('Cukkini', 1, 'kg'), 1, [p('Cukkini', 2, 'db')]).note).toBe('Hiányzik: 1 kg')
  expect(ingredientStock(ing('Cukkini', 1, 'db'), 1, [p('Cukkini', 50, 'dkg')], { cukkini: 300 }).ok).toBe(true)
})
