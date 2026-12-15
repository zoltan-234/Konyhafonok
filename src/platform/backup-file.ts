import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** A mentésfájl natív műveletei; a tesztek hamisat adnak be. */
export interface BackupIo {
  pick(name: string): Promise<{ uri: string; name: string } | null>
  write(uri: string, zip: Uint8Array): Promise<void>
  /** a mostani állapot mentése a Documents/Konyhafőnök/ mappába (a betöltés előtt) */
  saveLocal(fileName: string, zip: Uint8Array): Promise<void>
  /** a fájl megosztása (Drive, e-mail…) */
  share(fileName: string, zip: Uint8Array): Promise<void>
}

/** base64 darabokban: egyben a nagy fájl kifutna a veremből */
export function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const Native = registerPlugin<{
  pick(o: { name: string }): Promise<{ uri?: string; name?: string }>
  write(o: { uri: string; data: string }): Promise<void>
}>('BackupFile')

const native: BackupIo = {
  async pick(name) {
    const r = await Native.pick({ name })
    return r.uri ? { uri: r.uri, name: r.name ?? name } : null
  },
  write: (uri, zip) => Native.write({ uri, data: toBase64(zip) }),
  async saveLocal(fileName, zip) {
    await Filesystem.writeFile({ path: `Konyhafőnök/${fileName}`, directory: Directory.Documents, data: toBase64(zip), recursive: true })
  },
  async share(fileName, zip) {
    const { uri } = await Filesystem.writeFile({ path: fileName, directory: Directory.Cache, data: toBase64(zip) })
    await Share.share({ title: fileName, files: [uri] })
  },
}

const ONLY_PHONE = 'Ez csak telefonon működik'
/** böngészőben (fejlesztéshez): a megosztás letöltés, a többi nem elérhető */
const web: BackupIo = {
  pick: async () => null,
  write: async () => { throw new Error(ONLY_PHONE) },
  saveLocal: async () => { throw new Error(ONLY_PHONE) },
  async share(fileName, zip) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }))
    a.download = fileName
    a.click()
    URL.revokeObjectURL(a.href)
  },
}

let current: BackupIo | null = null
export const setBackupIo = (io: BackupIo) => { current = io }
export const backupIo = (): BackupIo => (current ??= Capacitor.isNativePlatform() ? native : web)
