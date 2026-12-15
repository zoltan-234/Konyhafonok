import type { Unit } from './units'

export const TAGS = ['Hűtő', 'Fagyasztó', 'Kamra', 'Polc', 'Szekrény', 'Zöldség', 'Gyümölcs', 'Száraz', 'Tejtermék', 'Fűszer', 'Italok'] as const
export type Tag = typeof TAGS[number]

export function defaultUnitForTag(t: Tag): Unit | null {
  if (t === 'Fűszer') return 'tasak'
  if (t === 'Zöldség' || t === 'Gyümölcs') return 'db'
  return null
}
