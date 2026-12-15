import { useEffect } from 'react'

type Lock = { release(): Promise<void> }
type WakeLockApi = { request(type: 'screen'): Promise<Lock> }

/** Amíg aktív, nem alszik el a kijelző (Screen Wake Lock); API nélkül csendben nem csinál semmit. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (navigator as { wakeLock?: WakeLockApi }).wakeLock
    if (!active || !api) return
    let lock: Lock | null = null, done = false
    const take = () => {
      if (document.visibilityState !== 'visible') return
      api.request('screen').then((l) => { if (done) void l.release().catch(() => {}); else lock = l }, () => {})
    }
    take()
    // képernyő-kikapcsoláskor a rendszer elengedi: visszatéréskor újrakérjük
    document.addEventListener('visibilitychange', take)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', take)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
