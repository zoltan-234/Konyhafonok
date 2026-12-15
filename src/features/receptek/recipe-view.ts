import type { Recipe } from '../../data/db'
import type { Category } from '../../domain/categories'
import { hostOf } from '../../domain/web-recipe'
import { normalize } from '../../domain/format'

export type RecipeFilter = 'Mind' | 'Gyors' | Category
export const FILTERS: RecipeFilter[] = ['Mind', 'Főétel', 'Leves', 'Desszert', 'Gyors']

export const CATEGORY_TINT: Record<Category, string> = { Főétel: '#C8693F', Leves: '#8E4A2F', Desszert: '#D9A55B' }

/** Kategória vagy „Gyors” (legfeljebb 35 perc), keresés a névben és a hozzávalók nevében. */
export function filterRecipes(rs: Recipe[], cat: RecipeFilter, q: string): Recipe[] {
  const needle = normalize(q)
  return rs
    .filter((r) => cat === 'Mind' || (cat === 'Gyors' ? r.minutes !== null && r.minutes <= 35 : r.category === cat))
    .filter((r) => !needle || normalize([r.name, ...r.ingredients.map((i) => i.name)].join(' ')).includes(needle))
}

/** „35 perc · 4 adag · Főétel”; netes receptnél az adag helyett az oldal: „40 perc · nosalty.hu · Leves” */
export function recipeMeta(r: Recipe): string {
  return [r.minutes !== null ? `${r.minutes} perc` : null, r.url ? hostOf(r.url) : `${r.servings} adag`, r.category].filter(Boolean).join(' · ')
}

export function haveLabel({ have, total }: { have: number; total: number }): { text: string; pct: string; color: string } {
  const k = total ? have / total : 1
  return { text: have >= total ? 'Minden megvan' : `${have}/${total} itthon`, pct: `${Math.round(k * 100)}%`, color: k >= 0.6 ? '#2F6B4F' : '#A4532E' }
}
