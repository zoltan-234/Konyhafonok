import type { Timer } from '../data/db'

export const USUAL: Record<string, number> = { Krumpli: 20, Csirke: 45, Tészta: 10, Rizs: 18, Tojás: 10, Sütemény: 35 }
export const QUICK_MINS = ['5', '10', '15', '20', '30', '45']
/** a lebegő ikon körének hossza */
export const RING = 188.5

export const remaining = (t: Timer, now: number): number => (t.end ? Math.max(0, t.end - now) : t.left)

export function timerState(t: Timer, now: number): 'ring' | 'run' | 'pause' | 'fresh' {
  if (t.end) return t.end <= now ? 'ring' : 'run'
  return t.left === t.total ? 'fresh' : 'pause'
}

export const startT = (t: Timer, now: number): Timer => (t.end ? t : { ...t, end: now + t.left })
export const pauseT = (t: Timer, now: number): Timer => (t.end ? { ...t, end: null, left: Math.max(1000, t.end - now) } : t)
export const stopT = (t: Timer): Timer => ({ ...t, end: null, left: t.total })

/** +1 perc: futónál (lejártnál is) a mostani időtől, állónál a hátralévőhöz. */
export function plusMinute(t: Timer, now: number): Timer {
  if (t.end) {
    const end = Math.max(t.end, now) + 60000
    return { ...t, end, total: Math.max(t.total, end - now) }
  }
  const left = t.left + 60000
  return { ...t, left, total: t.left === t.total ? left : Math.max(t.total, left) }
}

export function clock(ms: number): string {
  const x = Math.ceil(ms / 1000), h = Math.floor(x / 3600), p = (n: number) => String(n).padStart(2, '0')
  return (h ? h + ':' : '') + p(Math.floor((x % 3600) / 60)) + ':' + p(x % 60)
}

export function summary(ts: Timer[], now: number): string {
  const ringing = ts.filter((t) => timerState(t, now) === 'ring')
  if (ringing.length) return 'Lejárt: ' + ringing.map((t) => t.name).join(', ')
  const running = ts.filter((t) => timerState(t, now) === 'run').length
  return running ? `${running} fut egyszerre` : 'egyik sem fut'
}

/** A lebegő ikon: a leghamarabb lejáró futó (vagy lejárt) időzítő. */
export function floatInfo(ts: Timer[], now: number) {
  const live = ts.filter((t) => t.end).sort((a, b) => a.end! - b.end!)
  const first = live[0]
  if (!first) return { show: false, over: false, dash: RING, time: '', count: 0, aria: 'Időzítők', first: undefined }
  const left = remaining(first, now), over = left <= 0
  return {
    show: true, over, count: live.length, first,
    dash: Math.round(((RING * left) / first.total) * 10) / 10,
    time: over ? 'Kész' : left >= 3600000 ? `${Math.ceil(left / 60000)} p` : clock(left),
    aria: over ? `${first.name} lejárt, időzítők megnyitása` : `${first.name}, ${clock(left)} van hátra, időzítők megnyitása`,
  }
}
