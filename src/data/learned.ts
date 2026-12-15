import type { Dept } from '../domain/depts'
import { normalize } from '../domain/format'
import { guessDept, isKnownName } from '../domain/list-text'
import type { Tag } from '../domain/tags'
import type { AppDb } from './db'

export const DEPT_PLACE: Record<Dept, Tag> = {
  Zöldség: 'Kamra', Gyümölcs: 'Kamra', Pékáru: 'Kamra', Hús: 'Hűtő',
  Tejtermék: 'Hűtő', Italok: 'Italok', Fűszer: 'Kamra', Egyéb: 'Kamra', Háztartás: 'Szekrény',
}

/** Megjegyzi a tétel részlegét és/vagy helyét; a meglévővel összefésüli. */
export async function learn(db: AppDb, name: string, patch: { dept?: Dept; place?: Tag }): Promise<void> {
  const nameKey = normalize(name)
  await db.transaction('rw', db.learned, async () => {
    const old = await db.learned.get(nameKey)
    await db.learned.put({ ...old, ...patch, nameKey })
  })
}

/** Sorrend: megjegyzett → készlet helye → beépített szólista → ismeretlen. */
export async function guessFor(db: AppDb, name: string): Promise<{ dept: Dept; place: Tag; known: boolean }> {
  const nameKey = normalize(name)
  const [l, home] = await Promise.all([db.learned.get(nameKey), db.pantry.where('nameKey').equals(nameKey).first()])
  const g = guessDept(name)
  const listed = isKnownName(name)
  const dept = l?.dept ?? (home?.kind === 'haztartas' ? 'Háztartás' : g.dept)
  const place = l?.place ?? home?.tags[0] ?? (l?.dept ? DEPT_PLACE[l.dept] : g.place)
  return { dept, place, known: !!(l?.dept || l?.place || home || listed) }
}
