import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { openDb, type AppDb } from '../../data/db'
import { setNotifier } from '../../platform/alarm'
import { IdozitoScreen } from './IdozitoScreen'

const perm = vi.hoisted(() => ({ next: Promise.resolve('ok' as 'ok' | 'noNotify' | 'inexact' | 'noFullScreen'), open: vi.fn(async () => {}), full: vi.fn(async () => {}) }))
vi.mock('../../platform/alarm', async (orig) => ({
  ...(await orig<typeof import('../../platform/alarm')>()),
  alarmPermission: () => perm.next,
  openExactAlarm: perm.open,
  openFullScreen: perm.full,
}))

let d: AppDb
let calls: string[]
beforeEach(() => {
  d = openDb('t-' + crypto.randomUUID()); calls = []; perm.open.mockClear(); perm.full.mockClear()
  setNotifier({ schedule: async (_n, at) => { calls.push(`s ${at}`) }, cancel: async () => { calls.push('c') } })
})
afterEach(() => d.close())

test('előbb az engedély, utána az ütemezés, a kattintás idejével', async () => {
  let now = 1e12
  let answer!: (p: 'inexact') => void
  perm.next = new Promise((res) => { answer = res })
  const user = userEvent.setup()
  render(<IdozitoScreen db={d} getNow={() => now} onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Új időzítő' })); await user.click(screen.getByRole('button', { name: 'Indítás' }))
  now += 5000
  await new Promise((r) => setTimeout(r, 50))
  expect(calls).toEqual([])
  answer('inexact')
  await waitFor(() => expect(calls).toEqual([`s ${1e12 + 600000}`]))
  expect(await screen.findByText('A háttérben az értesítés pár percet késhet.')).toBeVisible()
  perm.next = Promise.resolve('ok')
  await user.click(screen.getByRole('button', { name: 'Engedélyezem' }))
  expect(perm.open).toHaveBeenCalledTimes(1)
  await waitFor(() => expect(screen.queryByText('A háttérben az értesítés pár percet késhet.')).toBeNull())
})

test('dupla koppintásra csak egy időzítő indul', async () => {
  let answer!: (p: 'ok') => void
  perm.next = new Promise((res) => { answer = res })
  const user = userEvent.setup()
  render(<IdozitoScreen db={d} getNow={() => 1e12} onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Új időzítő' }))
  const b = screen.getByRole('button', { name: 'Indítás' })
  await user.click(b); await user.click(b)
  answer('ok')
  await waitFor(() => expect(calls.length).toBeGreaterThan(0))
  await new Promise((r) => setTimeout(r, 50))
  expect(await d.timers.count()).toBe(1)
})

test('teljes képernyős engedély nélkül szól, és felajánlja a beállítást', async () => {
  perm.next = Promise.resolve('noFullScreen')
  const user = userEvent.setup()
  render(<IdozitoScreen db={d} getNow={() => 1e12} onBack={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Új időzítő' })); await user.click(screen.getByRole('button', { name: 'Indítás' }))
  expect(await screen.findByText('Zárolt képernyőn csak értesítés jön, nem teljes lap.')).toBeVisible()
  perm.next = Promise.resolve('ok')
  await user.click(screen.getByRole('button', { name: 'Engedélyezem' }))
  expect(perm.full).toHaveBeenCalledTimes(1)
  expect(perm.open).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.queryByText('Zárolt képernyőn csak értesítés jön, nem teljes lap.')).toBeNull())
})
