import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db as defaultDb, type AppDb } from '../../data/db'
import { loadWeights, setWeight } from '../../data/weights'
import { capitalize, round2 } from '../../domain/format'
import type { Unit } from '../../domain/units'
import { convertTool, DEFAULT_G_PER_DB, DENSITY } from '../../domain/weights'

const UNITS: Unit[] = ['g', 'dkg', 'kg', 'ml', 'dl', 'l', 'tk', 'ek', 'bögre', 'db']
const fmt = (n: number) => String(round2(n)).replace('.', ',')
const num = (s: string) => Number(s.trim().replace(',', '.'))
const label = { fontSize: 12, fontWeight: 700, color: 'var(--muted)' } as const

/** Mértékegység-átváltó: sűrűséggel (liszt, cukor) és darabsúllyal (krumpli…), a darabsúly megjegyezhető. */
export function AtvaltoScreen({ db = defaultDb, onBack }: { db?: AppDb; onBack(): void }) {
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  const [ing, setIng] = useState('Krumpli')
  const [from, setFrom] = useState<Unit>('kg')
  const [to, setTo] = useState<Unit>('db')
  const [val, setVal] = useState('1')
  // a darabsúly mezők szövege tételenként (dkg), amíg el nem hagyod
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [bad, setBad] = useState(false)

  const pieceKeys = [...Object.keys(DEFAULT_G_PER_DB), ...Object.keys(weights).filter((k) => !(k in DEFAULT_G_PER_DB))]
  const items = [...Object.keys(DENSITY), ...pieceKeys.map(capitalize)]
  const key = ing.toLowerCase()
  const hasDb = !(ing in DENSITY)
  const saved = weights[key] ?? DEFAULT_G_PER_DB[key]
  const dbVal = typed[key] ?? (saved ? fmt(saved / 10) : '')
  const gPerDb = hasDb ? num(dbVal) * 10 || undefined : undefined
  const item = hasDb ? { gPerDb } : { gPerMl: DENSITY[ing].gPerMl }
  const note = hasDb ? `1 db ${key} ≈ ${dbVal} dkg` : DENSITY[ing].note
  const n = num(val)
  const out = Number.isFinite(n) && val.trim() ? convertTool(n, from, to, item) : null
  const ok = out !== null

  async function saveWeight() {
    const t = typed[key]
    if (t === undefined) return
    const g = num(t) * 10
    if (!(await setWeight(db, ing, g))) return setBad(true)
    setBad(false)
    setTyped((x) => { const y = { ...x }; delete y[key]; return y })
  }

  const unitChips = (group: string, sel: Unit, set: (u: Unit) => void) => (
    <div role="group" aria-label={group} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {UNITS.map((u) => {
        const on = u === sel, usable = u !== 'db' || !!gPerDb
        return (
          <button
            key={u} type="button" data-u={u} aria-pressed={on} onClick={() => set(u)} className="chip"
            style={{ height: 32, minWidth: 40, padding: '0 9px', borderRadius: 10, border: `1px solid ${on ? 'var(--green)' : 'var(--line2)'}`, background: on ? 'var(--green)' : '#FFFFFF', color: on ? 'var(--bg)' : usable ? 'var(--ink)' : '#9AA39E', font: '600 12.5px var(--font-body)', transition: 'all .2s' }}
          >{u}</button>
        )
      })}
    </div>
  )

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" aria-label="Vissza" onClick={onBack} style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 14, background: '#FFFFFF', border: '1px solid var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <h1 className="title" style={{ margin: 0, fontSize: 26 }}>Átváltó</h1>
      </div>

      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px calc(20px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ ...label, marginBottom: 8 }}>Mit váltunk?</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {items.map((x) => {
              const on = x === ing
              return (
                <button key={x} type="button" aria-pressed={on} onClick={() => { setIng(x); setBad(false) }} style={{ height: 34, padding: '0 12px', borderRadius: 999, border: `1px solid ${on ? 'var(--green)' : 'var(--line2)'}`, background: on ? '#DCE8DF' : '#FFFFFF', color: 'var(--ink)', font: '600 13px var(--font-body)', transition: 'all .2s' }}>{x}</button>
              )
            })}
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid var(--line)', borderRadius: 22, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={label}>Ebből</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input aria-label="Mennyiség" value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" style={{ width: 120, height: 52, boxSizing: 'border-box', border: '2px solid var(--green)', borderRadius: 14, padding: '0 14px', font: '700 22px var(--font-body)', color: 'var(--ink)', background: 'var(--bg)' }} />
            <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--green)' }}>{from}</span>
          </div>
          {unitChips('Ebből', from, setFrom)}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
            <button type="button" className="swap" aria-label="Irány megfordítása" onClick={() => { setFrom(to); setTo(from) }} style={{ width: 44, height: 44, border: 0, borderRadius: 22, background: '#DCE8DF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1B3A2D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" /></svg>
            </button>
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          </div>
          <div style={label}>Erre</div>
          {unitChips('Erre', to, setTo)}
        </div>

        <div key={`${ing}-${from}-${to}`} role="status" className="res" style={{ background: ok ? 'var(--green)' : '#FFF1DC', color: ok ? 'var(--bg)' : '#7A4E12', borderRadius: 22, padding: '16px 18px' }}>
          <div style={{ fontSize: 13, opacity: 0.85 }}>{`${val} ${from} ${ing === 'Általános' ? '' : key + ' '}=`}</div>
          <div className="title" style={{ fontSize: 30, marginTop: 2 }}>{ok ? `${from === 'db' || to === 'db' ? '≈ ' : ''}${fmt(out)} ${to}` : 'Nem váltható'}</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginTop: 4 }}>{ok ? note : 'Ehhez az alapanyaghoz ez a két egység nem váltható.'}</div>
        </div>

        {hasDb && (
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 16px', background: '#FFFFFF', border: '1px solid var(--line)', borderRadius: 16, fontSize: 14, fontWeight: 600 }}>
              <span style={{ flex: 1 }}>{`1 db ${key} súlya`}</span>
              <input
                aria-label={`1 db ${key} súlya`} value={dbVal} inputMode="decimal" aria-invalid={bad}
                onChange={(e) => { setTyped({ ...typed, [key]: e.target.value }); setBad(false) }} onBlur={() => void saveWeight()}
                style={{ width: 72, height: 44, boxSizing: 'border-box', border: `1px solid ${bad ? '#A4532E' : 'var(--line2)'}`, borderRadius: 10, textAlign: 'center', font: '700 15px var(--font-body)', color: 'var(--ink)', background: 'var(--bg)' }}
              />
              <span style={{ width: 34 }}>dkg</span>
            </label>
            {bad && <div role="alert" style={{ marginTop: 6, padding: '0 4px', fontSize: 13, fontWeight: 600, color: '#97481F' }}>Adj meg egy súlyt dkg-ban</div>}
          </div>
        )}
        <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--muted)', padding: '0 4px' }}>A darabsúlyokat egyszer beállítod, utána a receptek és a készlet is ezekkel számol.</div>
      </div>
    </div>
  )
}
