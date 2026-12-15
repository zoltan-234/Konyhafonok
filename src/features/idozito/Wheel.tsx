import { useEffect, useRef } from 'react'

/** egy sor magassága (px); 3 sor látszik, a középső a kiválasztott */
export const ITEM = 64
const COPIES = 7, MID = 3

/** Körbeforgó tekerő oszlop (pl. perc 0–59): görgetéssel vagy fel/le nyíllal állítható. */
export function Wheel({ label, max, value, onChange }: { label: string; max: number; value: number; onChange(v: number): void }) {
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const center = (v: number) => { if (box.current) box.current.scrollTop = (MID * max + v) * ITEM }
  // amíg tart a görgetés, a bejövő (esetleg már elavult) érték nem igazítja a helyzetet: a lendület megmarad
  const scrolling = useRef(false)
  const latest = useRef(value)
  latest.current = value
  useEffect(() => { if (!scrolling.current) center(value) }, [value, max])
  useEffect(() => () => clearTimeout(timer.current), [])

  const centered = (el: HTMLElement) => ((Math.round(el.scrollTop / ITEM) % max) + max) % max
  // görgetés közben azonnal a középen álló szám az érték (így a gyors Indítás is a látott időt indítja);
  // megállás után egész számsornyit ugrik vissza a középső példányra: a látott helyzet nem mozdul, a sor nem fogy el
  const scrolled = () => {
    const el = box.current
    if (!el) return
    scrolling.current = true
    const v = centered(el)
    if (v !== latest.current) { latest.current = v; onChange(v) }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      scrolling.current = false
      const e = box.current
      if (!e) return
      const copy = Math.floor(Math.round(e.scrollTop / ITEM) / max)
      if (copy !== MID) e.scrollTop -= (copy - MID) * max * ITEM
      const end = centered(e)
      if (end !== latest.current) { latest.current = end; onChange(end) }
    }, 120)
  }
  const step = (d: number) => onChange((value + d + max) % max)

  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <div aria-hidden style={{ position: 'absolute', left: 4, right: 4, top: ITEM, height: ITEM, borderRadius: 16, background: '#EFEBE1', pointerEvents: 'none' }} />
      <div
        ref={box}
        className="scr"
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max - 1}
        tabIndex={0}
        onScroll={scrolled}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); step(1) }
          if (e.key === 'ArrowDown') { e.preventDefault(); step(-1) }
        }}
        style={{ position: 'relative', height: ITEM * 3, overflowY: 'auto', scrollSnapType: 'y mandatory', padding: `${ITEM}px 0`, boxSizing: 'border-box', outline: 'none' }}
      >
        {Array.from({ length: COPIES * max }, (_, i) => {
          const n = i % max
          return (
            <div key={i} style={{ height: ITEM, scrollSnapAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 48, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: n === value ? 'var(--ink)' : '#B9B2A3' }}>
              {String(n).padStart(2, '0')}
            </div>
          )
        })}
      </div>
    </div>
  )
}
