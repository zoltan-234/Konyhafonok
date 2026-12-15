import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { ITEM, Wheel } from './Wheel'

function Box({ start = 0, onChange = (_: number) => {} }) {
  const [v, setV] = useState(start)
  return <Wheel label="Perc" max={60} value={v} onChange={(x) => { setV(x); onChange(x) }} />
}

test('nyilakkal léptet és körbeforog', () => {
  render(<Box start={59} />)
  const w = screen.getByRole('spinbutton', { name: 'Perc' })
  expect(w).toHaveAttribute('aria-valuenow', '59')
  fireEvent.keyDown(w, { key: 'ArrowUp' })
  expect(w).toHaveAttribute('aria-valuenow', '0')
  fireEvent.keyDown(w, { key: 'ArrowDown' })
  expect(w).toHaveAttribute('aria-valuenow', '59')
  expect(w).toHaveAttribute('aria-valuemax', '59')
})

test('az érték szerint áll, kétjegyű számokkal', () => {
  render(<Box start={7} />)
  const w = screen.getByRole('spinbutton', { name: 'Perc' })
  expect(w.scrollTop).toBe((3 * 60 + 7) * ITEM)
  expect(w).toHaveTextContent('07')
})

test('görgetés közben azonnal a középen álló szám az érték; a végén egész számsort ugrik vissza', () => {
  vi.useFakeTimers()
  const seen: number[] = []
  render(<Box onChange={(x) => seen.push(x)} />)
  const w = screen.getByRole('spinbutton', { name: 'Perc' })
  // félúton két sor között (ujj alatt): a helyzet nem ugrik
  w.scrollTop = (5 * 60 + 42) * ITEM + 10
  fireEvent.scroll(w)
  expect(seen).toEqual([42])
  expect(w.scrollTop).toBe((5 * 60 + 42) * ITEM + 10)
  act(() => { vi.advanceTimersByTime(150) })
  expect(w.scrollTop).toBe((3 * 60 + 42) * ITEM + 10)
  expect(seen).toEqual([42])
  vi.useRealTimers()
})

test('görgetés közben egy késve érkező, közbülső érték nem rántja vissza (a lendület megmarad)', () => {
  vi.useFakeTimers()
  function Late() {
    const [v, setV] = useState(0)
    const n = useRef(0)
    return <Wheel label="Perc" max={60} value={v} onChange={(x) => { setTimeout(() => setV(x), 5 * n.current++) }} />
  }
  render(<Late />)
  const w = screen.getByRole('spinbutton', { name: 'Perc' })
  w.scrollTop = (3 * 60 + 2) * ITEM; fireEvent.scroll(w)
  w.scrollTop = (3 * 60 + 5) * ITEM; fireEvent.scroll(w)
  act(() => { vi.advanceTimersByTime(1) })
  expect(w.scrollTop).toBe((3 * 60 + 5) * ITEM)
  act(() => { vi.advanceTimersByTime(200) })
  expect(w.scrollTop).toBe((3 * 60 + 5) * ITEM)
  expect(w).toHaveAttribute('aria-valuenow', '5')
  vi.useRealTimers()
})
