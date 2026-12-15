import { timerState } from '../domain/timer'
import { setNotifier, type Notifier } from '../platform/alarm'
import { openDb, type AppDb } from './db'
import { addTimer, deleteTimer, listTimers, startAll, updateTimer } from './timers'
import { pauseT, startT } from '../domain/timer'

let d: AppDb
let calls: string[]
const fake: Notifier = {
  schedule: async (nid, at, title) => { calls.push(`s ${nid} ${at} ${title}`) },
  cancel: async (nid) => { calls.push(`c ${nid}`) },
}
beforeEach(() => { d = openDb('t-' + crypto.randomUUID()); calls = []; setNotifier(fake) })
afterEach(() => d.close())

test('felvétel: indulva, név, értesítés', async () => {
  const t = await addTimer(d, { name: 'rizs', minutes: 5 }, 1000)
  expect(t).toMatchObject({ name: 'Rizs', total: 300000, left: 300000, end: 301000 })
  expect(t.nid).toBeGreaterThan(0); expect(t.nid).toBeLessThan(2 ** 31)
  expect(calls).toEqual([`s ${t.nid} 301000 Lejárt: Rizs`])
  const u = await addTimer(d, { name: ' ', minutes: 1 }, 2000)
  expect(u.name).toBe('Időzítő 2')
  expect((await listTimers(d)).map((x) => x.name)).toEqual(['Időzítő 2', 'Rizs'])
})

test('szünet és törlés: az értesítés lekerül', async () => {
  const t = await addTimer(d, { name: 'Bab', minutes: 90 }, 0)
  calls = []
  await updateTimer(d, t.id, (x) => pauseT(x, 60000))
  expect(calls).toEqual([`c ${t.nid}`])
  await updateTimer(d, t.id, (x) => startT(x, 120000))
  expect(calls[1]).toBe(`s ${t.nid} ${120000 + 5340000} Lejárt: Bab`)
  await deleteTimer(d, t.id)
  expect(calls[2]).toBe(`c ${t.nid}`)
  expect(await listTimers(d)).toEqual([])
})

test('újraolvasás később: lejárt', async () => {
  await addTimer(d, { name: 'Rizs', minutes: 5 }, 0)
  const [t] = await listTimers(d)
  expect(timerState(t, 400000)).toBe('ring')
})

test('mind indul: csak az állók', async () => {
  const a = await addTimer(d, { name: 'A', minutes: 10 }, 0)
  await updateTimer(d, a.id, (x) => pauseT(x, 60000))
  const b = await addTimer(d, { name: 'B', minutes: 5 }, 0)
  await startAll(d, 100000)
  const all = await listTimers(d)
  expect(all.find((x) => x.id === a.id)!.end).toBe(100000 + 540000)
  expect(all.find((x) => x.id === b.id)!.end).toBe(300000)
})
