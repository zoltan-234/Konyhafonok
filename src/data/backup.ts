import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { backupIo } from '../platform/backup-file'
import type { AppDb } from './db'
import { seedWords } from './words'
import { DEFAULT_BACKUP, getSetting, setSetting, type BackupSetting } from './settings'

/** A mentésbe kerülő táblák; a timers (futó időzítők) és a photos (külön fájlok) nem itt van. */
const TABLES = ['pantry', 'groups', 'list', 'settings', 'learned', 'recipes', 'menu', 'menus'] as const
type TableName = (typeof TABLES)[number]
// 2: ismeretlen mennyiség („van” egység); a korábbi app ezt nem ismeri
const FORMAT = 2
/** a telefonhoz tartozik (hova ment, mikor mentett), nem az adathoz */
const LOCAL_KEY = 'backup'

export type BackupInfo = { createdAt: string /* YYYY-MM-DD */; bytes: number }
export type Backup = { createdAt: string; tables: Record<TableName, unknown[]>; photos: Record<string, Uint8Array> }

export const backupName = (today: string): string => `recept-mentes-${today}.zip`

/** A teljes adat egy zipben: data.json és a fotók (photos/<id>). */
export async function makeBackup(db: AppDb, today: string): Promise<Uint8Array> {
  const { tables, photos } = await db.transaction('r', [...TABLES.map((t) => db[t]), db.photos], async () => ({
    tables: Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db[t].toArray()]))),
    photos: await db.photos.toArray(),
  }))
  tables.settings = (tables.settings as { key: string }[]).filter((s) => s.key !== LOCAL_KEY)
  const files: Zippable = { 'data.json': strToU8(JSON.stringify({ app: 'recept-app', format: FORMAT, createdAt: today, tables })) }
  // a blob olvasása a tranzakción kívül: belül a várakozás alatt az IndexedDB idő előtt lezárná a tranzakciót
  // a JPEG már tömörített: nem tömörítjük újra
  for (const p of photos) files[`photos/${p.id}`] = [new Uint8Array(await p.blob.arrayBuffer()), { level: 0 }]
  return zipSync(files)
}

/** Ellenőrzi a fájlt betöltés előtt: csak a saját, nem újabb, ép mentést adja vissza. */
export function readBackup(zip: Uint8Array): Backup | { error: 'notOurs' | 'newer' | 'broken' } {
  let files: Record<string, Uint8Array>
  try { files = unzipSync(zip) } catch { return { error: 'notOurs' } }
  if (!files['data.json']) return { error: 'notOurs' }
  let data: { app?: unknown; format?: unknown; createdAt?: unknown; tables?: Record<string, unknown> }
  try { data = JSON.parse(strFromU8(files['data.json'])) } catch { return { error: 'broken' } }
  if (data?.app !== 'recept-app') return { error: 'notOurs' }
  if (typeof data.format !== 'number' || data.format > FORMAT) return { error: 'newer' }
  const t = data.tables
  if (typeof data.createdAt !== 'string' || !t || TABLES.some((n) => !Array.isArray(t[n]))) return { error: 'broken' }
  const photos: Record<string, Uint8Array> = {}
  for (const [k, v] of Object.entries(files)) if (k.startsWith('photos/')) photos[k.slice(7)] = v
  if ((t.recipes as { photoId?: string }[]).some((r) => r?.photoId && !photos[r.photoId])) return { error: 'broken' }
  return { createdAt: data.createdAt, tables: t as Backup['tables'], photos }
}

/** Mindent lecserél a mentésre, egy tranzakcióban: hiba esetén semmi nem változik. A 'backup' beállítás és az időzítők maradnak. */
export async function restoreBackup(db: AppDb, b: Backup): Promise<void> {
  await db.transaction('rw', [...TABLES.map((t) => db[t]), db.photos], async () => {
    const local = await db.settings.get(LOCAL_KEY)
    for (const t of TABLES) {
      await db[t].clear()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (db[t] as any).bulkAdd(t === 'settings' ? b.tables.settings.filter((s) => (s as { key: string }).key !== LOCAL_KEY) : b.tables[t])
    }
    if (local) await db.settings.put(local)
    // a szókincs előtti mentésben még nincsenek induló szavak
    await seedWords(db)
    await db.photos.clear()
    await db.photos.bulkAdd(Object.entries(b.photos).map(([id, bytes]) => ({ id, blob: new Blob([bytes as BlobPart], { type: 'image/jpeg' }) })))
  })
}

/** Mentés a kiválasztott fájlba; a siker (utolsó mentés) vagy a hiba a 'backup' beállításba íródik. */
let inFlight: Promise<'ok' | 'noTarget' | 'failed'> | null = null
export function saveToTarget(db: AppDb, today: string): Promise<'ok' | 'noTarget' | 'failed'> {
  // a kézi és az automatikus mentés ne fusson egyszerre: a második megkapja a futó eredményét
  inFlight ??= save(db, today).finally(() => { inFlight = null })
  return inFlight
}

async function save(db: AppDb, today: string): Promise<'ok' | 'noTarget' | 'failed'> {
  const s = await getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP)
  if (!s.uri) return 'noTarget'
  try {
    const zip = await makeBackup(db, today)
    await backupIo().write(s.uri, zip)
    // a kiválasztott fájl mindig felülíródik; a három havi másolatból egy későn észrevett adatvesztés is visszahozható
    const error = await backupIo().saveLocal(`havi-${Number(today.slice(5, 7)) % 3}.zip`, zip)
      .then(() => undefined, () => 'A fő mentés kész, de a helyi másolat nem sikerült.')
    await setSetting(db, 'backup', { ...(await getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP)), last: { createdAt: today, bytes: zip.length }, error })
    return 'ok'
  } catch {
    await setSetting(db, 'backup', { ...(await getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP)), error: `Nem sikerült menteni ide: ${s.name ?? 'a fájlba'}. Válassz új helyet.` })
    return 'failed'
  }
}
