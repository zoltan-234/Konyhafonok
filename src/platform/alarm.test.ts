import { Capacitor } from '@capacitor/core'
import { alarmPermission } from './alarm'

const state = vi.hoisted(() => ({ notify: true, exact: true, full: true, fail: false }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: vi.fn(() => true) },
  registerPlugin: () => ({
    askNotify: async () => { if (state.fail) throw new Error('nincs'); return { ok: state.notify } },
    exactOk: async () => ({ ok: state.exact }),
    fullScreenOk: async () => ({ ok: state.full }),
  }),
}))
beforeEach(() => { Object.assign(state, { notify: true, exact: true, full: true, fail: false }) })

test('riasztás engedélye: a legfontosabb hiányzót mondja', async () => {
  expect(await alarmPermission()).toBe('ok')
  state.full = false
  expect(await alarmPermission()).toBe('noFullScreen')
  state.exact = false
  expect(await alarmPermission()).toBe('inexact')
  state.notify = false
  expect(await alarmPermission()).toBe('noNotify')
})

test('natív hibánál nincs értesítés, böngészőben nem kér semmit', async () => {
  state.fail = true
  expect(await alarmPermission()).toBe('noNotify')
  vi.mocked(Capacitor.isNativePlatform).mockReturnValueOnce(false)
  expect(await alarmPermission()).toBe('ok')
})
