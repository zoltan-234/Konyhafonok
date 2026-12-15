import { addDays, DAY_NAMES, DAY_SHORT, monthDays, MONTH_NAMES, rangeLabel, weekdayIndex, weekStart } from './week'

test('a hét hétfőn kezdődik, a vasárnap a végén van', () => {
  expect(weekStart('2026-12-13')).toBe('2026-12-07')
  expect(weekStart('2026-12-07')).toBe('2026-12-07')
  expect(weekStart('2027-01-01')).toBe('2026-12-28')
  expect(weekdayIndex('2026-12-13')).toBe(6); expect(weekdayIndex('2026-12-07')).toBe(0)
})

test('napok, hónap, kiírás', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  expect(rangeLabel('2026-12-07')).toBe('dec. 7. – dec. 13.')
  expect(rangeLabel('2026-12-28')).toBe('dec. 28. – jan. 3.')
  expect(monthDays(2026, 1)).toHaveLength(28)
  expect(monthDays(2026, 11)[0]).toBe('2026-12-01'); expect(monthDays(2026, 11)).toHaveLength(31)
  expect(DAY_SHORT[6]).toBe('V'); expect(DAY_NAMES[0]).toBe('hétfő'); expect(MONTH_NAMES[11]).toBe('december')
})
