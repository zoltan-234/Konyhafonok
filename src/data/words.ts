import { DEPTS, type Dept } from '../domain/depts'
import { capitalize, normalize } from '../domain/format'
import type { Tag } from '../domain/tags'
import { BASE_WORDS } from '../domain/words'
import type { AppDb, Learned } from './db'
import { getSetting, setSetting } from './settings'

/** A szókincs egy szava: a megjegyzett tételek közül az, amelyiknek neve is van. */
export type Word = Learned & { name: string }

export async function listWords(db: AppDb): Promise<Word[]> {
  return (await db.learned.toArray()).filter((l): l is Word => !!l.name).sort((a, b) => a.name.localeCompare(b.name, 'hu'))
}

/** Felveszi a szót; a névhez már megjegyzett részleg, hely és darabsúly megmarad. */
export async function addWord(db: AppDb, text: string): Promise<void> {
  const name = capitalize(text), nameKey = normalize(text)
  if (!nameKey) return
  await db.transaction('rw', db.learned, async () => {
    const old = await db.learned.get(nameKey)
    if (!old?.name) await db.learned.put({ ...old, nameKey, name })
  })
}

export async function updateWord(db: AppDb, nameKey: string, w: { name: string; dept?: Dept; place?: Tag; gPerDb?: number }): Promise<'ok' | 'noName' | 'taken'> {
  const name = capitalize(w.name), key = normalize(w.name)
  if (!key) return 'noName'
  return db.transaction('rw', db.learned, async () => {
    if (key !== nameKey && (await db.learned.get(key))?.name) return 'taken'
    await db.learned.delete(nameKey)
    await db.learned.put({ nameKey: key, name, ...(w.dept && { dept: w.dept }), ...(w.place && { place: w.place }), ...(w.gPerDb && { gPerDb: w.gPerDb }) })
    return 'ok'
  })
}

/** Az elírt szó beolvasztása egy meglévőbe: annak az adatai maradnak, ami hiányzik belőle, azt az elírttól kapja. */
export async function mergeWord(db: AppDb, fromKey: string, toKey: string): Promise<void> {
  await db.transaction('rw', db.learned, async () => {
    const [from, to] = await db.learned.bulkGet([fromKey, toKey])
    if (!from || !to) return
    await db.learned.put({ ...from, ...to })
    await db.learned.delete(fromKey)
  })
}

/** Törli a szót mindennel, amit hozzá megjegyzett; a visszaadottal visszaállítható. */
export async function deleteWord(db: AppDb, nameKey: string): Promise<Learned | undefined> {
  return db.transaction('rw', db.learned, async () => {
    const old = await db.learned.get(nameKey)
    await db.learned.delete(nameKey)
    return old
  })
}

export const restoreWord = (db: AppDb, w: Learned) => db.learned.put(w).then(() => undefined)

/** Első induláskor (és régi mentés betöltése után) az alapszavak és az itthoni tételek nevei. */
export async function seedWords(db: AppDb): Promise<void> {
  await db.transaction('rw', [db.learned, db.settings, db.pantry], async () => {
    if (await getSetting(db, 'words', false)) return
    for (const p of await db.pantry.toArray()) {
      await addWord(db, p.name)
      // ami a Háztartásnál van, az alapszó részlege miatt ne kerüljön át máshová
      const w = await db.learned.get(p.nameKey)
      if (p.kind === 'haztartas' && w && !w.dept) await db.learned.put({ ...w, dept: 'Háztartás' })
    }
    for (const dept of DEPTS) {
      for (const name of BASE_WORDS[dept].split(', ')) {
        const nameKey = normalize(name), old = await db.learned.get(nameKey)
        await db.learned.put({ dept, name, ...old, nameKey })
      }
    }
    await setSetting(db, 'words', true)
  })
}
