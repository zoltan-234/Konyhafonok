import type { Ingredient } from '../data/db'
import { capitalize } from './format'
import { parseIngredientLine, parseQtyText, parseRecipe } from './recipe-text'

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

const SENTENCE = /(?<=[.!?])\s+(?=[A-ZÁÉÍÓÖŐÚÜŰ])/u
/** Ha minden egyetlen lépésben van: az egybefolyt bekezdéseknél („…tesszük.Majd…”) vágja, ha nincs ilyen, mondatonként. */
function splitOnly(s: string[]): string[] {
  if (s.length !== 1) return s
  const parts = s[0].split(/(?<=\p{Ll}[.!?])(?=\p{Lu})/u)
  return parts.length > 1 ? parts : s[0].split(SENTENCE)
}

function steps(x: unknown): string[] {
  if (Array.isArray(x)) return x.flatMap(steps)
  if (typeof x === 'string') return clean(x).split(SENTENCE).map((t) => t.trim()).filter(Boolean)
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
    title: capitalize(clean(o.name).replace(/\s+\|[^|]*$/, '')), servings: y ? Math.max(1, Number(y[0])) : 4, minutes: minutes || null,
    ingredients: ings, steps: splitOnly(steps(o.recipeInstructions)), from: 'jsonld', ...(img ? { imageUrl: img } : {}),
  }
}

/** Az oldal szövege: script/style ki, blokkcímkék → sortörés. */
function pageText(html: string): string {
  return html
    // a forrás sortörése nem sortörés: a több soros címkék így egyben maradnak
    .replace(/\s+/g, ' ')
    .replace(/<(script|style|noscript|head)\b[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|br|tr|section|article|header|footer)\b[^>]*>/gi, '\n')
    .split('\n').map(clean).filter(Boolean).join('\n')
}

/** Az oldal „Hozzávalók” … „Elkészítés” szakasza, a menü és az ajánlók nélkül; ha nincs ilyen, null. */
function sections(text: string): Pick<WebRecipe, 'ingredients' | 'steps'> | null {
  const lines = text.split('\n')
  for (let from = 0; from < lines.length; from++) {
    if (!/^hozzávalók:?$/i.test(lines[from])) continue
    const to = lines.findIndex((l, i) => i > from && /^elkészítés:?$/i.test(l))
    if (to < 0) return null
    const ingredients: Ingredient[] = []
    let qty = ''
    for (const l of lines.slice(from + 1, to)) {
      // „( 120 g/db )”, „négy főre”, „A tálaláshoz”, „Krém:” nem hozzávaló
      if (/^\(|főre$|:$|^az? .*h[oeö]z$/i.test(l)) continue
      // a mennyiség külön sorban: a következő sor a neve
      if (parseQtyText(l)?.qty) { qty = l; continue }
      ingredients.push(parseIngredientLine(`${qty} ${l}`))
      qty = ''
    }
    if (!ingredients.some((i) => i.qty !== null)) continue
    const prose = (l: string) => /[.!?]$/.test(l) && l.split(' ').length > 4 && !/ (?:Zrt|Kft|Bt)\.$/.test(l)
    const body = lines.slice(to + 1)
    const start = body.findIndex(prose)
    const len = start < 0 ? 0 : body.slice(start).findIndex((l) => !prose(l))
    return { ingredients, steps: start < 0 ? [] : splitOnly(body.slice(start, len < 0 ? undefined : start + len)) }
  }
  return null
}

/** A megosztási kép (og:image), bármelyik attribútum-sorrendben. */
function ogImage(html: string): string | undefined {
  const tag = html.match(/<meta\b[^>]*["']og:image["'][^>]*>/i)?.[0]
  return clean(tag?.match(/content=["']([^"']+)/i)?.[1]) || undefined
}

/** A receptoldal: előbb a gépi adat (JSON-LD), a hiányzó részek és gépi adat nélkül minden a szövegből; ha semmi, null. */
export function readRecipeHtml(html: string): WebRecipe | null {
  const text = pageText(html)
  const sec = sections(text)
  const og = ogImage(html)
  const pic = og ? { imageUrl: og } : {}
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown
    try { data = JSON.parse(m[1]) } catch { continue }
    const r = findRecipe(data)
    if (!r) continue
    const w = { ...pic, ...fromJsonLd(r) }
    if (!w.ingredients.length) w.ingredients = sec?.ingredients ?? []
    if (!w.steps.length) w.steps = sec?.steps ?? []
    if (w.ingredients.length) return w
  }
  const p = parseRecipe(text)
  const { ingredients, steps } = sec ?? p
  if (!ingredients.length) return null
  const h1 = clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])
  return { title: capitalize(h1) || p.title, servings: p.servings, minutes: null, ingredients, steps, from: 'text', ...pic }
}
