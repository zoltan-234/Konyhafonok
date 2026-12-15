import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { backupName, makeBackup, readBackup, restoreBackup, saveToTarget, type Backup } from '../../data/backup'
import { stamp, type AppDb } from '../../data/db'
import { DEFAULT_BACKUP, getSetting, setSetting, type BackupSetting } from '../../data/settings'
import { nextBackupText } from '../../domain/backup-due'
import { fmtNum, fmtShortDate } from '../../domain/format'
import { backupIo } from '../../platform/backup-file'
import { Sheet } from '../../ui/Sheet'

const MB = (bytes: number) => `${fmtNum(Math.round(bytes / 104857.6) / 10)} MB`
const card = { flexShrink: 0, background: '#FFFFFF', border: '1px solid #EFEADF', borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 } as const
const sub = { fontSize: 12, color: 'var(--muted)', lineHeight: 1.4 } as const
const btn = (main: boolean) => ({ minHeight: 48, padding: '0 14px', border: main ? 0 : '1.5px solid var(--green)', borderRadius: 14, background: main ? 'var(--green)' : 'transparent', color: main ? 'var(--bg)' : 'var(--green)', font: '700 14px var(--font-body)' }) as const
const row = { display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13.5 } as const
const LOAD_ERROR = { notOurs: 'Ez nem a Konyhafőnök mentése', newer: 'Ezt egy újabb app-változat mentette', broken: 'A mentés sérült, nem töltöm be' }

/** A fő Beállítások „Adatok mentése” sorának alcíme. */
export function saveSubtitle(s: BackupSetting): string {
  if (s.error) return s.error
  return `Havi mentés ${s.auto ? 'be' : 'ki'} · ${s.last ? `utolsó: ${fmtShortDate(s.last.createdAt)}` : 'még nem volt'} · költözés`
}

/** Adatok mentése: a mentés helye, havi mentés, Mentés most, export, betöltés, tárhely. */
export function MentesPage({ db, today, say }: { db: AppDb; today: string; say(msg: string): void }) {
  const s = useLiveQuery(() => getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP), [db])
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const [pending, setPending] = useState<{ name: string; backup: Backup } | null>(null)
  const [storage, setStorage] = useState<{ photos: number; photoBytes: number; usage?: number } | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void (async () => {
      const photos = await db.photos.toArray()
      const photoBytes = photos.reduce((a, p) => a + (p.blob?.size ?? 0), 0)
      const usage = await navigator.storage?.estimate?.().then((e) => e.usage, () => undefined)
      setStorage({ photos: photos.length, photoBytes, usage })
    })().catch(() => {}) // az oldal elhagyása után (bezárt adatbázis) nincs mit mutatni
  }, [db])

  if (!s) return null
  const patch = (p: Partial<BackupSetting>) => setSetting(db, 'backup', { ...s, ...p })

  async function pick(): Promise<boolean> {
    const r = await backupIo().pick(backupName(today)).catch(() => null)
    if (!r) return false
    await patch({ uri: r.uri, name: r.name, error: undefined })
    return true
  }

  async function saveNow(newPlace = false) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      // új helynél azonnal ment, hogy ne maradjon üres fájl ott, és látszódjon, ha nem írható
      if ((newPlace || !s!.uri) && !(await pick())) return
      const res = await saveToTarget(db, today)
      const now = await getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP)
      say(res === 'ok' ? `Mentve ide: ${now.name}` : now.error ?? '')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  async function exportFile() {
    try {
      await backupIo().share(backupName(today), await makeBackup(db, today))
      say(`Kész: ${backupName(today)}. Küldd el magadnak, vagy tedd fel a Drive-ra.`)
    } catch {
      say('Nem sikerült exportálni')
    }
  }

  async function chosen(f: File | undefined) {
    if (file.current) file.current.value = ''
    if (!f) return
    const b = readBackup(new Uint8Array(await f.arrayBuffer()))
    if ('error' in b) return say(LOAD_ERROR[b.error])
    setPending({ name: f.name, backup: b })
  }

  async function load() {
    const p = pending!
    setPending(null)
    try {
      await backupIo().saveLocal(`betoltes-elott-${today}-${stamp()}.zip`, await makeBackup(db, today))
    } catch {
      return say('Nem tudtam elmenteni a mostani állapotot, ezért nem töltöttem be')
    }
    try {
      await restoreBackup(db, p.backup)
      say(`Mentés betöltve: ${fmtShortDate(p.backup.createdAt)} állapot. A korábbit is elmentettem.`)
    } catch {
      say('A betöltés nem sikerült, semmi nem változott')
    }
  }

  return (
    <>
      <div style={card}>
        <button type="button" role="switch" aria-checked={s.auto} aria-label="Havi automatikus mentés"
          onClick={() => { void patch({ auto: !s.auto }); say(s.auto ? 'Automatikus mentés kikapcsolva' : 'Havonta mentek, magától') }}
          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'transparent', textAlign: 'left', font: 'inherit', color: 'var(--ink)', minHeight: 44 }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>Havi automatikus mentés</span>
            <span style={{ display: 'block', ...sub, marginTop: 2 }}>{!s.auto ? 'Kikapcsolva, csak kézzel mentesz' : s.uri ? 'Havonta egyszer, magától' : 'Előbb válaszd ki, hova mentsen'}</span>
          </span>
          <span aria-hidden="true" style={{ width: 46, height: 28, flexShrink: 0, borderRadius: 14, background: s.auto ? 'var(--green)' : '#D9D3C6', position: 'relative', transition: 'background .25s' }}>
            <span style={{ position: 'absolute', top: 3, left: s.auto ? 21 : 3, width: 22, height: 22, borderRadius: 11, background: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,.2)', transition: 'left .25s' }} />
          </span>
        </button>
        <div style={{ height: 1, background: '#EFEADF' }} />
        <div style={{ fontSize: 14, fontWeight: 700 }}>Hova mentsen?</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{s.uri ? `Fájl: ${s.name}` : 'Még nincs kiválasztva'}</span>
          <button type="button" disabled={busy} onClick={() => void saveNow(true)} style={{ ...btn(false), minHeight: 44 }}>{s.uri ? 'Másik hely' : 'Hely kiválasztása'}</button>
        </div>
        <div style={sub}>Telefon, SD-kártya vagy Google Drive. Minden mentés ezt a fájlt írja felül.</div>
        {s.error && <div role="alert" style={{ fontSize: 13, fontWeight: 600, color: '#B4532A' }}>{s.error}</div>}
        <div style={row}><span style={{ color: 'var(--muted)' }}>Utolsó mentés</span><span style={{ fontWeight: 600 }}>{s.last ? `${fmtShortDate(s.last.createdAt)} · ${MB(s.last.bytes)}` : 'Még nem volt'}</span></div>
        <div style={row}><span style={{ color: 'var(--muted)' }}>Következő</span><span style={{ fontWeight: 600 }}>{nextBackupText(s, today)}</span></div>
        <button type="button" disabled={busy} onClick={() => void saveNow()} style={{ ...btn(true), opacity: busy ? 0.6 : 1 }}>{busy ? 'Mentés folyamatban…' : 'Mentés most'}</button>
      </div>

      <div style={card}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Költözés másik telefonra</div>
        <div style={sub}>Egy fájlban minden: receptek, fotók, készlet, lista, menük</div>
        <button type="button" onClick={() => void exportFile()} style={btn(true)}>Exportálás fájlba</button>
        <button type="button" onClick={() => file.current?.click()} style={btn(false)}>Betöltés fájlból</button>
        <input ref={file} type="file" accept=".zip,application/zip" aria-label="Mentésfájl betöltése" style={{ display: 'none' }} onChange={(e) => void chosen(e.target.files?.[0])} />
      </div>

      <div style={card}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Tárhely a telefonon</div>
        {storage?.usage !== undefined && <div className="title" style={{ fontSize: 26 }}>{MB(storage.usage)}</div>}
        {storage && <div style={row}><span style={{ color: 'var(--muted)' }}>{storage.photos} fotó</span><span style={{ fontWeight: 600 }}>{MB(storage.photoBytes)}</span></div>}
        {storage?.usage !== undefined && <div style={row}><span style={{ color: 'var(--muted)' }}>adatok</span><span style={{ fontWeight: 600 }}>{MB(Math.max(0, storage.usage - storage.photoBytes))}</span></div>}
        <div style={sub}>Minden csak ezen a telefonon van. Ha elveszne, a legutóbbi mentésből visszahozható.</div>
      </div>

      <Sheet open={!!pending} title="Betöltöd a mentést?" onClose={() => setPending(null)}
        footer={<div style={{ display: 'flex', gap: 10, width: '100%' }}>
          <button type="button" onClick={() => setPending(null)} style={{ ...btn(false), flex: 1 }}>Mégse</button>
          <button type="button" onClick={() => void load()} style={{ ...btn(true), flex: 1 }}>Betöltés</button>
        </div>}>
        <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>Kiválasztott fájl: {pending?.name}</div>
        <div style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.45 }}>Ami most a telefonon van, azt lecseréli a mentésben lévőre. Előtte magától készít egy mentést a mostaniról is.</div>
      </Sheet>
    </>
  )
}
