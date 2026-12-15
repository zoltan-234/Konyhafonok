import { Capacitor, CapacitorHttp } from '@capacitor/core'

const ok = (status: number) => status >= 200 && status < 300
// rossz netnél se pörögjön percekig
const LIMIT = { connectTimeout: 15000, readTimeout: 15000 }

/** A receptoldal HTML-je. Telefonon natívan (nincs CORS), böngészőben fetch-csel. Hibánál Error('letöltés'). */
export async function fetchPage(url: string): Promise<string> {
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url, responseType: 'text', ...LIMIT })
      if (!ok(r.status)) throw new Error()
      return typeof r.data === 'string' ? r.data : JSON.stringify(r.data)
    }
    const r = await fetch(url)
    if (!ok(r.status)) throw new Error()
    return await r.text()
  } catch {
    throw new Error('letöltés')
  }
}

/** A recept képe; ha nem sikerül, null (a recept kép nélkül is menthető). */
export async function fetchImage(url: string): Promise<Blob | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url, responseType: 'blob', ...LIMIT })
      if (!ok(r.status) || typeof r.data !== 'string') return null
      const bin = atob(r.data)
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
      return new Blob([bytes], { type: r.headers['Content-Type'] ?? r.headers['content-type'] ?? 'image/jpeg' })
    }
    const r = await fetch(url)
    return ok(r.status) ? await r.blob() : null
  } catch {
    return null
  }
}
