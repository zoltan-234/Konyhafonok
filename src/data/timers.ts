import { capitalize } from '../domain/format'
import { startT } from '../domain/timer'
import { notifier } from '../platform/alarm'
import { stamp, type AppDb, type Timer } from './db'

/** Az értesítés kövesse az állapotot: futónál ütemez, különben levesz. */
async function sync(t: Timer) {
  if (t.end) await notifier().schedule(t.nid, t.end, `Lejárt: ${t.name}`)
  else await notifier().cancel(t.nid)
}

/** Induláskor: a még futó időzítők riasztását újra beütemezi (frissítés vagy újraindítás után elveszhetett). */
export async function rescheduleRunning(db: AppDb, now: number): Promise<void> {
  for (const t of await db.timers.toArray()) if (t.end && t.end > now) await sync(t)
}

export async function listTimers(db: AppDb): Promise<Timer[]> {
  return (await db.timers.toArray()).sort((a, b) => b.createdAt - a.createdAt)
}

/** Új időzítő, rögtön indul. Üres névnél „Időzítő {n}”. */
export async function addTimer(db: AppDb, input: { name: string; minutes: number; from?: Timer['from'] }, now: number): Promise<Timer> {
  const ms = Math.max(1000, Math.round(input.minutes * 60) * 1000)
  const name = capitalize(input.name.trim()) || `Időzítő ${(await db.timers.count()) + 1}`
  const t: Timer = startT({
    id: crypto.randomUUID(), nid: 1 + Math.floor(Math.random() * (2 ** 31 - 2)), name, total: ms, left: ms, end: null, createdAt: stamp(),
    ...(input.from ? { from: input.from } : {}),
  }, now)
  await db.timers.put(t)
  await sync(t)
  return t
}

export async function updateTimer(db: AppDb, id: string, fn: (t: Timer) => Timer): Promise<void> {
  const old = await db.timers.get(id)
  if (!old) return
  const t = fn(old)
  await db.timers.put(t)
  await sync(t)
}

export async function deleteTimer(db: AppDb, id: string): Promise<void> {
  const t = await db.timers.get(id)
  if (!t) return
  await db.timers.delete(id)
  await notifier().cancel(t.nid)
}

/** Minden álló, nem lejárt időzítő indul. */
export async function startAll(db: AppDb, now: number): Promise<void> {
  for (const t of await db.timers.toArray()) if (!t.end && t.left > 0) await updateTimer(db, t.id, (x) => startT(x, now))
}
