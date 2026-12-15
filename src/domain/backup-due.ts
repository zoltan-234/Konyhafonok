import type { BackupSetting } from '../data/settings'
import { fmtShortDate } from './format'

/** Kell-e most havi mentés: be van kapcsolva, van hely, és ebben a hónapban még nem volt. */
export const backupDue = (s: BackupSetting, today: string): boolean =>
  s.auto && !!s.uri && s.last?.createdAt.slice(0, 7) !== today.slice(0, 7)

export function nextBackupText(s: BackupSetting, today: string): string {
  if (!s.auto || !s.uri) return 'nincs beállítva'
  if (backupDue(s, today)) return 'a következő megnyitáskor'
  const [y, m] = today.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return `${fmtShortDate(next)} után`
}
