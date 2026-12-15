import type { Group, PantryItem } from '../../data/db'
import { daysUntil, expLabel, isSoon } from '../../domain/dates'
import { useState } from 'react'
import { fmtNum, fmtQty, parseNum } from '../../domain/format'
import { TAGS, type Tag } from '../../domain/tags'
import { canConvert, convert, stepFor, UNITS, type Unit } from '../../domain/units'
import { Chip } from '../../ui/Chip'
import { QtyField } from '../../ui/QtyField'
import { Sheet } from '../../ui/Sheet'
import { STAR } from './PantryRow'

type Props = {
  item: PantryItem; groups: Group[]; today: string; expDays: number
  /** a mennyiség és az egység átírása */
  onAmount(qty: number, unit: Unit): void
  onFav(): void; onMin(min: number | undefined): void; onMinStep(delta: number): void; onExp(exp: string | undefined): void
  onToggleTag(tag: Tag): void; onToggleGroup(groupId: string): void; onNewGroup(): void; onClose(): void
  /** átrakja a másik nézetbe (kaja ↔ háztartás) */
  onMoveKind(): void
}

const box = { background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 } as const
const sq = { width: 40, height: 40, border: 0, borderRadius: 11, font: '600 18px sans-serif' } as const

export function ItemDetailsSheet({ item: d, groups, today, expDays, onAmount, onFav, onMin, onMinStep, onExp, onToggleTag, onToggleGroup, onNewGroup, onClose, onMoveKind }: Props) {
  const step = stepFor(d.unit)
  // gépelés közben a beírt szöveg látszik, a mező elhagyásakor mentődik
  const [text, setText] = useState<string | null>(null)
  function saveText() {
    const q = text === null ? null : parseNum(text)
    if (q !== null && q !== d.qty) onAmount(q, d.unit)
    setText(null)
  }
  function pickUnit(u: Unit) {
    if (u === d.unit) return
    const q = (text === null ? null : parseNum(text)) ?? d.qty
    setText(null)
    onAmount(u === 'van' ? Math.min(1, Math.ceil(q)) : d.unit === 'van' ? (q > 0 ? stepFor(u) : 0) : canConvert(d.unit, u) ? convert(q, d.unit, u) : q, u)
  }
  const min = d.min
  const n = d.exp === undefined ? null : daysUntil(d.exp, today)
  const soon = n !== null && isSoon(n, expDays)
  const defMin = d.unit === 'db' || d.unit === 'tasak' || d.unit === 'csomag' ? 1 : step
  const star = (
    <button
      type="button" className="star" aria-label={d.fav ? 'Kedvenc, levétel a kedvencekről' : 'Kedvencnek jelölés'} aria-pressed={d.fav} onClick={onFav}
      style={{
        height: 44, padding: '0 12px', border: `1px solid ${d.fav ? '#F0DDB5' : 'var(--line2)'}`, borderRadius: 13, background: d.fav ? '#FFF1DC' : 'var(--card)',
        color: '#7A4E12', font: '700 13px var(--font-body)', display: 'flex', alignItems: 'center', gap: 6,
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill={d.fav ? '#F0C36A' : 'none'} stroke="#C98A1E" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d={STAR} /></svg>
      {d.fav ? 'Kedvenc' : 'Kedvenc?'}
    </button>
  )
  return (
    <Sheet
      open title={d.name} sub={`${d.tags.length ? d.tags.join(' · ') + ' · ' : ''}${d.qty === 0 ? 'elfogyott' : d.unit === 'van' ? 'van itthon' : `most ${fmtQty(d.qty, d.unit)}`}`} aside={star} onClose={onClose}
      footer={
        <button type="button" onClick={onClose} style={{ width: '100%', height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 14px var(--font-body)' }}>Kész</button>
      }
    >
      <div style={{ ...box, flexDirection: 'row', alignItems: 'center' }}>
        <span style={{ flex: 1, fontSize: 14.5, fontWeight: 700 }}>Mennyiség</span>
        <QtyField
          qty={text ?? fmtNum(d.qty)} unit={d.unit} units={UNITS} none="van" onBlur={saveText} onEnter={saveText}
          onChange={(p) => { if (p.unit) pickUnit(p.unit as Unit); else if (p.qty !== undefined) setText(p.qty) }}
        />
      </div>
      <div style={box}>
        <button
          type="button" role="switch" aria-label="Mindig legyen itthon" aria-checked={min !== undefined} onClick={() => onMin(min !== undefined ? undefined : defMin)}
          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'transparent', textAlign: 'left', fontFamily: 'var(--font-body)', color: 'var(--ink)', minHeight: 44 }}
        >
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700 }}>Mindig legyen itthon</span>
            <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{d.unit === 'van' ? 'Ha elfogy' : 'Ha ez alá csökken'}, magától felkerül a listára</span>
          </span>
          <span style={{ width: 46, height: 28, flexShrink: 0, borderRadius: 14, background: min !== undefined ? 'var(--green)' : '#D4CDBD', position: 'relative', transition: 'background .25s' }}>
            <span style={{ position: 'absolute', top: 3, left: min !== undefined ? 21 : 3, width: 22, height: 22, borderRadius: 11, background: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,.2)', transition: 'left .25s cubic-bezier(.3,1.4,.5,1)' }} />
          </span>
        </button>
        {min !== undefined && d.unit !== 'van' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, fontSize: 13, color: 'var(--muted)' }}>Legalább</span>
            <button type="button" className="hit" aria-label="Kevesebb legyen a legkevesebb" onClick={() => onMinStep(-step)} style={{ ...sq, background: 'var(--sand)', color: 'var(--ink)' }}>−</button>
            <span style={{ minWidth: 70, textAlign: 'center', fontSize: 15, fontWeight: 700 }}>{fmtNum(min)} {d.unit}</span>
            <button type="button" className="hit" aria-label="Több legyen a legkevesebb" onClick={() => onMinStep(step)} style={{ ...sq, background: 'var(--green)', color: 'var(--bg)' }}>+</button>
          </div>
        )}
      </div>

      <div style={{ ...box, gap: 8 }}>
        <div style={{ fontSize: 14.5, fontWeight: 700 }}>Lejárat figyelése</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.4 }}>Csak szól, ha {expDays} napon belül lejár. A tervezés és az ajánló nem számol vele.</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            className="inp" type="date" aria-label="Lejárat dátuma" value={d.exp ?? ''} onChange={(e) => onExp(e.target.value || undefined)}
            style={{ flex: 1, minWidth: 0, height: 46 }}
          />
          {n !== null && (
            <button type="button" onClick={() => onExp(undefined)} style={{ height: 46, padding: '0 12px', border: 0, borderRadius: 11, background: 'var(--sand)', color: 'var(--ink)', font: '700 12.5px var(--font-body)' }}>Nem figyelem</button>
          )}
        </div>
        {n !== null && (
          <div style={{ fontSize: 12.5, fontWeight: 600, color: soon ? '#97481F' : '#2F6B4F' }}>
            {soon ? `${expLabel(n)}, szólok róla` : `lejár ${n} nap múlva, ${expDays} nappal előtte szólok`}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>Hova tartozik?</div>
        <div role="group" aria-label="Hova tartozik?" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {TAGS.map((t) => <Chip key={t} label={t} on={d.tags.includes(t)} onClick={() => onToggleTag(t)} />)}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>Saját csoportjaim</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {groups.map((g) => <Chip key={g.id} label={g.name} on={g.itemIds.includes(d.id)} onClick={() => onToggleGroup(g.id)} />)}
          <Chip label="+ Új csoport" on={false} dashed onClick={onNewGroup} />
        </div>
      </div>
      <button
        type="button" onClick={onMoveKind}
        style={{ flexShrink: 0, height: 46, border: '1.5px solid var(--line2)', borderRadius: 14, background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' }}
      >
        {d.kind === 'haztartas' ? 'Kajához teszem' : 'Háztartáshoz teszem'}
      </button>
    </Sheet>
  )
}
