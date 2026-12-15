import Dexie, { type EntityTable } from 'dexie'
import type { Category } from '../domain/categories'
import type { Dept } from '../domain/depts'
import type { Tag } from '../domain/tags'
import type { Unit } from '../domain/units'

/** a készlet két külön része: a kaja és a háztartási dolgok */
export type Kind = 'kaja' | 'haztartas'

export interface PantryItem {
  id: string
  name: string
  nameKey: string
  qty: number
  unit: Unit
  tags: Tag[]
  createdAt: number
  fav: boolean
  kind: Kind
  /** „mindig legyen itthon”: legalább ennyi, a tétel saját egységében */
  min?: number
  /** lejárat, YYYY-MM-DD */
  exp?: string
}

export interface Group {
  id: string
  name: string
  itemIds: string[]
}

export type SourceKind = 'kézi' | 'widget' | 'menü' | 'recept'
export interface Source {
  kind: SourceKind
  /** a kiírt szó: kézi, widget, vagy a recept neve */
  label: string
  qty: number
  unit: Unit
  /** melyik recepthez vagy fogáshoz tartozik (recept:…, menü:…), hogy csak az ő része legyen levehető */
  ref?: string
}

export interface ListItem {
  id: string
  name: string
  nameKey: string
  qty: number
  unit: Unit
  dept: Dept
  place: Tag
  sources: Source[]
  done: boolean
  bought?: {
    qty: number; unit: Unit; place: Tag; exp?: string; pantryId: string
    /** a megvétel hozta létre a készlettételt */
    created: boolean
    /** a megvétel nem változtatta a készlet mennyiségét (ismeretlen mennyiség) */
    same?: boolean
    /** a készlettétel lejárata a megvétel előtt */
    prevExp?: string
  }
  createdAt: number
}

export interface Setting {
  key: string
  value: unknown
}

export interface Learned {
  nameKey: string
  /** a szókincs szava: a kiírt név; nélküle csak a háttérben megjegyzett részleg vagy hely */
  name?: string
  dept?: Dept
  place?: Tag
  /** megjegyzett darabsúly grammban */
  gPerDb?: number
}

/** qty: null = ízlés szerint; unit a Unit egyike vagy nem váltható recept-egység (csipet, szál…) */
export interface Ingredient {
  name: string
  qty: number | null
  unit: string
}

export interface Recipe {
  id: string
  name: string
  nameKey: string
  category: Category
  minutes: number | null
  servings: number
  ingredients: Ingredient[]
  steps: string[]
  note: string
  photoId?: string
  /** YYYY-MM-DD */
  lastCooked?: string
  createdAt: number
  /** a netről behúzott recept oldala */
  url?: string
}

export interface Photo {
  id: string
  blob: Blob
}

export type Meal = 'r' | 'e' | 'v'
/** egy fogás a heti menüben; recipeId: recept azonosító vagy 'maradek' */
export interface MenuSlot {
  key: string
  /** YYYY-MM-DD */
  date: string
  meal: Meal
  recipeId: string
}

/** mentett menü; days kulcsa '0-e' … '6-v' (0 = hétfő) */
export interface SavedMenu {
  id: string
  name: string
  nameKey: string
  days: Record<string, string>
  createdAt: number
}

/** Időzítő: total és left ms-ban; end a lejárat ideje (ms), ha fut. nid: az értesítés azonosítója. */
export interface Timer {
  id: string
  nid: number
  name: string
  total: number
  left: number
  end: number | null
  createdAt: number
  from?: { recipeId: string; step: number; min: number }
}

export class AppDb extends Dexie {
  pantry!: EntityTable<PantryItem, 'id'>
  groups!: EntityTable<Group, 'id'>
  list!: EntityTable<ListItem, 'id'>
  settings!: EntityTable<Setting, 'key'>
  learned!: EntityTable<Learned, 'nameKey'>
  recipes!: EntityTable<Recipe, 'id'>
  photos!: EntityTable<Photo, 'id'>
  menu!: EntityTable<MenuSlot, 'key'>
  menus!: EntityTable<SavedMenu, 'id'>
  timers!: EntityTable<Timer, 'id'>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ pantry: 'id, nameKey, createdAt' })
    this.version(2)
      .stores({ pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key' })
      .upgrade((tx) => tx.table('pantry').toCollection().modify((p: PantryItem) => { p.fav = false }))
    this.version(3).stores({
      pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key',
      learned: 'nameKey', recipes: 'id, nameKey, createdAt', photos: 'id',
    })
    this.version(4)
      .stores({
        pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key',
        learned: 'nameKey', recipes: 'id, nameKey, createdAt', photos: 'id',
        menu: 'key, date, recipeId', menus: 'id, nameKey',
      })
      .upgrade((tx) => tx.table('pantry').toCollection().modify((p: PantryItem) => { p.kind = 'kaja' }))
    this.version(5).stores({
      pantry: 'id, nameKey, createdAt', groups: 'id', list: 'id, nameKey, createdAt', settings: 'key',
      learned: 'nameKey', recipes: 'id, nameKey, createdAt', photos: 'id',
      menu: 'key, date, recipeId', menus: 'id, nameKey', timers: 'id, createdAt',
    })
  }
}

export function openDb(name = 'recept-app'): AppDb {
  return new AppDb(name)
}

export const db = openDb()

/** Kéri, hogy a böngésző/WebView ne törölje magától az adatot. */
export async function requestPersist(): Promise<void> {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // nem baj, ha nem támogatott
  }
}

let lastTs = 0
/** Egyedi, növekvő időbélyeg, hogy a „felvétel sorrendje” egyértelmű legyen. */
export function stamp(): number {
  lastTs = Math.max(Date.now(), lastTs + 1)
  return lastTs
}
