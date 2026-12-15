import { restockQty } from './restock'

test('hiányzó mennyiség a minimumig', () => {
  expect(restockQty(5, 6)).toBe(1); expect(restockQty(6, 6)).toBeNull(); expect(restockQty(0.9, 1.2)).toBe(0.3); expect(restockQty(3, undefined)).toBeNull(); expect(restockQty(0, 2)).toBe(2)
})
