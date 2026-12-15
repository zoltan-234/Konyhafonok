import { normalize } from '../domain/format'
import type { Weights } from '../domain/weights'
import type { AppDb } from './db'

/** A megjegyzett darabsúlyok (nameKey → g/db). */
export async function loadWeights(db: AppDb): Promise<Weights> {
  const w: Weights = {}
  for (const l of await db.learned.toArray()) if (l.gPerDb) w[l.nameKey] = l.gPerDb
  return w
}

/** Megjegyzi a darabsúlyt grammban; 0, negatív vagy nem szám → false, nem ment. */
export async function setWeight(db: AppDb, name: string, gPerDb: number): Promise<boolean> {
  if (!Number.isFinite(gPerDb) || gPerDb <= 0) return false
  const nameKey = normalize(name)
  await db.transaction('rw', db.learned, async () => {
    const old = await db.learned.get(nameKey)
    await db.learned.put({ ...old, gPerDb, nameKey })
  })
  return true
}
