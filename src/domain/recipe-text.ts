import type { Ingredient } from '../data/db'
import { capitalize, fmtNum, round2 } from './format'
import { convert, UNITS, type Unit } from './units'
import { gPerDbFor, type Weights } from './weights'

/** A receptben használható egységek: a váltható egységek és néhány csak receptben előforduló. */
export const RECIPE_UNITS: string[] = [...UNITS, 'csipet', 'szál', 'szelet', 'fej', 'doboz', 'kk', 'mk', 'cl', 'csésze']

const SHORT: Record<string, string> = { gramm: 'g', dag: 'dkg', liter: 'l', evőkanál: 'ek', teáskanál: 'tk', mokkáskanál: 'mk', darab: 'db' }
const UNIT_RE = 'kg|dkg|dag|gramm|g|ml|dl|cl|liter|l|evőkanál|ek|teáskanál|tk|kk|mokkáskanál|mk|bögre|csésze|csomag|tasak|doboz|fej|gerezd|szál|szelet|csipet|darab|db'
const NUM_RE = '\\d+(?:[.,/]\\d+)?(?:\\s*[-–]\\s*\\d+)?|fél|negyed'

function numOf(t: string): number | null {
  const s = t.toLowerCase()
  if (s === 'fél') return 0.5
  if (s === 'negyed') return 0.25
  const first = s.split(/\s*[-–]\s*/)[0]
  const frac = first.match(/^(\d+)\/(\d+)$/)
  const n = frac ? Number(frac[1]) / Number(frac[2]) : Number(first.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** „2,5 dl”, „fél kg”, „1/2 tk”, „2-3” → mennyiség; üres vagy „ízlés szerint” → qty: null; más → null. */
export function parseQtyText(s: string): { qty: number | null; unit: string } | null {
  const t = s.trim().replace(/\s+/g, ' ')
  if (!t || /^ízlés szerint$/i.test(t)) return { qty: null, unit: '' }
  const m = t.match(new RegExp(`^(${NUM_RE})\\s*(?:(${UNIT_RE})\\.?)?$`, 'i'))
  if (!m) return null
  const n = numOf(m[1])
  if (n === null || round2(n) <= 0) return null
  const u = (m[2] ?? 'db').toLowerCase()
  return { qty: round2(n), unit: SHORT[u] ?? u }
}

export function fmtIngQty(i: { qty: number | null; unit: string }): string {
  return i.qty === null ? 'ízlés szerint' : `${fmtNum(i.qty)} ${i.unit}`
}

const ITEM_RE = new RegExp(`^(${NUM_RE})\\s*(?:(${UNIT_RE})\\.?(?=\\s))?\\s*(.+)$`, 'i')
const SERV_RE = /(\d+)\s*(?:fő|adag|személy)/i

/** Beillesztett receptszöveg szétszedése: cím, adag, hozzávalók, lépések (UjRecept.dc.html read()). */
/** Egy hozzávaló-sor: „1 kg sütőtök”, „3 tojás”, „só ízlés szerint”. */
export function parseIngredientLine(line: string): Ingredient {
  // „0 ízlés szerint Só”: van oldal, ami így adja
  const t = line.trim().replace(/[.;]$/, '').replace(/^(?:0\s+)?(?:ízlés|tetszés) szerint\s+/i, '')
  const m = t.match(ITEM_RE)
  const q = m && parseQtyText(`${m[1]} ${m[2] ?? 'db'}`)
  if (m && q) return { name: capitalize(m[3]), ...q }
  return { name: capitalize(t.replace(/[\s,]*(?:ízlés|tetszés) szerint$/i, '') || t), qty: null, unit: '' }
}

export function parseRecipe(text: string): { title: string; servings: number; found: boolean; ingredients: Ingredient[]; steps: string[] } {
  const serv = text.match(SERV_RE)
  const out = { title: '', servings: serv ? Math.max(1, Number(serv[1])) : 4, found: !!serv, ingredients: [] as Ingredient[], steps: [] as string[] }
  let sec = ''
  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line, idx) => {
    let raw = line
    const head = raw.match(/^(hozzávalók|elkészítés|előkészítés|lépések)([^:.]*)(:|$)\s*(.*)$/i)
    if (head) {
      sec = /^hozz/i.test(head[1]) ? 'ing' : 'step'
      raw = head[4]
      if (!raw) return
    }
    raw = raw.replace(/^[-–•*]\s*/, '')
    const numbered = /^\d+[.)]\s+\D/.test(raw)
    if (idx === 0 && !head && !/^\d/.test(raw) && raw.length < 70) {
      out.title = capitalize(raw.replace(/\s*\(?\d+\s*(?:fő|adag|személy)[^)]*\)?/i, ''))
      return
    }
    if (/^\(?\d+\s*(?:fő|adag|személy)\S*$/i.test(raw)) return
    const prose = numbered || (/[.!?]$/.test(raw) && raw.split(/\s+/).length > 4)
    if (sec === 'step' || (sec !== 'ing' && prose)) {
      raw.replace(/^\d+[.)]\s+/, '')
        .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÖŐÚÜŰ])|(?<=\p{L}{4}[.!?])\s+(?=\d)/u)
        .map((t) => t.trim()).filter(Boolean)
        .forEach((t) => out.steps.push(t))
      return
    }
    raw.replace(/[.;]$/, '').split(/[,;]\s+/).map((t) => t.trim()).filter(Boolean).forEach((t) => out.ingredients.push(parseIngredientLine(t)))
  })
  return out
}

/** „≈ 5 db” a tömegben megadott, darabra is mért tételeknél (alap vagy megjegyzett darabsúly); különben üres. */
export function pieceHint(i: Ingredient, w: Weights = {}): string {
  const g = gPerDbFor(i.name, w)
  if (i.qty === null || !g || !['g', 'dkg', 'kg'].includes(i.unit)) return ''
  return `≈ ${Math.max(1, Math.round(convert(i.qty, i.unit as Unit, 'g') / g))} db`
}
