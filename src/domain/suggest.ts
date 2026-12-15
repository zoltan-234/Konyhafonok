import type { PantryItem, Recipe } from '../data/db'
import { missingItems, type MissingItem } from './recipe-stock'
import type { Weights } from './weights'

export type Ranked = { recipe: Recipe; missing: MissingItem[] }

/**
 * Mit főzzek: a receptek aszerint, mennyi hiányzik hozzájuk (a recept saját adagjával; a lejárat nem számít).
 * ready: semmi nem hiányzik, idő szerint (idő nélküli a végén), aztán név; almost: 1–2 hiányzik; rest: több, a hiányzók száma szerint.
 */
export function rankRecipes(recipes: Recipe[], pantry: PantryItem[], w: Weights = {}): { ready: Recipe[]; almost: Ranked[]; rest: Ranked[] } {
  const all = recipes.map((recipe) => ({ recipe, missing: missingItems(recipe, recipe.servings, pantry, w) }))
  const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name, 'hu')
  const ready = all.filter((x) => !x.missing.length).map((x) => x.recipe)
    .sort((a, b) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity) || byName(a, b))
  const bySize = (a: Ranked, b: Ranked) => a.missing.length - b.missing.length || byName(a.recipe, b.recipe)
  return {
    ready,
    almost: all.filter((x) => x.missing.length > 0 && x.missing.length <= 2).sort(bySize),
    rest: all.filter((x) => x.missing.length > 2).sort(bySize),
  }
}
