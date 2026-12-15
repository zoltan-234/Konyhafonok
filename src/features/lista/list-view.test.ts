import type { ListItem, PantryItem } from '../../data/db'
import { afterBuyText, listSummary, withHeads } from './list-view'

const li = (name: string, dept: ListItem['dept'], done = false): ListItem => ({
  id: name, name, nameKey: name.toLowerCase(), qty: 1, unit: 'db', dept, place: 'Kamra', sources: [], done, createdAt: 0,
})
const home = (qty: number, unit: PantryItem['unit']): PantryItem => ({ id: 'h', name: 'Tej', nameKey: 'tej', qty, unit, tags: [], createdAt: 0, fav: false, kind: 'kaja' })

test('összesítő', () => {
  expect(listSummary([])).toBe('nincs mit venni')
  expect(listSummary([li('A', 'Zöldség'), li('B', 'Zöldség'), li('C', 'Hús', true)])).toBe('2 tétel van még hátra · 1 megvéve')
})

test('részlegfejlécek', () => {
  expect(withHeads([li('A', 'Zöldség'), li('B', 'Zöldség'), li('C', 'Hús')]).map((x) => x.head)).toEqual([true, false, true])
})

test('mi lesz itthon utána', () => {
  expect(afterBuyText(undefined, 2, 'l')).toEqual({ ok: true, text: 'Itthon még nincs ilyen → utána 2 l lesz' })
  expect(afterBuyText(home(1, 'l'), 2.5, 'l')).toEqual({ ok: true, text: 'Itthon most 1 l → utána 3,5 l lesz' })
  expect(afterBuyText(home(1, 'l'), 25, 'dl')).toEqual({ ok: true, text: 'Itthon most 1 l → utána 3,5 l lesz' })
  expect(afterBuyText(home(25, 'dkg'), 1, 'l')).toEqual({ ok: false, text: 'Itthon dkg-ban vezeted. Válaszd azt az egységet.' })
  expect(afterBuyText(home(25, 'dkg'), 1, 'db')).toEqual({ ok: true, text: 'Itthon dkg-ban vezeted; megkérdezem, hány dkg 1 db' })
  expect(afterBuyText(home(25, 'dkg'), 1, 'db', 250)).toEqual({ ok: true, text: 'Itthon most 25 dkg → utána 50 dkg lesz' })
  expect(afterBuyText(home(2, 'l'), 1, 'bögre')).toEqual({ ok: true, text: 'Itthon most 2 l → utána 2,25 l lesz' })
})
