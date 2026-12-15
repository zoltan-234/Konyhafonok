import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { onBack } from '../platform/back'
import { Chip } from './Chip'

type PickerProps = { value: string; units: readonly string[]; /** a „nincs mennyiség” értéke */ none: string; onPick(u: string): void; width?: number | string; height?: number }

/** A mértékegység gombja; koppintásra kis buborékban nyílik a választék. */
export function UnitPicker({ value, units, none, onPick, width = 66, height = 44 }: PickerProps) {
  const btn = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<DOMRect | null>(null)
  const open = at !== null
  useEffect(() => {
    if (!open) return
    // a billentyűzet eltűnésekor a gomb elmozdul
    const move = () => setAt(btn.current!.getBoundingClientRect())
    window.addEventListener('resize', move)
    const off = onBack(() => setAt(null))
    return () => { window.removeEventListener('resize', move); off() }
  }, [open])
  const text = value === none ? 'nincs mennyiség' : value
  const w = Math.min(300, window.innerWidth - 24)
  const up = at !== null && at.bottom > window.innerHeight * 0.55
  return (
    <>
      <button
        ref={btn} type="button" aria-label={`Mértékegység: ${text}`} aria-expanded={open} onClick={() => setAt(btn.current!.getBoundingClientRect())}
        style={{ width, height, flexShrink: 0, padding: '0 4px', border: 0, borderRadius: 10, background: '#DCE8DF', color: 'var(--green)', font: `700 ${text.length > 5 ? 12 : 13}px var(--font-body)`, whiteSpace: 'nowrap' }}
      >
        {text} <span aria-hidden="true" style={{ fontSize: 10 }}>▾</span>
      </button>
      {at && createPortal(
        <div data-testid="unit-dim" onClick={() => setAt(null)} style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <div
            role="group" aria-label="Mértékegység" className="scr" onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute', width: w, left: Math.min(Math.max(12, at.right - w), window.innerWidth - w - 12),
              ...(up ? { bottom: window.innerHeight - at.top + 6, maxHeight: at.top - 18 } : { top: at.bottom + 6, maxHeight: window.innerHeight - at.bottom - 18 }),
              overflowY: 'auto', padding: 12, borderRadius: 18, background: 'var(--bg)', border: '1px solid var(--line2)', boxShadow: '0 10px 30px rgba(12,24,19,.28)',
              display: 'flex', flexWrap: 'wrap', gap: 8,
            }}
          >
            {[none, ...units].map((u) => <Chip key={u} label={u === none ? 'nincs mennyiség' : u} on={u === value} onClick={() => { setAt(null); onPick(u) }} />)}
          </div>
        </div>, document.body)}
    </>
  )
}

type Props = {
  qty: string; unit: string; units: readonly string[]; none: string
  onChange(p: { qty?: string; unit?: string }): void; onEnter?(): void; onBlur?(): void
  height?: number
}

/** Mennyiség: szám és mértékegység; „nincs mennyiség” esetén a szám eltűnik. */
export function QtyField({ qty, unit, units, none, onChange, onEnter, onBlur, height = 44 }: Props) {
  const empty = unit === none
  return (
    <div style={{ width: 126, flexShrink: 0, display: 'flex', gap: 6 }}>
      {!empty && (
        <input
          className="inp" aria-label="Mennyiség" inputMode="decimal" value={qty} onBlur={onBlur}
          onChange={(e) => onChange({ qty: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') onEnter?.() }}
          style={{ flex: 1, minWidth: 0, height, padding: '0 4px', textAlign: 'center' }}
        />
      )}
      <UnitPicker
        value={unit} units={units} none={none} height={height} width={empty ? '100%' : 66}
        onPick={(u) => onChange({ unit: u, ...(u !== none && !qty.trim() ? { qty: '1' } : {}) })}
      />
    </div>
  )
}
