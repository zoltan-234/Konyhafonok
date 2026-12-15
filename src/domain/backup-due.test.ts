import { backupDue, nextBackupText } from './backup-due'

const done = (createdAt: string) => ({ auto: true, uri: 'u', last: { createdAt, bytes: 1 } })

test('esedékes: be van kapcsolva, van hely, ebben a hónapban még nem volt', () => {
  expect(backupDue(done('2026-11-30'), '2026-12-01')).toBe(true)
  expect(backupDue(done('2026-11-30'), '2026-11-30')).toBe(false)
  expect(backupDue({ auto: true, uri: 'u' }, '2026-12-01')).toBe(true)
  expect(backupDue({ ...done('2026-11-30'), auto: false }, '2026-12-01')).toBe(false)
  expect(backupDue({ auto: true }, '2026-12-01')).toBe(false)
})

test('a következő mentés szövege', () => {
  expect(nextBackupText({ auto: false, uri: 'u' }, '2026-12-14')).toBe('nincs beállítva')
  expect(nextBackupText({ auto: true }, '2026-12-14')).toBe('nincs beállítva')
  expect(nextBackupText(done('2026-12-02'), '2026-12-14')).toBe('jan. 1. után')
  expect(nextBackupText(done('2026-11-02'), '2026-12-14')).toBe('a következő megnyitáskor')
})
