import { renderHook } from '@testing-library/react'
import { useRinging } from './beep'

test('újranyitás után lejárt időzítő: az első érintés feloldja a hangot és sípol', () => {
  const made: number[] = []
  class FakeCtx {
    currentTime = 0; destination = {}
    constructor() { made.push(1) }
    resume() { return Promise.resolve() }
    createOscillator() { made.push(2); return { frequency: { value: 0 }, connect() {}, start() {}, stop() {} } }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} } }
  }
  vi.stubGlobal('AudioContext', FakeCtx)
  renderHook(() => useRinging(true))
  expect(made).toEqual([])
  document.dispatchEvent(new Event('pointerdown'))
  expect(made[0]).toBe(1)
  expect(made).toContain(2)
  vi.unstubAllGlobals()
})

test('kikapcsolt hangnál nem sípol', async () => {
  vi.resetModules()
  const { useRinging: fresh } = await import('./beep')
  const made: number[] = []
  vi.stubGlobal('AudioContext', class { constructor() { made.push(1) } resume() { return Promise.resolve() } })
  renderHook(() => fresh(true, false))
  document.dispatchEvent(new Event('pointerdown'))
  expect(made).toEqual([])
  vi.unstubAllGlobals()
})
