import { useRef, useState } from 'react'
import type { PantryItem } from '../../data/db'
import { daysUntil, expLabel, isSoon } from '../../domain/dates'
import { fmtNum, fmtQty, fmtShortDate } from '../../domain/format'
import { Stepper } from '../../ui/Stepper'
import { isLow } from './pantry-view'

export const STAR = 'm12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8l-5.4 2.8 1.1-6-4.5-4.2 6.1-.8Z'

const badge = { fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6 } as const

type Props = {
  item: PantryItem; today: string; expDays: number; listed: boolean
  onStar(): void; onOpen(): void; onDec(): void; onInc(): void; onToggleList(): void
  /** balra elhúzva: jobbra előjön a kuka */
  swiped: boolean; onSwipe(on: boolean): void; onDelete(): void
}

const TRASH = 72

export function PantryRow({ item: i, today, expDays, listed, onStar, onOpen, onDec, onInc, onToggleList, swiped, onSwipe, onDelete }: Props) {
  // húzás: előbb eldöntjük, vízszintes-e (akkor a sor mozog) vagy függőleges (akkor a lista görög)
  const start = useRef<{ x: number; y: number; mode: 'h' | 'v' | null } | null>(null)
  const [dx, setDx] = useState<number | null>(null)
  // a húzás végén a böngésző kattintást is küld: azt elnyeljük
  const dragged = useRef(false)
  const base = swiped ? -TRASH : 0
  const offset = dx ?? base
  const low = isLow(i)
  const n = i.exp === undefined ? null : daysUntil(i.exp, today)
  const soon = n !== null && isSoon(n, expDays)
  const place = i.tags.join(' · ') + (i.min !== undefined ? `${i.tags.length ? ' · ' : ''}${i.unit === 'van' ? 'mindig legyen' : `legalább ${fmtNum(i.min)} ${i.unit}`}` : '')
  return (
    <div
      data-testid="pantry-swipe"
      onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY, mode: null }; dragged.current = false }}
      onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault() } }}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        const mx = e.clientX - s.x, my = e.clientY - s.y
        if (!s.mode) {
          if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my)) { s.mode = 'h'; e.currentTarget.setPointerCapture?.(e.pointerId) }
          else if (Math.abs(my) > 10) s.mode = 'v'
        }
        if (s.mode === 'h') setDx(Math.min(0, Math.max(-TRASH - 28, base + mx)))
      }}
      onPointerUp={(e) => {
        const s = start.current
        start.current = null
        if (s?.mode !== 'h') return
        dragged.current = true
        setDx(null)
        onSwipe(base + e.clientX - s.x < -TRASH / 2)
      }}
      onPointerCancel={() => { start.current = null; setDx(null) }}
      style={{ position: 'relative', flexShrink: 0, touchAction: 'pan-y' }}
    >
      {offset < 0 && (
        <button
          type="button" aria-label={`Törlés: ${i.name}`} onClick={(e) => { e.stopPropagation(); onDelete() }}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: TRASH + 16, paddingLeft: 16, border: 0, borderRadius: 'var(--r-card)', background: '#C0442B', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
        </button>
      )}
    {/* az eltolás külön rétegen: a .row belépő animációja (fill: both) felülírná a transformot */}
    <div style={{ position: 'relative', transform: offset ? `translateX(${offset}px)` : undefined, transition: dx === null ? 'transform .2s' : 'none' }}>
    <div
      className="row"
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px 6px 4px', minHeight: 58, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 'var(--r-card)' }}
    >
      <button
        type="button" className="star" aria-label={(i.fav ? 'Kedvenc: ' : 'Kedvencnek jelölés: ') + i.name} aria-pressed={i.fav} onClick={onStar}
        style={{ width: 38, height: 44, flexShrink: 0, padding: 0, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill={i.fav ? '#F0C36A' : 'none'} stroke={i.fav ? '#C98A1E' : '#B9B2A3'} strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d={STAR} /></svg>
      </button>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        <button
          type="button" aria-label={`${i.name} részletei`} onClick={onOpen}
          style={{ width: '100%', padding: '4px 0', border: 0, background: 'transparent', textAlign: 'left', fontFamily: 'var(--font-body)', color: 'var(--ink)' }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{i.name}</span>
            {low && <span style={{ ...badge, color: 'var(--warn2)', background: 'var(--warnBg)' }}>{i.qty === 0 ? 'elfogyott' : 'kevés'}</span>}
            {n !== null && (
              <span style={{ ...badge, color: !soon ? '#5E6B64' : n <= 1 ? '#97481F' : '#7A4E12', background: !soon ? '#EFEBE1' : n <= 1 ? '#FBEDE5' : '#FFF1DC' }}>
                {soon ? expLabel(n) : fmtShortDate(i.exp!)}
              </span>
            )}
          </span>
          {place && <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{place}</span>}
        </button>
        {low && (
          <button
            type="button" className="hit hit-y" onClick={onToggleList}
            style={{ margin: '2px 0 4px', height: 32, padding: '0 10px', border: 0, borderRadius: 9, background: listed ? '#DCE8DF' : '#FBEDE5', color: listed ? '#1B3A2D' : '#97481F', font: '700 12px var(--font-body)', transition: 'all .25s' }}
          >
            {listed ? 'listán ✓' : '+ Listára'}
          </button>
        )}
      </div>
      <Stepper value={fmtQty(i.qty, i.unit)} decLabel="Kevesebb" incLabel="Több" onDec={onDec} onInc={onInc} />
    </div>
    </div>
    </div>
  )
}
