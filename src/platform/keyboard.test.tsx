import { act, renderHook } from '@testing-library/react'
import { useKeyboardOpen } from './keyboard'

function resize(h: number) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: h })
  window.dispatchEvent(new Event('resize'))
}

test('nyitott billentyűzet: összement az ablak és mezőben áll a kurzor', () => {
  resize(800)
  const { result } = renderHook(() => useKeyboardOpen())
  expect(result.current).toBe(false)
  const inp = document.createElement('input'); document.body.append(inp)
  act(() => { inp.focus(); resize(450) })
  expect(result.current).toBe(true)
  act(() => { inp.blur(); resize(800) })
  expect(result.current).toBe(false)
  act(() => resize(450))
  expect(result.current).toBe(false)
  inp.remove(); resize(768)
})
