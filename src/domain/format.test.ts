import { capitalize, fmtNum, fmtShortDate, normalize, parseNum, round2 } from './format'

test('fmtNum és round2', () => {
  expect(fmtNum(1.5)).toBe('1,5'); expect(fmtNum(2)).toBe('2'); expect(fmtNum(1 / 3)).toBe('0,33'); expect(fmtNum(round2(1.2 - 0.1 * 12))).toBe('0')
  expect(round2(-0.000001)).toBe(0); expect(Object.is(round2(-0.000001), -0)).toBe(false)
  expect(fmtNum(1.005 * 1000)).toBe('1005')
  expect(fmtNum(1234.5)).toBe('1234,5')
})

test('parseNum', () => {
  expect(parseNum('0,5')).toBe(0.5); expect(parseNum(' 2 ')).toBe(2); expect(parseNum('1.25')).toBe(1.25)
  expect(parseNum('')).toBeNull(); expect(parseNum('abc')).toBeNull(); expect(parseNum('-3')).toBeNull(); expect(parseNum('((')).toBeNull()
  expect(parseNum('Infinity')).toBeNull(); expect(parseNum('1e3')).toBeNull(); expect(parseNum('2abc')).toBeNull(); expect(parseNum('1,2,3')).toBeNull()
})

test('fmtShortDate', () => {
  expect(fmtShortDate('2026-12-08')).toBe('dec. 8.'); expect(fmtShortDate('2027-01-30')).toBe('jan. 30.')
  expect(fmtShortDate('2027-09-01')).toBe('szept. 1.')
})

test('normalize és capitalize', () => {
  expect(normalize('  TOJÁS ')).toBe('tojas'); expect(normalize('Őszibarack')).toBe('oszibarack')
  expect(capitalize(' vaj')).toBe('Vaj'); expect(capitalize('őszibarack')).toBe('Őszibarack'); expect(capitalize('')).toBe('')
})
