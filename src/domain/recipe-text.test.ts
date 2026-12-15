import { fmtIngQty, parseIngredientLine, parseQtyText, parseRecipe, pieceHint } from './recipe-text'

// a docs/design/UjRecept.dc.html kezdő szövege
const RAKOTT = 'Rakott krumpli (4 főre)\n1 kg krumpli, 6 tojás, 25 dkg kolbász, 4 dl tejföl, só, vaj a tálhoz\n\nA krumplit és a tojást héjában megfőzzük. Meghámozzuk, karikára vágjuk. Kivajazott tálba rétegezzük a krumplit, tojást, kolbászt, mindegyik réteget megkenjük tejföllel. 180 fokon 30 percig sütjük.'
// a docs/design/viselkedes-teszt.js „Új recept: más formájú szöveg” esete
const PITE = 'Almás pite\n6 személyre\n\nHozzávalók:\n- 50 dkg liszt\n- 2,5 dl tej\n- 1 evőkanál cukor\n- 3 alma\n- 2 gerezd fokhagyma\n- csipet só\n\nElkészítés:\n1. Keverd össze a lisztet a tejjel.\n2. Süsd 40 percig.'

const q = (r: ReturnType<typeof parseRecipe>) => r.ingredients.map((i) => i.name + '|' + fmtIngQty(i))

test('a minta: Rakott krumpli', () => {
  const r = parseRecipe(RAKOTT)
  expect(r.title).toBe('Rakott krumpli'); expect(r.servings).toBe(4); expect(r.found).toBe(true)
  expect(q(r)).toEqual(['Krumpli|1 kg', 'Tojás|6 db', 'Kolbász|25 dkg', 'Tejföl|4 dl', 'Só|ízlés szerint', 'Vaj a tálhoz|ízlés szerint'])
  expect(r.steps).toHaveLength(4)
  expect(r.steps[3]).toBe('180 fokon 30 percig sütjük.')
})

test('más formájú szöveg: Almás pite', () => {
  const r = parseRecipe(PITE)
  expect(r.title).toBe('Almás pite'); expect(r.servings).toBe(6)
  expect(q(r)).toEqual(['Liszt|50 dkg', 'Tej|2,5 dl', 'Cukor|1 ek', 'Alma|3 db', 'Fokhagyma|2 gerezd', 'Csipet só|ízlés szerint'])
  expect(r.steps).toEqual(['Keverd össze a lisztet a tejjel.', 'Süsd 40 percig.'])
})

test('adag nélkül 4, found false', () => {
  expect(parseRecipe('Teszt\n1 kg liszt')).toMatchObject({ servings: 4, found: false, title: 'Teszt' })
})

test('üres szöveg', () => {
  expect(parseRecipe('  \n ')).toEqual({ title: '', servings: 4, found: false, ingredients: [], steps: [] })
})

test('mennyiség szövegből', () => {
  expect(parseQtyText('2,5 dl')).toEqual({ qty: 2.5, unit: 'dl' })
  expect(parseQtyText('fél kg')).toEqual({ qty: 0.5, unit: 'kg' })
  expect(parseQtyText('1/2 tk')).toEqual({ qty: 0.5, unit: 'tk' })
  expect(parseQtyText('2-3')).toEqual({ qty: 2, unit: 'db' })
  expect(parseQtyText('3 evőkanál')).toEqual({ qty: 3, unit: 'ek' })
  expect(parseQtyText('4')).toEqual({ qty: 4, unit: 'db' })
  expect(parseQtyText('')).toEqual({ qty: null, unit: '' })
  expect(parseQtyText('ízlés szerint')).toEqual({ qty: null, unit: '' })
  expect(parseQtyText('kb sok')).toBeNull()
  expect(parseQtyText('0 g')).toBeNull()
  expect(parseQtyText('2 marék')).toBeNull()
})

test('fmtIngQty', () => {
  expect(fmtIngQty({ qty: 0.75, unit: 'kg' })).toBe('0,75 kg'); expect(fmtIngQty({ qty: null, unit: '' })).toBe('ízlés szerint')
})

test('darab becslés', () => {
  expect(pieceHint({ name: 'Krumpli', qty: 1, unit: 'kg' })).toBe('≈ 5 db')
  expect(pieceHint({ name: 'Vöröshagyma', qty: 25, unit: 'dkg' })).toBe('≈ 3 db')
  expect(pieceHint({ name: 'Liszt', qty: 1, unit: 'kg' })).toBe('')
  expect(pieceHint({ name: 'Krumpli', qty: 3, unit: 'db' })).toBe('')
  expect(pieceHint({ name: 'Paprika', qty: 10, unit: 'g' })).toBe('≈ 1 db')
})

test('egy hozzávaló-sor', () => {
  expect(parseIngredientLine('1 kg sütőtök')).toEqual({ name: 'Sütőtök', qty: 1, unit: 'kg' })
  expect(parseIngredientLine('2 dkg vaj.')).toEqual({ name: 'Vaj', qty: 2, unit: 'dkg' })
  expect(parseIngredientLine('só ízlés szerint')).toEqual({ name: 'Só', qty: null, unit: '' })
  expect(parseIngredientLine('3 tojás')).toEqual({ name: 'Tojás', qty: 3, unit: 'db' })
})
