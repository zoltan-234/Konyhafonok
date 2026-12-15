import type { Timer } from '../data/db'
import { clock, floatInfo, pauseT, plusMinute, remaining, startT, stopT, summary, timerState } from './timer'

const mk = (name: string, min: number): Timer => ({ id: name, nid: 1, name, total: min * 60000, left: min * 60000, end: null, createdAt: 0 })
const krumpli = mk('Krumpli', 20), csirke = mk('Csirke', 45), rizs = mk('Rizs', 5)

test('indítás, szünet, folytatás', () => {
  const run = startT(krumpli, 0)
  expect(clock(remaining(run, 60000))).toBe('19:00')
  expect(timerState(run, 60000)).toBe('run')
  const p = pauseT(run, 60000)
  expect(timerState(p, 120000)).toBe('pause')
  expect(clock(remaining(p, 120000))).toBe('19:00')
  expect(clock(remaining(startT(p, 120000), 121000))).toBe('18:59')
  expect(timerState(krumpli, 0)).toBe('fresh')
})

test('lejárat, +1 perc, leállítás', () => {
  const run = startT(rizs, 0)
  expect(timerState(run, 301000)).toBe('ring')
  expect(remaining(run, 301000)).toBe(0)
  const more = plusMinute(run, 301000)
  expect(clock(remaining(more, 301000))).toBe('01:00')
  expect(timerState(more, 301000)).toBe('run')
  const stopped = stopT(startT(rizs, 0))
  expect(stopped).toMatchObject({ end: null, left: 300000 })
  expect(clock(remaining(stopped, 999999))).toBe('05:00')
})

test('+1 perc szünetelőn a hátralévőhöz ad', () => {
  const p = pauseT(startT(krumpli, 0), 60000)
  expect(remaining(plusMinute(p, 120000), 120000)).toBe(1200000)
  expect(plusMinute(krumpli, 0)).toMatchObject({ left: 1260000, total: 1260000 })
})

test('óra, perc kiírása', () => {
  expect(clock(5400000)).toBe('1:30:00')
  expect(clock(1200000)).toBe('20:00')
})

test('összegzés és lebegő ikon', () => {
  expect(summary([krumpli, csirke], 0)).toBe('egyik sem fut')
  expect(summary([startT(krumpli, 0), startT(csirke, 0)], 0)).toBe('2 fut egyszerre')
  expect(summary([startT(rizs, 0), startT(csirke, 0)], 301000)).toBe('Lejárt: Rizs')
  const step = { ...mk('Paprikás csirke, 3. lépés', 40) }
  expect(floatInfo([krumpli], 0).show).toBe(false)
  const r = startT(step, 0)
  expect(floatInfo([r], 0)).toMatchObject({ show: true, dash: 188.5, time: '40:00', count: 1, over: false })
  expect(floatInfo([r], 600000)).toMatchObject({ dash: 141.4, time: '30:00' })
  expect(floatInfo([r], 0).aria).toBe('Paprikás csirke, 3. lépés, 40:00 van hátra, időzítők megnyitása')
  const five = startT(mk('Paprikás csirke, 4. lépés', 5), 600000)
  expect(floatInfo([r, five], 660000)).toMatchObject({ time: '04:00', count: 2 })
  expect(floatInfo([r], 2400000)).toMatchObject({ over: true, time: 'Kész', dash: 0, aria: 'Paprikás csirke, 3. lépés lejárt, időzítők megnyitása' })
  expect(floatInfo([startT(mk('Bab', 90), 0)], 0).time).toBe('90 p')
})
