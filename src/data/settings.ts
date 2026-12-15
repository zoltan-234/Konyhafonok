import { DEPTS, type Dept } from '../domain/depts'
import type { BackupInfo } from './backup'
import type { AppDb, Meal } from './db'

export type SettingKey = 'shopOrder' | 'expDays' | 'servings' | 'meals' | 'beep' | 'wake' | 'backup' | 'words'
export const DEFAULT_EXP_DAYS = 3
export const DEFAULT_SERVINGS = 4
export const DEFAULT_MEALS: Meal[] = ['e', 'v']
/** a 'backup' beállítás: havi mentés be/ki, a kiválasztott mentésfájl, az utolsó mentés és az utolsó hiba */
export type BackupSetting = { auto: boolean; uri?: string; name?: string; last?: BackupInfo; error?: string }
export const DEFAULT_BACKUP: BackupSetting = { auto: true }

export async function getSetting<T>(db: AppDb, key: SettingKey, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return row === undefined ? fallback : (row.value as T)
}

export async function setSetting(db: AppDb, key: SettingKey, value: unknown): Promise<void> {
  await db.settings.put({ key, value })
}

/** A mentett bolti sorrend; ismeretlen részleg kiesik, a kimaradt a végére kerül. */
export async function getShopOrder(db: AppDb): Promise<Dept[]> {
  const saved = await getSetting<string[]>(db, 'shopOrder', [])
  const known = saved.filter((d): d is Dept => (DEPTS as readonly string[]).includes(d))
  return [...new Set([...known, ...DEPTS])]
}
