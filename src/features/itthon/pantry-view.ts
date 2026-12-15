import type { Group, PantryItem } from '../../data/db'
import { daysUntil, isSoon } from '../../domain/dates'
import { normalize } from '../../domain/format'
import type { Tag } from '../../domain/tags'

export type Filter = 'Mind' | '★ Kedvencek' | 'Lejárat szerint' | Tag | { group: Group }
export type ViewCtx = { today: string; expDays: number; sortDesc: boolean }

export const isLow = (i: PantryItem) => i.qty === 0 || (i.min !== undefined && i.qty < i.min)

export function filterPantry(items: PantryItem[], filter: Filter, q: string, ctx: ViewCtx): PantryItem[] {
  const needle = normalize(q)
  const fits = (i: PantryItem) =>
    filter === 'Mind' ? true
    : filter === '★ Kedvencek' ? i.fav
    : filter === 'Lejárat szerint' ? i.exp !== undefined
    : typeof filter === 'object' ? filter.group.itemIds.includes(i.id)
    : i.tags.includes(filter)
  const shown = items.filter((i) => fits(i) && (!needle || i.nameKey.includes(needle)))
  // Array.prototype.sort stabil, így az eredeti sorrend megmarad az egyenlőknél
  if (filter === 'Lejárat szerint') {
    const dir = ctx.sortDesc ? -1 : 1
    return shown.sort((a, b) => dir * daysUntil(a.exp!, b.exp!))
  }
  return shown.sort((a, b) => Number(b.fav) - Number(a.fav))
}

export function soonList(items: PantryItem[], today: string, expDays: number): { item: PantryItem; days: number }[] {
  return items
    .filter((i) => i.exp !== undefined)
    .map((item) => ({ item, days: daysUntil(item.exp!, today) }))
    .filter((x) => isSoon(x.days, expDays))
    .sort((a, b) => a.days - b.days)
}

export function summaryText(items: PantryItem[], today: string, expDays: number): string {
  const k = items.filter(isLow).length
  const s = soonList(items, today, expDays).length
  return `${items.length} alapanyag · ${k} kifogyóban${s ? ` · ${s} lejár` : ''}`
}
