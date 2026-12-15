import { useEffect, useRef, useState } from 'react'
import { QUICK_MINS, USUAL } from '../../domain/timer'
import { onBack } from '../../platform/back'
import { Wheel } from './Wheel'

const chip = (on: boolean) => ({ border: `1px solid ${on ? 'var(--green)' : 'var(--line2)'}`, background: on ? 'var(--green)' : '#FFFFFF', color: on ? 'var(--bg)' : 'var(--ink)', transition: 'all .2s' })
const unit = { flex: 1, textAlign: 'center', fontSize: 12.5, fontWeight: 600, color: 'var(--muted)' } as const

/** Új időzítő teljes lapon: legfelül nagy óra:perc:mp tekerő, alatta név, gyors nevek és idők, legalul Indítás. */
export function NewTimer({ onStart, onClose }: { onStart(name: string, minutes: number): Promise<void>; onClose(): void }) {
  const [name, setName] = useState('')
  const [h, setH] = useState(0)
  const [m, setM] = useState(10)
  const [s, setS] = useState(0)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => onBack(() => close.current()), [])

  const secs = h * 3600 + m * 60 + s
  const setMins = (mins: number) => { setH(Math.floor(mins / 60)); setM(mins % 60); setS(0) }
  const start = () => { if (secs > 0) void onStart(name, secs / 60) }

  return (
    <div role="dialog" aria-label="Új időzítő" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 className="title" style={{ flex: 1, margin: 0, fontSize: 26 }}>Új időzítő</h1>
        <button type="button" aria-label="Bezárás" onClick={onClose} style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 14, background: '#FFFFFF', border: '1px solid var(--line2)', color: 'var(--ink)', font: '600 22px sans-serif', padding: 0 }}>×</button>
      </div>

      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '20px 20px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Wheel label="Óra" max={24} value={h} onChange={setH} />
            <span aria-hidden style={{ fontSize: 40, fontWeight: 700, color: 'var(--ink)' }}>:</span>
            <Wheel label="Perc" max={60} value={m} onChange={setM} />
            <span aria-hidden style={{ fontSize: 40, fontWeight: 700, color: 'var(--ink)' }}>:</span>
            <Wheel label="Másodperc" max={60} value={s} onChange={setS} />
          </div>
          <div style={{ display: 'flex', padding: '6px 0 0' }}><span style={unit}>óra</span><span style={{ width: 12 }} /><span style={unit}>perc</span><span style={{ width: 12 }} /><span style={unit}>mp</span></div>
        </div>

        <input aria-label="Mire állítod?" placeholder="Mire? pl. krumpli" value={name} onChange={(e) => setName(e.target.value)} style={{ height: 48, boxSizing: 'border-box', border: '1px solid var(--line2)', borderRadius: 13, padding: '0 14px', font: '500 15px var(--font-body)', color: 'var(--ink)', background: '#FFFFFF' }} />
        <div className="scr" style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
          {Object.keys(USUAL).map((n) => (
            <button key={n} type="button" onClick={() => { setName(n); setMins(USUAL[n]) }} style={{ ...chip(n === name), flexShrink: 0, height: 38, padding: '0 13px', borderRadius: 999, font: '600 13px var(--font-body)' }}>{n}</button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
          {QUICK_MINS.map((q) => (
            <button key={q} type="button" aria-label={`${q} perc`} onClick={() => setMins(Number(q))} style={{ ...chip(secs === Number(q) * 60), height: 40, borderRadius: 11, font: '700 14px var(--font-body)' }}>{q}</button>
          ))}
        </div>
      </div>

      <div style={{ padding: '0 20px calc(20px + env(safe-area-inset-bottom))' }}>
        <button type="button" disabled={secs === 0} onClick={start} style={{ width: '100%', height: 54, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 16px var(--font-body)', opacity: secs === 0 ? 0.4 : 1 }}>Indítás</button>
      </div>
    </div>
  )
}
