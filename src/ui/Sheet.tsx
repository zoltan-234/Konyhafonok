import { useEffect, useRef, useState, type ReactNode } from 'react'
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
  useEffect(() => (open ? onBack(() => close.current()) : undefined), [open])
  // a fejrészt lefelé húzva bezárul; a tartalom görgetése nem zár
  const y0 = useRef<number | null>(null)
  const [dy, setDy] = useState(0)
  if (!open) return null
  const end = (y: number) => {
    if (y0.current === null) return
    const d = y - y0.current
    y0.current = null
    setDy(0)
    if (d > 80) onClose()
  }
  return (
    <>
      <div
        className="dim"
        data-testid="sheet-dim"
        onClick={onClose}
        style={{ position: 'absolute', inset: 0, zIndex: 6 + 2 * level, background: 'rgba(12,24,19,.42)' }}
      />
      <div
        className="sheet"
        role="dialog"
        aria-label={title}
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 7 + 2 * level, maxHeight: '90%', overflowY: 'auto',
          background: 'var(--bg)', borderRadius: '28px 28px 0 0', padding: '22px 20px 0',
          display: 'flex', flexDirection: 'column', gap: 14,
          transform: dy ? `translateY(${dy}px)` : undefined,
        }}
      >
        <div
          data-testid="sheet-grab"
          onPointerDown={(e) => { y0.current = e.clientY }}
          onPointerMove={(e) => {
            if (y0.current === null) return
            const d = Math.max(0, e.clientY - y0.current)
            // csak valódi húzásnál fogjuk meg az ujjat: a fejrész gombjaira koppintás így eljut a gombhoz
            if (d > 10) e.currentTarget.setPointerCapture?.(e.pointerId)
            setDy(d)
          }}
          onPointerUp={(e) => end(e.clientY)}
          onPointerCancel={() => { y0.current = null; setDy(0) }}
          style={{ display: 'flex', alignItems: 'flex-start', gap: 10, touchAction: 'none', position: 'relative', paddingTop: 6, marginTop: -6 }}
        >
          <div aria-hidden="true" style={{ position: 'absolute', top: -12, left: '50%', width: 36, height: 4, marginLeft: -18, borderRadius: 2, background: 'var(--line2)' }} />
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
