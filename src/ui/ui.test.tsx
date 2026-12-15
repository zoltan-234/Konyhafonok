import { act, createEvent, fireEvent, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Chip } from './Chip'
import { Sheet } from './Sheet'
import { Toast, useToast } from './Toast'
import { Stepper } from './Stepper'

test('Chip jelzi, hogy be van kapcsolva', () => {
  render(<Chip label="Hűtő" on onClick={() => {}} />)
  expect(screen.getByRole('button', { name: 'Hűtő' })).toHaveAttribute('aria-pressed', 'true')
})

test('Sheet bezárul a háttérre koppintva', async () => {
  const close = vi.fn()
  render(<Sheet open title="Mi van itthon?" onClose={close}>x</Sheet>)
  await userEvent.click(screen.getByTestId('sheet-dim'))
  expect(close).toHaveBeenCalledOnce()
  expect(screen.getByRole('dialog', { name: 'Mi van itthon?' })).toBeVisible()
})

test('Sheet zárva nem látszik', () => {
  render(<Sheet open={false} title="X" onClose={() => {}}>x</Sheet>)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('Toast 3,5 mp után eltűnik, új üzenet újraindítja', () => {
  vi.useFakeTimers()
  try {
    const { result } = renderHook(() => useToast())
    act(() => result.current.say('A'))
    act(() => { vi.advanceTimersByTime(3000) })
    act(() => result.current.say('B'))
    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current.toast.text).toBe('B')
    act(() => { vi.advanceTimersByTime(600) })
    expect(result.current.toast.text).toBe('')
  } finally {
    vi.useRealTimers()
  }
})

test('Toast üzenetként jelenik meg, üresen nem', () => {
  const { rerender } = render(<Toast toast={{ text: 'Tej felvéve' }} />)
  expect(screen.getByRole('status')).toHaveTextContent('Tej felvéve')
  rerender(<Toast toast={{ text: '' }} />)
  expect(screen.queryByRole('status')).toBeNull()
})

test('visszavonás gomb', async () => {
  const run = vi.fn()
  function T() {
    const { toast, say } = useToast()
    return <><button onClick={() => say('Tej törölve a listáról', { label: 'Visszavonás', run })}>x</button><Toast toast={toast} /></>
  }
  render(<T />)
  await userEvent.click(screen.getByText('x'))
  expect(screen.getByRole('status')).toHaveTextContent('Tej törölve a listáról')
  await userEvent.click(screen.getByRole('button', { name: 'Visszavonás' }))
  expect(run).toHaveBeenCalledOnce()
  expect(screen.queryByRole('status')).toBeNull()
})

test('művelettel 5 mp-ig látszik', () => {
  vi.useFakeTimers()
  try {
    const { result } = renderHook(() => useToast())
    act(() => result.current.say('A', { label: 'Visszavonás', run: () => {} }))
    act(() => { vi.advanceTimersByTime(4000) })
    expect(result.current.toast.text).toBe('A')
    act(() => { vi.advanceTimersByTime(1100) })
    expect(result.current.toast.text).toBe('')
  } finally {
    vi.useRealTimers()
  }
})

test('Stepper gombjai a megadott feliratot kapják', async () => {
  const dec = vi.fn(), inc = vi.fn()
  render(<Stepper value="2 db" onDec={dec} onInc={inc} decLabel="Kevesebb" incLabel="Több" />)
  await userEvent.click(screen.getByRole('button', { name: 'Kevesebb' }))
  await userEvent.click(screen.getByRole('button', { name: 'Több' }))
  expect(dec).toHaveBeenCalledOnce()
  expect(inc).toHaveBeenCalledOnce()
  expect(screen.getByText('2 db')).toBeVisible()
})

test('Sheet a fejrész lehúzására bezárul', () => {
  const close = vi.fn()
  render(<Sheet open title="X" onClose={close}>x</Sheet>)
  const g = screen.getByTestId('sheet-grab')
  fireEvent.pointerDown(g, { clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(g, { clientY: 200, pointerId: 1 })
  fireEvent.pointerUp(g, { clientY: 200, pointerId: 1 })
  expect(close).toHaveBeenCalledOnce()
})

test('Sheet kis húzásra nem zárul', () => {
  const close = vi.fn()
  render(<Sheet open title="X" onClose={close}>x</Sheet>)
  const g = screen.getByTestId('sheet-grab')
  fireEvent.pointerDown(g, { clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(g, { clientY: 140, pointerId: 1 })
  fireEvent.pointerUp(g, { clientY: 140, pointerId: 1 })
  expect(close).not.toHaveBeenCalled()
})

test('Sheet húzáskor az ujjal mozog, elengedve visszaáll; a lassú rövid húzás nem zár', () => {
  const close = vi.fn()
  render(<Sheet open title="X" onClose={close}>x</Sheet>)
  const g = screen.getByTestId('sheet-grab'), box = screen.getByRole('dialog')
  const at = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientY: number, ms: number) => {
    const e = createEvent[type](g, { clientY, pointerId: 1 })
    Object.defineProperty(e, 'timeStamp', { value: ms })
    fireEvent(g, e)
  }
  at('pointerDown', 100, 1000); at('pointerMove', 130, 1100); at('pointerMove', 160, 1300)
  // a nyitó animáció rögzítené a helyét: húzáskor ki kell kapcsolni
  expect(box.style).toMatchObject({ transform: 'translateY(60px)', animation: 'none' })
  at('pointerUp', 160, 1310)
  expect(close).not.toHaveBeenCalled()
  expect(box.style.transform).toBe('')
  // pöccintés: ugyanennyi, de gyorsan
  at('pointerDown', 100, 2000); at('pointerMove', 130, 2020); at('pointerMove', 160, 2040); at('pointerUp', 160, 2045)
  expect(close).toHaveBeenCalledOnce()
})

test('Sheet tartalmának húzása nem zár', () => {
  const close = vi.fn()
  render(<Sheet open title="X" onClose={close}><div>tartalom</div></Sheet>)
  const c = screen.getByText('tartalom')
  fireEvent.pointerDown(c, { clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(c, { clientY: 300, pointerId: 1 })
  fireEvent.pointerUp(c, { clientY: 300, pointerId: 1 })
  expect(close).not.toHaveBeenCalled()
})
