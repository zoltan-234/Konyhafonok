import type { Timer } from '../data/db'
import { floatInfo, RING } from '../domain/timer'

/** 70 px-es kör a leghamarabb lejáró időzítővel; koppintásra az időzítők nyílnak. */
export function TimerFloat({ timers, now, lift, onOpen }: { timers: Timer[]; now: number; lift: number; onOpen(): void }) {
  const f = floatInfo(timers, now)
  if (!f.show) return null
  return (
    <div className="fl" style={{ position: 'absolute', right: 16, bottom: `calc(${84 + 12 + lift}px + env(safe-area-inset-bottom))`, zIndex: 4 }}>
      <button
        type="button" className={f.over ? 'ring' : undefined} onClick={onOpen} aria-label={f.aria}
        style={{ position: 'relative', width: 70, height: 70, padding: 0, border: 0, borderRadius: 35, background: f.over ? '#97481F' : 'var(--green)', color: 'var(--bg)', boxShadow: '0 10px 24px rgba(20,41,34,.32)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1 }}
      >
        <svg width="70" height="70" viewBox="0 0 70 70" fill="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
          <circle cx="35" cy="35" r="30" stroke="rgba(250,247,240,.22)" strokeWidth="4.5" />
          <circle cx="35" cy="35" r="30" stroke="#F0C36A" strokeWidth="4.5" strokeLinecap="round" style={{ strokeDasharray: RING, strokeDashoffset: f.dash, transition: 'stroke-dashoffset .3s linear' }} />
        </svg>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6" /></svg>
        <span style={{ font: '700 13px var(--font-body)', fontVariantNumeric: 'tabular-nums' }}>{f.time}</span>
      </button>
      {f.count > 1 && (
        <span aria-hidden="true" style={{ position: 'absolute', top: -3, right: -3, minWidth: 22, height: 22, padding: '0 5px', boxSizing: 'border-box', borderRadius: 11, background: '#F0C36A', color: '#142922', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{f.count}</span>
      )}
    </div>
  )
}
