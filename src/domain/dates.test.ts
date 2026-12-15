import { daysUntil, expLabel, isIsoDate, isSoon, todayIso } from './dates'

test('mai nap helyi idő szerint', () => {
  expect(todayIso(new Date(2026, 11, 9, 0, 30))).toBe('2026-12-09')
  expect(todayIso(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05')
})
test('napok a lejáratig', () => {
  expect(daysUntil('2026-12-09', '2026-12-08')).toBe(1); expect(daysUntil('2026-12-08', '2026-12-08')).toBe(0); expect(daysUntil('2026-12-07', '2026-12-08')).toBe(-1)
  expect(daysUntil('2027-01-02', '2026-12-30')).toBe(3); expect(daysUntil('2027-03-29', '2027-03-27')).toBe(2)
})
test('feliratok és közelség', () => {
  expect(expLabel(-2)).toBe('lejárt'); expect(expLabel(0)).toBe('ma lejár'); expect(expLabel(1)).toBe('holnap lejár'); expect(expLabel(3)).toBe('3 nap múlva lejár')
  expect(isSoon(3, 3)).toBe(true); expect(isSoon(4, 3)).toBe(false); expect(isSoon(-5, 3)).toBe(true)
})
test('dátum ellenőrzése', () => {
  expect(isIsoDate('2026-12-15')).toBe(true); expect(isIsoDate('rossz')).toBe(false); expect(isIsoDate('2026-02-30')).toBe(false); expect(isIsoDate('2028-02-29')).toBe(true); expect(isIsoDate('')).toBe(false)
})
