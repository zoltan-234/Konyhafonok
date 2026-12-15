import type { Source } from '../data/db'
import type { Dept } from './depts'
import { capitalize, fmtNum, nameQty, normalize, parseNum, round2 } from './format'
import type { Tag } from './tags'
import { UNITS, type Unit } from './units'

export type Parsed = { name: string; qty: number; unit: Unit | null } | { error: 'empty' | 'qty' }

const isNum = (t: string) => /^-?\d+([.,]\d+)?$/.test(t)
const asUnit = (t: string | undefined): Unit | null => (UNITS as string[]).find((u) => u === t?.toLowerCase()) as Unit ?? null

/** „tej 2 l”, „3 alma”, „25 dkg kolbász”, „bors” → név, mennyiség, egység. */
export function parseListText(s: string): Parsed {
  // „1l”, „50dkg”: az egybeírt számot és egységet szétválasztja
  const t = s.trim().split(/\s+/).filter(Boolean).flatMap((w) => {
    const m = /^(\d+(?:[.,]\d+)?)(\p{L}+)$/u.exec(w)
    return m && asUnit(m[2]) ? [m[1], m[2]] : [w]
  })
  if (!t.length) return { error: 'empty' }
  let num: string | null = null, unit: Unit | null = null, words = t
  if (isNum(t[0])) {
    num = t[0]; unit = asUnit(t[1]); words = t.slice(unit ? 2 : 1)
  } else if (t.length >= 3 && isNum(t[t.length - 2]) && asUnit(t[t.length - 1])) {
    num = t[t.length - 2]; unit = asUnit(t[t.length - 1]); words = t.slice(0, -2)
  } else if (t.length >= 2 && isNum(t[t.length - 1])) {
    num = t[t.length - 1]; words = t.slice(0, -1)
  }
  if (!words.length) return { error: 'empty' }
  const qty = num === null ? 1 : parseNum(num)
  // ugyanaz a szabály, mint mentéskor: kerekítve is pozitív, véges szám
  if (qty === null || !Number.isFinite(qty) || round2(qty) <= 0) return { error: 'qty' }
  return { name: capitalize(words.join(' ')), qty, unit }
}

/** A listaszöveg név része: „krumli 2 kg” → „Krumli”. */
export function listName(text: string): string {
  const p = parseListText(text)
  return 'error' in p ? '' : p.name
}

/** A név cseréje, a beírt mennyiség marad: „krumli 2 kg” + Krumpli → „Krumpli 2 kg”. */
export function replaceListName(text: string, word: string): string {
  const p = parseListText(text)
  if ('error' in p || normalize(p.name) === normalize(text)) return word
  return `${word} ${fmtNum(p.qty)}${p.unit ? ` ${p.unit}` : ''}`
}

// az első találat nyer; ékezet nélküli, kisbetűs névre illeszt
const KNOWN: [RegExp, Dept, Tag][] = [
  // elöl áll, különben pl. a „vízkőoldó” a „viz” miatt ital lenne
  [/mosogat|mosopor|mosogel|oblito|wc ?-?papir|papirtorlo|zsebkendo|szalveta|szemeteszsak|alufolia|folpack|sutopapir|zacsko|tisztito|(^| )hypo$|surolo|vizkooldo|fogkrem|fogkefe|fogselyem|sampon|(^| )balzsam$|tusfurdo|szappan|dezodor|borotva|(^| )vatta$|(^| )elem$|(^| )izzo$|gyufa|szivacs/, 'Háztartás', 'Szekrény'],
  [/paprika$|paradicsom|hagyma|krumpli|burgonya|repa|uborka|salata|kaposzta|brokkoli|cukkini/, 'Zöldség', 'Kamra'],
  [/alma|banan|narancs$|citrom|korte|szolo|eper|barack|malna/, 'Gyümölcs', 'Kamra'],
  [/tej|sajt|vaj|turo|joghurt|kefir/, 'Tejtermék', 'Hűtő'],
  [/hus|csirke|kolbasz|sonka|szalonna|virsli|hal$/, 'Hús', 'Hűtő'],
  [/kenyer|kifli|zsemle|pekaru/, 'Pékáru', 'Kamra'],
  [/viz|le$|udito|sor$|bor$|kave|tea$/, 'Italok', 'Italok'],
  [/bors$|(^| )so$|majoranna|komeny|oregano|bazsalikom/, 'Fűszer', 'Kamra'],
]

/** A beépített szólista ismeri-e a nevet. */
export const isKnownName = (name: string): boolean => KNOWN.some(([re]) => re.test(normalize(name)))

export function guessDept(name: string): { dept: Dept; place: Tag } {
  const key = normalize(name)
  const hit = KNOWN.find(([re]) => re.test(key))
  return hit ? { dept: hit[1], place: hit[2] } : { dept: 'Egyéb', place: 'Kamra' }
}

export const defaultListUnit = (dept: Dept): Unit => (dept === 'Fűszer' ? 'tasak' : 'db')

/** „widget 2 l + kézi 5 dl”; egy forrásnál üres. */
export function sourcesText(s: Source[]): string {
  return s.length < 2 ? '' : s.map((x) => nameQty(x.label, x.qty, x.unit)).join(' + ')
}
