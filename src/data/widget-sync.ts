import type { Tag } from '../domain/tags'
import { normalize } from '../domain/format'
import { parseListText } from '../domain/list-text'
import type { AppDb, ListItem } from './db'
import { addToList } from './list'
import { addPantry } from './pantry'

/** a widget kis ablakában felvett tétel, ahogy a natív várósorban áll */
export type QueueItem = { mode: 'lista' | 'itthon'; name: string; qty: string; place?: Tag }
export type WidgetSummary = { count: number; names: string[] }

/** a nem kész (pipálatlan) tételek száma és nevei, a lista sorrendjében */
export function widgetSummary(items: ListItem[]): WidgetSummary {
  const open = items.filter((x) => !x.done)
  return { count: open.length, names: open.map((x) => x.name) }
}

/**
 * Sorban felveszi a widget tételeit a meglévő listás/készletes szabályokkal.
 * Ami nem vehető fel, a failed-be kerül (a hívó szól róla); adatbázis-hibánál megáll, a többi a sorban marad.
 */
export async function importQueue(db: AppDb, queue: QueueItem[]): Promise<{ done: number; failed: string[] }> {
  const failed: string[] = []
  let done = 0
  for (const q of queue) {
    const text = `${q.name} ${q.qty}`
    const p = parseListText(text)
    try {
      // ismeretlen egységnél („2 üveg”) a parser a mennyiséget a névbe olvasztja: azt nem értette
      if ('error' in p || normalize(p.name) !== normalize(q.name)) failed.push(text)
      else if (q.mode === 'lista') await addToList(db, { ...p, source: { kind: 'widget', label: 'widget', qty: p.qty, unit: p.unit ?? 'db' } })
      else {
        const r = await addPantry(db, { name: p.name, qty: p.qty, unit: p.unit ?? 'db', tags: [q.place ?? 'Hűtő'] })
        if (r.kind === 'unitMismatch' || r.kind === 'needWeight') failed.push(text)
      }
    } catch {
      break
    }
    done++
  }
  return { done, failed }
}
