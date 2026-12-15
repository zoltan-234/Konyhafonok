import { openDb, type AppDb } from './db'
import { deleteRecipe, getRecipe, listRecipes, restoreRecipe, saveRecipe, setNote, type RecipeDraft } from './recipes'

let d: AppDb
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()) })
afterEach(() => d.close())

const draft = (p: Partial<RecipeDraft> = {}): RecipeDraft => ({
  name: 'Palacsinta', category: 'Desszert', minutes: 30, servings: 4,
  ingredients: [{ name: 'liszt', qtyText: '20 dkg' }], steps: ['Keverd.'], ...p,
})
const jpg = (s = 'x') => new Blob([s], { type: 'image/jpeg' })

test('mentés: hibák', async () => {
  expect(await saveRecipe(d, draft({ name: ' ' }))).toEqual({ ok: false, error: 'noName' })
  expect(await saveRecipe(d, draft({ ingredients: [{ name: '', qtyText: '1 kg' }] }))).toEqual({ ok: false, error: 'noIngredient' })
  expect(await saveRecipe(d, draft({ ingredients: [{ name: 'liszt', qtyText: 'kb sok' }] }))).toEqual({ ok: false, error: { badQty: 'kb sok' } })
  expect(await listRecipes(d)).toHaveLength(0)
})

test('mentés, ábécérend, üres sorok elhagyva', async () => {
  await saveRecipe(d, draft({ name: 'lecsó' })); await saveRecipe(d, draft({ name: 'Ánizsos keksz' })); await saveRecipe(d, draft({ name: 'Bableves' }))
  expect((await listRecipes(d)).map((r) => r.name)).toEqual(['Ánizsos keksz', 'Bableves', 'Lecsó'])
  const r = await saveRecipe(d, draft({
    servings: 0,
    ingredients: [{ name: 'liszt', qtyText: '50 dkg' }, { name: '', qtyText: '' }, { name: 'só', qtyText: '' }],
    steps: ['Keverd.', ' '],
  }))
  if (!r.ok) throw new Error('nem mentett')
  expect(r.recipe.ingredients).toEqual([{ name: 'Liszt', qty: 50, unit: 'dkg' }, { name: 'Só', qty: null, unit: '' }])
  expect(r.recipe.steps).toEqual(['Keverd.'])
  expect(r.recipe).toMatchObject({ servings: 1, note: '', nameKey: 'palacsinta' })
})

test('törlés és visszaállítás fotóval, jegyzettel', async () => {
  const r = await saveRecipe(d, draft({ photo: jpg() }))
  if (!r.ok) throw new Error('nem mentett')
  expect(r.recipe.photoId).toBeTruthy()
  await setNote(d, r.recipe.id, 'kevesebb só')
  const saved = await deleteRecipe(d, r.recipe.id)
  expect(await listRecipes(d)).toHaveLength(0); expect(await d.photos.count()).toBe(0)
  await restoreRecipe(d, saved)
  expect(await getRecipe(d, r.recipe.id)).toMatchObject({ note: 'kevesebb só', photoId: r.recipe.photoId, name: 'Palacsinta' })
  expect(await d.photos.count()).toBe(1)
})

test('szerkesztés megtartja a jegyzetet, a fotócsere törli a régit, null törli a fotót', async () => {
  const r = await saveRecipe(d, draft({ photo: jpg('a') }))
  if (!r.ok) throw new Error('nem mentett')
  await setNote(d, r.recipe.id, 'jó lett')
  const e = await saveRecipe(d, draft({ id: r.recipe.id, name: 'Palacsinta 2', photo: jpg('b') }))
  if (!e.ok) throw new Error('nem mentett')
  expect(e.recipe).toMatchObject({ id: r.recipe.id, note: 'jó lett', createdAt: r.recipe.createdAt })
  expect(e.recipe.photoId).not.toBe(r.recipe.photoId)
  expect(await d.photos.count()).toBe(1)
  const k = await saveRecipe(d, draft({ id: r.recipe.id }))
  if (!k.ok) throw new Error('nem mentett')
  expect(k.recipe.photoId).toBe(e.recipe.photoId)
  const n = await saveRecipe(d, draft({ id: r.recipe.id, photo: null }))
  if (!n.ok) throw new Error('nem mentett')
  expect(n.recipe.photoId).toBeUndefined(); expect(await d.photos.count()).toBe(0)
  expect(await listRecipes(d)).toHaveLength(1)
})

test('a link megmarad, szerkesztéskor is', async () => {
  const r = await saveRecipe(d, { name: 'Leves', category: 'Leves', minutes: null, servings: 4, steps: [], ingredients: [{ name: 'Tök', qtyText: '1 kg' }], url: 'https://nosalty.hu/x' })
  if (!r.ok) throw new Error('x')
  expect(r.recipe.url).toBe('https://nosalty.hu/x')
  const e = await saveRecipe(d, { id: r.recipe.id, name: 'Leves 2', category: 'Leves', minutes: null, servings: 4, steps: [], ingredients: [{ name: 'Tök', qtyText: '1 kg' }] })
  expect(e.ok && e.recipe.url).toBe('https://nosalty.hu/x')
  const own = await saveRecipe(d, { name: 'Saját', category: 'Leves', minutes: null, servings: 4, steps: [], ingredients: [{ name: 'Tök', qtyText: '1 kg' }] })
  expect(own.ok && 'url' in own.recipe).toBe(false)
})
