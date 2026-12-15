import { Capacitor, registerPlugin } from '@capacitor/core'

/** Az időzítő értesítése; a tesztek hamisat adnak be. */
export interface Notifier {
  schedule(nid: number, at: number, title: string): Promise<void>
  cancel(nid: number): Promise<void>
  /** a riasztás értesítésére/lapjára koppintva nyílt az app */
  onOpen?(fn: () => void): () => void
}

/** A natív, ismétlődve csilingelő riasztás (AlarmPlugin.java). */
const Alarm = registerPlugin<{
  schedule(o: { nid: number; at: number; title: string }): Promise<void>
  cancel(o: { nid: number }): Promise<void>
  /** kéri az értesítés engedélyét, ha még nincs meg */
  askNotify(): Promise<{ ok: boolean }>
  exactOk(): Promise<{ ok: boolean }>
  openExactSettings(): Promise<void>
  fullScreenOk(): Promise<{ ok: boolean }>
  openFullScreenSettings(): Promise<void>
  addListener(e: 'openTimers', fn: () => void): Promise<{ remove(): Promise<void> }>
}>('Alarm')

const native: Notifier = {
  async schedule(nid, at, title) {
    // engedély nélkül is működjön az időzítő; az Időzítő képernyő jelzi
    try { await Alarm.schedule({ nid, at, title }) } catch { /* nem ütemezhető */ }
  },
  async cancel(nid) {
    try { await Alarm.cancel({ nid }) } catch { /* nincs mit levenni */ }
  },
  onOpen(fn) {
    // hidegindításkor a natív oldal megtartja az eseményt, amíg ez a figyelő be nem kötődik
    const h = Alarm.addListener('openTimers', fn)
    return () => { void h.then((x) => x.remove()) }
  },
}
const none: Notifier = { schedule: async () => {}, cancel: async () => {} }

let current: Notifier | null = null
export const setNotifier = (n: Notifier) => { current = n }
export const notifier = (): Notifier => (current ??= Capacitor.isNativePlatform() ? native : none)

/** Kéri az értesítés engedélyét; 'inexact', ha a pontos ébresztés nincs engedve (a háttérben késhet);
 *  'noFullScreen', ha zárolt képernyőn csak értesítés jöhet (Android 14+). */
export async function alarmPermission(): Promise<'ok' | 'noNotify' | 'inexact' | 'noFullScreen'> {
  if (!Capacitor.isNativePlatform()) return 'ok'
  try {
    if (!(await Alarm.askNotify()).ok) return 'noNotify'
    if (!(await Alarm.exactOk()).ok) return 'inexact'
    return (await Alarm.fullScreenOk()).ok ? 'ok' : 'noFullScreen'
  } catch {
    return 'noNotify'
  }
}

/** A „Teljes képernyős értesítések” beállítása (Android 14+). */
export async function openFullScreen(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try { await Alarm.openFullScreenSettings() } catch { /* nincs ilyen beállítás */ }
}

/** A pontos ébresztés beállítása (a rendszer „Ébresztések és emlékeztetők” oldala). */
export async function openExactAlarm(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try { await Alarm.openExactSettings() } catch { /* nincs ilyen beállítás */ }
}
