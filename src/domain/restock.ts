import { round2 } from './format'

/** „Mindig legyen itthon”: ha a minimum alatt van, a hiányzó mennyiség, különben null. */
export function restockQty(qty: number, min: number | undefined): number | null {
  if (min === undefined || !(qty < min)) return null
  return round2(min - qty)
}
