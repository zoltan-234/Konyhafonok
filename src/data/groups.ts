import { normalize } from '../domain/format'
import { TAGS } from '../domain/tags'
import type { AppDb, Group } from './db'

const BUILT_IN = ['Mind', 'Kedvencek', '★ Kedvencek', 'Lejárat szerint', ...TAGS].map(normalize)

export async function listGroups(db: AppDb): Promise<Group[]> {
  return db.groups.toArray()
}

export async function saveGroup(
  db: AppDb,
  g: { id?: string; name: string; itemIds: string[] },
): Promise<{ ok: true; group: Group } | { ok: false; error: 'noName' | 'taken' | 'noItems' }> {
  const name = g.name.trim().replace(/\s+/g, ' ')
  if (!name) return { ok: false, error: 'noName' }
  return db.transaction('rw', db.groups, async () => {
    const key = normalize(name)
    const others = (await db.groups.toArray()).filter((x) => x.id !== g.id)
    if (BUILT_IN.includes(key) || others.some((x) => normalize(x.name) === key)) return { ok: false as const, error: 'taken' as const }
    if (!g.itemIds.length) return { ok: false as const, error: 'noItems' as const }
    const group: Group = { id: g.id ?? crypto.randomUUID(), name, itemIds: [...new Set(g.itemIds)] }
    await db.groups.put(group)
    return { ok: true as const, group }
  })
}

export async function deleteGroup(db: AppDb, id: string): Promise<Group> {
  return db.transaction('rw', db.groups, async () => {
    const g = await db.groups.get(id)
    if (!g) throw new Error('nincs ilyen csoport')
    await db.groups.delete(id)
    return g
  })
}

export async function restoreGroup(db: AppDb, g: Group): Promise<void> {
  await db.groups.put(g)
}

export async function toggleInGroup(db: AppDb, groupId: string, itemId: string): Promise<Group> {
  return db.transaction('rw', db.groups, async () => {
    const g = await db.groups.get(groupId)
    if (!g) throw new Error('nincs ilyen csoport')
    const itemIds = g.itemIds.includes(itemId) ? g.itemIds.filter((x) => x !== itemId) : [...g.itemIds, itemId]
    const next = { ...g, itemIds }
    await db.groups.put(next)
    return next
  })
}
