import { minutesOf } from '../features/receptek/RecipeEditor'
import { stepTimes } from './times'

test('idők a lépés szövegében', () => {
  expect(stepTimes('180 fokon 30 percig sütjük')).toEqual([30])
  expect(stepTimes('főzd 30-40 percig')).toEqual([30])
  expect(stepTimes('másfél órát főzzük, majd 10 perc pihentetés')).toEqual([90, 10])
  expect(stepTimes('1,5 óra, aztán fél órát hűtjük')).toEqual([90, 30])
  expect(stepTimes('2 tojás, 4 adag')).toEqual([])
  expect(stepTimes('félórát')).toEqual([30])
  expect(stepTimes('Pihentesd 2 órán át')).toEqual([120])
})

test('az időmező szöveggel is', () => {
  expect(minutesOf('45')).toBe(45)
  expect(minutesOf('45 perc')).toBe(45)
  expect(minutesOf('1 óra')).toBe(60)
  expect(minutesOf('másfél óra')).toBe(90)
  expect(minutesOf('')).toBeNull()
  expect(minutesOf('sok')).toBeNull()
})
