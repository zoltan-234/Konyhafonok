import type { Recipe } from '../../data/db'
import { filterRecipes, haveLabel, recipeMeta } from './recipe-view'

const r = (name: string, category: Recipe['category'], minutes: number | null, ings: string[]): Recipe => ({
  id: name, name, nameKey: name.toLowerCase(), category, minutes, servings: 4, note: '', steps: [], createdAt: 0,
  ingredients: ings.map((n) => ({ name: n, qty: 1, unit: 'db' })),
})
const all = [
  r('Gulyásleves', 'Leves', 90, ['Marhahús', 'Krumpli']),
  r('Lecsó', 'Főétel', 35, ['Zöldpaprika', 'Paradicsom']),
  r('Rakott krumpli', 'Főétel', 70, ['Krumpli', 'Kolbász']),
  r('Palacsinta', 'Desszert', 36, ['Liszt']),
]
const names = (x: Recipe[]) => x.map((y) => y.name)

test('szűrés kategóriára, gyorsra, keresés névben és hozzávalóban', () => {
  expect(names(filterRecipes(all, 'Leves', ''))).toEqual(['Gulyásleves'])
  expect(names(filterRecipes(all, 'Mind', 'KOLBASZ'))).toEqual(['Rakott krumpli'])
  expect(names(filterRecipes(all, 'Mind', 'lecso'))).toEqual(['Lecsó'])
  expect(names(filterRecipes(all, 'Gyors', ''))).toEqual(['Lecsó'])
  expect(names(filterRecipes(all, 'Főétel', 'krumpli'))).toEqual(['Rakott krumpli'])
})

test('meta szöveg', () => {
  expect(recipeMeta(all[0])).toBe('90 perc · 4 adag · Leves')
  expect(recipeMeta({ ...all[0], minutes: null })).toBe('4 adag · Leves')
})

test('itthon csík', () => {
  expect(haveLabel({ have: 6, total: 6 })).toEqual({ text: 'Minden megvan', pct: '100%', color: '#2F6B4F' })
  expect(haveLabel({ have: 4, total: 6 })).toEqual({ text: '4/6 itthon', pct: '67%', color: '#2F6B4F' })
  expect(haveLabel({ have: 2, total: 6 })).toEqual({ text: '2/6 itthon', pct: '33%', color: '#A4532E' })
  expect(haveLabel({ have: 0, total: 0 })).toEqual({ text: 'Minden megvan', pct: '100%', color: '#2F6B4F' })
})
