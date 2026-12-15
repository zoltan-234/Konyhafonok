import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db as defaultDb, type AppDb, type Timer } from '../../data/db'
import { listTimers } from '../../data/timers'

/** Az időzítők és a „most”; ha valamelyik fut, 250 ms-onként frissül. */
export function useTimers(db: AppDb = defaultDb, getNow: () => number = Date.now): { timers: Timer[]; now: number } {
  const timers = useLiveQuery(() => listTimers(db), [db]) ?? []
  const [, setTick] = useState(0)
  const running = timers.some((t) => t.end)
  useEffect(() => {
    if (!running) return
    const iv = setInterval(() => setTick((n) => n + 1), 250)
    return () => clearInterval(iv)
  }, [running])
  return { timers, now: getNow() }
}
