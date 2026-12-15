import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { onBack } from '../platform/back'

type Props = {
  open: boolean; title: string; onClose(): void; children?: ReactNode; footer?: ReactNode
  /** alcím a cím alatt */
  sub?: string
  /** a cím mellé, jobbra (pl. kedvenc gomb) */
  aside?: ReactNode
  /** egy másik ablak fölé nyíló ablak: 1 */
  level?: number
}

export function Sheet({ open, title, onClose, children, footer, sub, aside, level = 0 }: Props) {
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  const box = useRef<HTMLDivElement>(null)
  const dim = useRef<HTMLDivElement>(null)
  const leaving = useRef<HTMLElement | null>(null)
  // a fejrészt lefelé húzva bezárul; a tartalom görgetése nem zár
  const drag = useRef<{ y0: number; y: number; t: number; v: number } | null>(null)

  /** Kicsúszik, és csak utána zár. Animáció nélkül (teszt, csökkentett mozgás) rögtön zár. */
  function leave() {
    const el = box.current, bg = dim.current
    if (!el?.animate || !bg || matchMedia('(prefers-reduced-motion: reduce)').matches) return close.current()
    if (leaving.current === el) return
    leaving.current = el
    const opt = { duration: 220, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' } as const
    const fade = bg.animate([{ opacity: getComputedStyle(bg).opacity }, { opacity: 0 }], opt)
    const out = el.animate([{ transform: getComputedStyle(el).transform }, { transform: 'translateY(100%)' }], opt)
    out.onfinish = () => {
      if (!el.isConnected) return
      close.current()
      // ha a hívó mégsem zárta be, kerüljön vissza a helyére
      setTimeout(() => { leaving.current = null; out.cancel(); fade.cancel(); settle() }, 50)
    }
  }
  /** vissza a nyitott helyzetbe */
  function settle() {
    if (!box.current || !dim.current) return
    Object.assign(box.current.style, { transition: 'transform .25s cubic-bezier(.2,.9,.25,1)', transform: '', willChange: '' })
    Object.assign(dim.current.style, { transition: 'opacity .25s', opacity: '' })
  }
  const leaveRef = useRef(leave)
  useEffect(() => { leaveRef.current = leave })
  useEffect(() => (open ? onBack(() => leaveRef.current()) : undefined), [open])
  if (!open) return null

  // a húzás közvetlenül a stílust írja: így nem rajzolódik újra mozdulatonként az ablak egész tartalma
  function move(e: PointerEvent<HTMLElement>) {
    const s = drag.current, el = box.current, bg = dim.current
    if (!s || !el || !bg) return
    const d = Math.max(0, e.clientY - s.y0)
    s.v = (e.clientY - s.y) / Math.max(1, e.timeStamp - s.t)
    s.y = e.clientY
    s.t = e.timeStamp
    // csak valódi húzásnál fogjuk meg az ujjat: a fejrész gombjaira koppintás így eljut a gombhoz
    if (d > 10) e.currentTarget.setPointerCapture?.(e.pointerId)
    Object.assign(el.style, { animation: 'none', transition: 'none', willChange: 'transform', transform: `translateY(${d}px)` })
    Object.assign(bg.style, { animation: 'none', transition: 'none', opacity: String(1 - Math.min(1, d / (el.offsetHeight || 1))) })
  }
  function drop(e: PointerEvent<HTMLElement>) {
    const s = drag.current
    drag.current = null
    if (!s) return
    const d = e.clientY - s.y0
    // pöccintés: rövidebb, de gyors húzás (px/ms); ha az ujj megállt elengedés előtt, nem az
    const flick = d > 48 && s.v > 0.5 && e.timeStamp - s.t < 80
    if (d > 80 || flick) leave()
    else settle()
  }
  return (
    <>
      <div
        ref={dim} className="dim"
        data-testid="sheet-dim"
        onClick={leave}
        style={{ position: 'absolute', inset: 0, zIndex: 6 + 2 * level, background: 'rgba(12,24,19,.42)' }}
      />
      <div
        ref={box} className="sheet"
        role="dialog"
        aria-label={title}
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 7 + 2 * level, maxHeight: '90%', overflowY: 'auto',
          background: 'var(--bg)', borderRadius: '28px 28px 0 0', padding: '22px 20px 0',
          display: 'flex', flexDirection: 'column', gap: 14,
        }}
      >
        <div
          data-testid="sheet-grab"
          onPointerDown={(e) => { drag.current = { y0: e.clientY, y: e.clientY, t: e.timeStamp, v: 0 } }}
          onPointerMove={move}
          onPointerUp={drop}
          onPointerCancel={() => { drag.current = null; settle() }}
          // az ablak teljes felső sávja fogható, a kis csíkkal együtt
          style={{ flexShrink: 0, display: 'flex', alignItems: 'flex-start', gap: 10, touchAction: 'none', position: 'relative', padding: '22px 20px 8px', margin: '-22px -20px -8px' }}
        >
          <div aria-hidden="true" style={{ position: 'absolute', top: 4, left: '50%', width: 36, height: 4, marginLeft: -18, borderRadius: 2, background: 'var(--line2)' }} />
          <div style={{ flex: 1 }}>
            <div className="title" style={{ fontSize: 22 }}>{title}</div>
            {sub && <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>{sub}</div>}
          </div>
          {aside}
        </div>
        {children}
        {/* a gombsáv alul ragad: nyitott billentyűzetnél és a rendszersáv fölött is látszik */}
        <div
          style={{
            position: 'sticky', bottom: 0, margin: '0 -20px', padding: '6px 20px calc(24px + env(safe-area-inset-bottom))',
            background: 'var(--bg)',
          }}
        >
          {footer}
        </div>
      </div>
    </>
  )
}
