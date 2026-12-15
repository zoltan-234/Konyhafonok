import type { AppDb, Ingredient } from '../../data/db'
import { fmtNum } from '../../domain/format'
import { parseQtyText, pieceHint, RECIPE_UNITS } from '../../domain/recipe-text'
import type { Weights } from '../../domain/weights'
import { NameField } from '../../ui/NameField'
import { QtyField } from '../../ui/QtyField'
import { useWords } from '../../ui/useWords'
import { dashedBtn, delBtn } from './RecipeEditor'

/** u: '' = nincs mennyiség (ízlés szerint) */
export type Row = { key: string; name: string; q: string; u: string }

export const newRow = (): Row => ({ key: crypto.randomUUID(), name: '', q: '', u: 'db' })
export const toRows = (list: Ingredient[]): Row[] =>
  list.map((i) => ({ key: crypto.randomUUID(), name: i.name, q: i.qty === null ? '' : fmtNum(i.qty), u: i.qty === null ? '' : i.unit || 'db' }))
/** A sor mennyisége szövegként; ha a számhoz egységet is írtak („50 dkg”), az számít. */
export function qtyText(r: Row): string {
  const q = r.q.trim()
  if (!r.u || !q) return ''
  return parseQtyText(`${q} ${r.u}`) ? `${q} ${r.u}` : q
}

/** A hozzávalók szerkeszthető sorai, az új recepthez és a szerkesztéshez is. */
export function IngredientRows({ db, rows, onChange, weights }: { db: AppDb; rows: Row[]; onChange(rows: Row[]): void; weights: Weights }) {
  const dict = useWords(db)
  const setRow = (key: string, p: Partial<Row>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...p } : r)))
  return (
    <>
      {rows.map((x) => {
        const q = parseQtyText(qtyText(x))
        const hint = q ? pieceHint({ name: x.name, ...q }, weights) : ''
        return (
          <div key={x.key} style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <NameField label="Hozzávaló neve" placeholder="Hozzávaló" value={x.name} onChange={(name) => setRow(x.key, { name })} {...dict} />
              <QtyField qty={x.q} unit={x.u} units={RECIPE_UNITS} none="" onChange={(p) => setRow(x.key, { ...(p.qty !== undefined && { q: p.qty }), ...(p.unit !== undefined && { u: p.unit }) })} />
              <button type="button" aria-label="Hozzávaló törlése" onClick={() => onChange(rows.filter((y) => y.key !== x.key))} style={{ ...delBtn, width: 36, height: 44 }}>×</button>
            </div>
            {hint && <div style={{ fontSize: 11.5, color: 'var(--muted)', paddingLeft: 4 }}>{hint}</div>}
          </div>
        )
      })}
      <button type="button" onClick={() => onChange([...rows, newRow()])} style={dashedBtn}>+ Hozzávaló</button>
    </>
  )
}
