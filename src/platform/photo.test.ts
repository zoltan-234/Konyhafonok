import { fitSize } from './photo'

test('fitSize', () => {
  expect(fitSize(4000, 3000)).toEqual({ w: 1600, h: 1200 })
  expect(fitSize(3000, 4000)).toEqual({ w: 1200, h: 1600 })
  expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 })
  expect(fitSize(4001, 3001)).toEqual({ w: 1600, h: 1200 })
})
