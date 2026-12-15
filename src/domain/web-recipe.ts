import type { Ingredient } from '../data/db'
import { capitalize } from './format'
import { parseIngredientLine, parseRecipe } from './recipe-text'

export type WebRecipe = {
  title: string; servings: number; minutes: number | null
  ingredients: Ingredient[]; steps: string[]
  imageUrl?: string; from: 'jsonld' | 'text'
}

const LINK_RE = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#].*)?$/i

/** Beillesztett link: séma nélkül https:// kerül elé; ami nem link, az null. */
export function normalizeUrl(raw: string): string | null {
  const t = raw.trim()
  if (!t || /\s/.test(t) || (/^[a-z]+:/i.test(t) && !/^https?:\/\//i.test(t)) || !LINK_RE.test(t)) return null
  return /^https?:\/\//i.test(t) ? t : `https://${t}`
}

export function hostOf(url: string): string {
  const m = url.match(/^(?:https?:\/\/)?([^/?#]+)/i)
  return (m ? m[1] : url).replace(/^www\./i, '').toLowerCase()
}

/** „PT1H30M” → 90 */
export function isoMinutes(s: string): number | null {
  const m = typeof s === 'string' ? s.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i) : null
  if (!m || !(m[1] || m[2] || m[3])) return null
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
}

const ENT: Record<string, string> = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>' }
/** HTML-címkék és entitások ki, szóközök összevonva */
function clean(s: unknown): string {
  return String(s ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] === '#') {
        // nem létező karakterkódnál a nyers szöveg marad
        try { return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) } catch { return all }
      }
      return ENT[e.toLowerCase()] ?? all
    })
    .replace(/\s+/g, ' ').trim()
}

type Obj = Record<string, unknown>
const isRecipe = (o: Obj) => ([] as unknown[]).concat(o['@type']).some((t) => String(t).toLowerCase() === 'recipe')

function findRecipe(x: unknown): Obj | null {
  if (Array.isArray(x)) {
    for (const y of x) { const r = findRecipe(y); if (r) return r }
    return null
  }
  if (!x || typeof x !== 'object') return null
  const o = x as Obj
  if (isRecipe(o)) return o
  return findRecipe(o['@graph'])
}

function steps(x: unknown): string[] {
  if (Array.isArray(x)) return x.flatMap(steps)
  if (typeof x === 'string') return clean(x).split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÖŐÚÜŰ])/u).map((t) => t.trim()).filter(Boolean)
  if (x && typeof x === 'object') {
    const o = x as Obj
    if (o.itemListElement) return steps(o.itemListElement)
    const t = clean(o.text ?? o.name)
    return t ? [t] : []
  }
  return []
}

function image(x: unknown): string | undefined {
  if (Array.isArray(x)) return image(x[0])
  if (typeof x === 'string') return x || undefined
  if (x && typeof x === 'object') return image((x as Obj).url)
  return undefined
}

function fromJsonLd(o: Obj): WebRecipe {
  const y = ([] as unknown[]).concat(o.recipeYield ?? []).map((v) => String(v).match(/\d+/)).find(Boolean)
  const total = isoMinutes(String(o.totalTime ?? ''))
  const parts = [o.cookTime, o.prepTime].map((v) => isoMinutes(String(v ?? '')))
  const minutes = total ?? (parts.some((v) => v !== null) ? parts.reduce<number>((a, v) => a + (v ?? 0), 0) : null)
  const ings = ([] as unknown[]).concat(o.recipeIngredient ?? o.ingredients ?? []).map(clean).filter(Boolean).map(parseIngredientLine)
  const img = image(o.image)
  return {
    title: capitalize(clean(o.name)), servings: y ? Math.max(1, Number(y[0])) : 4, minutes: minutes || null,
    ingredients: ings, steps: steps(o.recipeInstructions), from: 'jsonld', ...(img ? { imageUrl: img } : {}),
  }
}

/** Az oldal szövege: script/style ki, blokkcímkék → sortörés. */
function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript|head)\b[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|br|tr|section|article|header|footer)\b[^>]*>/gi, '\n')
    .split('\n').map(clean).filter(Boolean).join('\n')
}

/** A receptoldal: előbb a gépi adat (JSON-LD), ha nincs, a szöveg; ha semmi, null. */
export function readRecipeHtml(html: string): WebRecipe | null {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown
    try { data = JSON.parse(m[1]) } catch { continue }
    const r = findRecipe(data)
    if (r) return fromJsonLd(r)
  }
  const p = parseRecipe(pageText(html))
  if (!p.ingredients.length) return null
  return { title: p.title, servings: p.servings, minutes: null, ingredients: p.ingredients, steps: p.steps, from: 'text' }
}
