import { useState } from 'react'
import type { ListItem, PantryItem } from '../../data/db'
import { isIsoDate } from '../../domain/dates'
import { DEPTS, type Dept } from '../../domain/depts'
import { fmtNum, round2 } from '../../domain/format'
import type { Tag } from '../../domain/tags'
import { canConvert, convert, stepFor, type Unit } from '../../domain/units'
import { Chip } from '../../ui/Chip'
import { Sheet } from '../../ui/Sheet'
import { afterBuyText } from './list-view'

export type BuyInput = { qty: number; unit: Unit; place: Tag; exp?: string; dept: Dept }

const UNITS: Unit[] = ['db', 'g', 'dkg', 'kg', 'ml', 'dl', 'l', 'csomag', 'tasak']
const PLACES: Tag[] = ['Hűtő', 'Fagyasztó', 'Kamra', 'Polc', 'Szekrény', 'Italok']
const label = { fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 } as const
const wrap = { display: 'flex', gap: 6, flexWrap: 'wrap' } as const
const sq = { width: 50, height: 50, border: 0, borderRadius: 14, font: '600 22px sans-serif' } as const

type Props = {
  item: ListItem; home: PantryItem | undefined; expDays: number
  /** a tétel darabsúlya, ha van */
  gPerDb?: number
  onBuy(x: BuyInput): void; onKeep(x: BuyInput): void; onDelete(): void; onClose(): void
}

export function BuySheet({ item, home, expDays, gPerDb, onBuy, onKeep, onDelete, onClose }: Props) {
  const [qty, setQty] = useState(item.qty)
  const [unit, setUnit] = useState<Unit>(item.unit)
  const [place, setPlace] = useState<Tag>(item.place)
  const [exp, setExp] = useState('')
  const [dept, setDept] = useState<Dept>(item.dept)
  const step = stepFor(unit)
  const info = afterBuyText(home, qty, unit, gPerDb)
  const valid = isIsoDate(exp)
  const pick = (u: Unit) => {
    setQty(canConvert(unit, u) ? convert(qty, unit, u) : stepFor(u))
    setUnit(u)
  }
  const input = (): BuyInput => ({ qty, unit, place, dept, exp: valid ? exp : undefined })
  return (
    <Sheet
      open title={`${item.name} – megvettem`} sub={`A listán: ${fmtNum(item.qty)} ${item.unit}`} onClose={onClose}
      footer={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button type="button" onClick={() => onBuy(input())} style={{ height: 54, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 15px var(--font-body)' }}>Megvettem → Itthonra</button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => onKeep(input())} style={{ flex: 1, height: 44, border: 0, borderRadius: 14, background: 'var(--sand)', color: 'var(--ink)', font: '700 13px var(--font-body)' }}>Csak a mennyiséget írom át</button>
            <button type="button" onClick={onDelete} style={{ height: 44, padding: '0 16px', border: 0, borderRadius: 14, background: '#FBEDE5', color: '#97481F', font: '700 13px var(--font-body)' }}>Törlés</button>
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" aria-label="Kevesebb" onClick={() => setQty((q) => Math.max(step, round2(q - step)))} style={{ ...sq, background: 'var(--sand)', color: 'var(--ink)' }}>−</button>
        <div style={{ flex: 1, height: 50, border: '2px solid var(--green)', borderRadius: 14, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700 }}>
          <span>{fmtNum(qty)}</span><span style={{ fontSize: 16, color: 'var(--muted)', marginLeft: 6 }}>{unit}</span>
        </div>
        <button type="button" aria-label="Több" onClick={() => setQty((q) => round2(q + step))} style={{ ...sq, background: 'var(--green)', color: 'var(--bg)' }}>+</button>
      </div>
      <div>
        <div style={label}>Mértékegység</div>
        <div style={wrap}>{UNITS.map((u) => <Chip key={u} label={u} on={u === unit} onClick={() => pick(u)} />)}</div>
      </div>
      <div>
        <div style={label}>Részleg</div>
        <div role="group" aria-label="Részleg" style={wrap}>{DEPTS.map((d) => <Chip key={d} label={d} on={d === dept} onClick={() => setDept(d)} />)}</div>
      </div>
      <div>
        <div style={label}>Hova kerüljön?</div>
        <div role="group" aria-label="Hova kerüljön?" style={wrap}>{(PLACES.includes(item.place) ? PLACES : [item.place, ...PLACES]).map((p) => <Chip key={p} label={p} on={p === place} onClick={() => setPlace(p)} />)}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <label htmlFor="lejar" style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>Lejár</label>
        <input id="lejar" className="inp" type="date" aria-label="Lejárati dátum" value={exp} onChange={(e) => setExp(e.target.value)} style={{ flex: 1, minWidth: 0, height: 44 }} />
        <span style={{ fontSize: 11.5, color: 'var(--muted)', width: 92, lineHeight: 1.3 }}>{valid ? `előtte ${expDays} nappal szólok` : 'nem kötelező, üresen nem figyeli'}</span>
      </div>
      <div style={{ padding: '12px 14px', borderRadius: 14, background: info.ok ? '#E6EEE8' : '#FFF1DC', color: info.ok ? '#1B3A2D' : '#7A4E12', fontSize: 13, lineHeight: 1.45 }}>{info.text}</div>
    </Sheet>
  )
}
