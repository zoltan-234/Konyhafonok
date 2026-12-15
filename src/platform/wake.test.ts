import { renderHook } from '@testing-library/react'
import { useWakeLock } from './wake'

afterEach(() => { delete (navigator as { wakeLock?: unknown }).wakeLock })

test('amíg aktív, ébren tart; utána elengedi', async () => {
  const release = vi.fn(async () => {})
  const request = vi.fn(async () => ({ release }))
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  const { rerender } = renderHook(({ a }) => useWakeLock(a), { initialProps: { a: true } })
  expect(request).toHaveBeenCalledWith('screen')
  expect(request).toHaveBeenCalledTimes(1)
  await Promise.resolve(); await Promise.resolve()
  rerender({ a: false })
  await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1))
})

test('API nélkül nem dob', () => {
  expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
})
