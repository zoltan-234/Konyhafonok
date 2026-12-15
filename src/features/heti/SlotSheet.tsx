import type { Meal, MenuSlot, PantryItem, Recipe } from '../../data/db'
import { LEFTOVER, MEAL_NAME } from '../../data/menu'
import { missingItems } from '../../domain/recipe-stock'
import type { Weights } from '../../domain/weights'
import { Sheet } from '../../ui/Sheet'

export const MEAL_COLOR: Record<Meal, string> = { r: '#F0C36A', e: 'var(--green)', v: '#C8693F' }
export const ADD = '+ Recept hozzáadása'
const big = { flex: 1, height: 50, border: 0, borderRadius: 16, font: '700 14px var(--font-body)' } as const

/** A nap ablaka (hónap nézetben): a bekapcsolt étkezések. */
export function DaySheet({ title, meals, slots, nameOf, onPick, onClose }: {
  title: string; meals: Meal[]; slots: Partial<Record<Meal, MenuSlot>>; nameOf(id: string): string; onPick(meal: Meal): void; onClose(): void
}) {
  return (
    <Sheet open title={title} onClose={onClose} footer={<button type="button" onClick={onClose} style={{ ...big, width: '100%', background: '#EFEBE1', color: 'var(--ink)' }}>Bezárás</button>}>
      {meals.map((m) => {
        const s = slots[m]
        return (
          <button
            key={m} type="button" onClick={() => onPick(m)}
            style={{ minHeight: 56, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', border: '1px solid var(--line)', borderRadius: 14, background: 'var(--card)', color: 'var(--ink)', font: '400 14px var(--font-body)', textAlign: 'left' }}
          >
            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 5, background: MEAL_COLOR[m] }} />
            <span style={{ fontSize: 12, color: 'var(--muted)', width: 56 }}>{MEAL_NAME[m]}</span>
            <span style={{ flex: 1, fontSize: 14.5, fontWeight: 600, color: s ? 'var(--ink)' : '#2F6B4F' }}>{s ? nameOf(s.recipeId) : ADD}</span>
          </button>
        )
      })}
    </Sheet>
  )
}

/** A fogás ablaka: receptválasztó a hiányzók számával, Maradék, törlés. */
export function SlotSheet({ title, current, recipes, pantry, weights, onPick, onClear, onClose }: {
  title: string; current?: string; recipes: Recipe[]; pantry: PantryItem[]; weights?: Weights
  onPick(recipeId: string): void; onClear(): void; onClose(): void
}) {
  const options = [
    ...recipes.map((r) => {
      const n = missingItems(r, r.servings, pantry, weights).length
      return { id: r.id, name: r.name, note: n ? `${n} dolog hiányzik` : 'minden megvan', bad: n > 0 }
    }),
    { id: LEFTOVER, name: 'Maradék', note: '', bad: false },
  ]
  return (
    <Sheet
      open title={title} onClose={onClose}
      footer={
        <div style={{ display: 'flex', gap: 10 }}>
          {current && <button type="button" onClick={onClear} style={{ ...big, background: '#FBEDE5', color: '#97481F' }}>Törlés innen</button>}
          <button type="button" onClick={onClose} style={{ ...big, background: '#EFEBE1', color: 'var(--ink)' }}>Mégse</button>
        </div>
      }
    >
      {options.map((o) => {
        const on = o.id === current
        return (
          <button
            key={o.id} type="button" aria-pressed={on} onClick={() => onPick(o.id)}
            style={{
              flexShrink: 0, minHeight: 50, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', border: `1.5px solid ${on ? 'var(--green)' : 'var(--line)'}`,
              borderRadius: 14, background: 'var(--card)', color: 'var(--ink)', font: '400 14px var(--font-body)', textAlign: 'left',
            }}
          >
            <span style={{ flex: 1, fontSize: 14.5, fontWeight: 600 }}>{o.name}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: o.bad ? '#97481F' : '#2F6B4F' }}>{o.note}</span>
          </button>
        )
      })}
    </Sheet>
  )
}
