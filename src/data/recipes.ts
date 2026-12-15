import type { Category } from '../domain/categories'
import { capitalize, normalize } from '../domain/format'
import { parseQtyText } from '../domain/recipe-text'
import { stamp, type AppDb, type Ingredient, type MenuSlot, type Photo, type Recipe } from './db'
import { dropRef } from './list'

export interface RecipeDraft {
  id?: string
  name: string
  category: Category
  minutes: number | null
  servings: number
  /** a mennyiség szövegként, ahogy a mezőben áll: „2 db”, „25 dkg”, üres = ízlés szerint */
  ingredients: { name: string; qtyText: string }[]
  steps: string[]
  note?: string
  /** Blob: új fotó; null: fotó törlése; hiányzik: marad a régi */
  photo?: Blob | null
  /** a netes recept linkje; szerkesztéskor hiányzik: marad a régi */
  url?: string
}

export type SaveError = 'noName' | 'noIngredient' | { badQty: string }

export async function listRecipes(db: AppDb): Promise<Recipe[]> {
  return (await db.recipes.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'hu'))
}

export const getRecipe = (db: AppDb, id: string) => db.recipes.get(id)

export async function saveRecipe(db: AppDb, draft: RecipeDraft): Promise<{ ok: true; recipe: Recipe } | { ok: false; error: SaveError }> {
  const name = capitalize(draft.name)
  if (!name) return { ok: false, error: 'noName' }
  const rows = draft.ingredients.filter((i) => i.name.trim())
  if (!rows.length) return { ok: false, error: 'noIngredient' }
  const ingredients: Ingredient[] = []
  for (const r of rows) {
    const q = parseQtyText(r.qtyText)
    if (!q) return { ok: false, error: { badQty: r.qtyText.trim() } }
    ingredients.push({ name: capitalize(r.name), ...q })
  }
  return db.transaction('rw', [db.recipes, db.photos], async () => {
    const old = draft.id ? await db.recipes.get(draft.id) : undefined
    let photoId = old?.photoId
    if (draft.photo !== undefined) {
      if (photoId) await db.photos.delete(photoId)
      photoId = undefined
      if (draft.photo) {
        photoId = crypto.randomUUID()
        await db.photos.add({ id: photoId, blob: draft.photo })
      }
    }
    const recipe: Recipe = {
      id: old?.id ?? crypto.randomUUID(), name, nameKey: normalize(name), category: draft.category,
      minutes: draft.minutes !== null && draft.minutes > 0 ? Math.round(draft.minutes) : null,
      servings: Math.max(1, Math.round(draft.servings) || 1), ingredients,
      steps: draft.steps.map((s) => s.trim()).filter(Boolean),
      note: draft.note ?? old?.note ?? '', lastCooked: old?.lastCooked, createdAt: old?.createdAt ?? stamp(),
    }
    if (!photoId) delete recipe.photoId
    else recipe.photoId = photoId
    if (!recipe.lastCooked) delete recipe.lastCooked
    const url = draft.url ?? old?.url
    if (url) recipe.url = url
    await db.recipes.put(recipe)
    return { ok: true as const, recipe }
  })
}

export async function setNote(db: AppDb, id: string, note: string): Promise<void> {
  await db.recipes.update(id, { note })
}

/** Ami egy törölt receptből visszaállítható: a fotó és a heti menü fogásai is. */
export type DeletedRecipe = { recipe: Recipe; photo?: Photo; slots: MenuSlot[] }

/** A recept törlése; a heti menüből is kikerül (a listás részével együtt). */
export async function deleteRecipe(db: AppDb, id: string): Promise<DeletedRecipe> {
  return db.transaction('rw', [db.recipes, db.photos, db.menu, db.list], async () => {
    const recipe = await db.recipes.get(id)
    if (!recipe) throw new Error('nincs ilyen recept')
    const photo = recipe.photoId ? await db.photos.get(recipe.photoId) : undefined
    const slots = await db.menu.where('recipeId').equals(id).toArray()
    for (const s of slots) await dropRef(db, `menü:${s.key}`)
    await db.menu.bulkDelete(slots.map((s) => s.key))
    await db.recipes.delete(id)
    if (recipe.photoId) await db.photos.delete(recipe.photoId)
    return photo ? { recipe, photo, slots } : { recipe, slots }
  })
}

export async function restoreRecipe(db: AppDb, saved: DeletedRecipe): Promise<void> {
  await db.transaction('rw', [db.recipes, db.photos, db.menu], async () => {
    if (saved.photo) await db.photos.put(saved.photo)
    await db.recipes.put(saved.recipe)
    // ami közben ugyanoda került, az marad
    for (const s of saved.slots) if (!(await db.menu.get(s.key))) await db.menu.put(s)
  })
}

/** A fotó megjeleníthető címe; a hívó engedi el (URL.revokeObjectURL). */
export async function photoUrl(db: AppDb, photoId: string): Promise<string | undefined> {
  const p = await db.photos.get(photoId)
  return p ? URL.createObjectURL(p.blob) : undefined
}
