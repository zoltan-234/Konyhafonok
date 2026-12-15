import { handleBack, onBack } from './back'

test('a legutóbb megnyitott kapja a vissza gombot, leiratkozás után a korábbi', () => {
  const a = vi.fn(), b = vi.fn()
  const offA = onBack(a)
  const offB = onBack(b)
  expect(handleBack()).toBe(true)
  expect(b).toHaveBeenCalledOnce(); expect(a).not.toHaveBeenCalled()
  offB()
  expect(handleBack()).toBe(true)
  expect(a).toHaveBeenCalledOnce()
  offA()
  expect(handleBack()).toBe(false)
})
