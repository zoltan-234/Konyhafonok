import { useRef, useState } from 'react'
import { db as defaultDb, type AppDb, type Timer } from '../../data/db'
import { addTimer, deleteTimer, startAll, updateTimer } from '../../data/timers'
import { clock, plusMinute, remaining, startT, stopT, pauseT, summary, timerState } from '../../domain/timer'
import { alarmPermission, openExactAlarm, openFullScreen } from '../../platform/alarm'
import { unlockSound } from '../../platform/beep'
import { NewTimer } from './NewTimer'
import { useTimers } from './useTimers'

const HINT = { noNotify: 'Értesítés nincs engedélyezve: ha az app a háttérben van, nem szól.', inexact: 'A háttérben az értesítés pár percet késhet.', noFullScreen: 'Zárolt képernyőn csak értesítés jön, nem teljes lap.' }
const btn = { height: 44, padding: '0 14px', border: 0, borderRadius: 13, font: '700 13.5px var(--font-body)' } as const

/** Időzítők: több fut egyszerre, gyorsgombok, saját perc; lejáratkor piros. */
export function IdozitoScreen({ db = defaultDb, getNow = Date.now, onBack }: { db?: AppDb; getNow?: () => number; onBack(): void }) {
  const { timers, now } = useTimers(db, getNow)
  const [adding, setAdding] = useState(false)
  const [ask, setAsk] = useState<string | null>(null)
  const [hint, setHint] = useState<keyof typeof HINT | null>(null)

  /** Indítás előtt: hang feloldása (a koppintásban), aztán az engedély; csak utána ütemezünk. */
  async function wake() {
    unlockSound()
    const p = await alarmPermission()
    setHint(p === 'ok' ? null : p)
  }

  // dupla koppintásra ne induljon két időzítő
  const busy = useRef(false)
  async function add(name: string, minutes: number) {
    if (busy.current) return
    busy.current = true
    try {
      const now = getNow()
      await wake()
      await addTimer(db, { name, minutes }, now)
      setAdding(false)
    } finally {
      busy.current = false
    }
  }

  const canStartAll = timers.filter((t) => !t.end && t.left > 0).length > 1
  // az új időzítő lapja az egész képernyőt elfoglalja
  if (adding) return <NewTimer onStart={add} onClose={() => setAdding(false)} />

  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}>
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" aria-label="Vissza" onClick={onBack} style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 14, background: '#FFFFFF', border: '1px solid var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="title" style={{ margin: 0, fontSize: 26 }}>Időzítő</h1>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{summary(timers, now)}</div>
        </div>
        {canStartAll && (
          <button type="button" onClick={() => { const now = getNow(); void wake().then(() => startAll(db, now)) }} style={{ ...btn, borderRadius: 14, fontSize: 13, background: '#DCE8DF', color: 'var(--green)' }}>Mind indul</button>
        )}
      </div>
      {hint && (
        <div role="status" style={{ margin: '12px 20px 0', padding: '8px 8px 8px 14px', borderRadius: 14, background: '#FFF1DC', color: '#7A4E12', fontSize: 13, lineHeight: 1.4, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>{HINT[hint]}</span>
          {(hint === 'inexact' || hint === 'noFullScreen') && (
            <button type="button" onClick={() => void (hint === 'inexact' ? openExactAlarm() : openFullScreen()).then(wake)} style={{ ...btn, height: 40, fontSize: 13, background: '#7A4E12', color: '#FFFFFF', flexShrink: 0 }}>Engedélyezem</button>
          )}
        </div>
      )}

      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 100px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {timers.map((t) => <Card key={t.id} t={t} now={now} asking={ask === t.id} db={db} getNow={getNow} onAsk={setAsk} onWake={wake} />)}
        {!timers.length && <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 14.5, lineHeight: 1.5 }}>Nincs időzítő.<br />A + gombbal adj hozzá annyit, amennyi kell.</div>}
      </div>

      <button type="button" aria-label="Új időzítő" onClick={() => setAdding(true)} style={{ position: 'absolute', right: 20, bottom: 'calc(24px + env(safe-area-inset-bottom))', width: 60, height: 60, border: 0, borderRadius: 20, background: 'var(--green)', color: 'var(--bg)', boxShadow: '0 8px 20px rgba(20,41,34,.28)', font: '400 34px/1 sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 0 3px' }}>+</button>
    </div>
  )
}

function Card({ t, now, asking: askOn, db, getNow, onAsk, onWake }: {
  t: Timer; now: number; asking: boolean; db: AppDb; getNow(): number; onAsk(id: string | null): void; onWake(): Promise<void>
}) {
  const st = timerState(t, now), r = remaining(t, now), ring = st === 'ring', run = st === 'run', fresh = st === 'fresh'
  // elindított időzítőnél rákérdez; ami el sem indult vagy már lejárt, az egyből törölhető
  const asking = askOn && !ring && !fresh
  const kill = () => { onAsk(null); void deleteTimer(db, t.id) }
  const main = () => {
    const now = getNow()
    if (ring || t.end) return void updateTimer(db, t.id, (x) => (ring ? stopT(x) : pauseT(x, now)))
    void onWake().then(() => updateTimer(db, t.id, (x) => startT(x, now)))
  }
  const fg = ring ? '#97481F' : 'var(--ink)', bar = ring ? '#97481F' : 'var(--green)'
  return (
    <div data-timer className="tm" style={{ flexShrink: 0, background: ring ? '#FBEDE5' : '#FFFFFF', border: `1.5px solid ${ring ? '#A4532E' : run ? 'var(--green)' : 'var(--line)'}`, borderRadius: 20, padding: '12px 12px 14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: asking ? '#97481F' : 'var(--ink)' }}>{asking ? `Biztos törlöd? ${t.name}` : t.name}</span>
        {!asking && (
          <>
            <span style={{ fontSize: 12, fontWeight: 600, color: ring ? '#97481F' : run ? '#2F6B4F' : 'var(--muted)' }}>{ring ? 'lejárt' : run ? 'fut' : fresh ? 'indításra vár' : 'szünetel'}</span>
            <button type="button" aria-label="Időzítő törlése" onClick={ring || fresh ? kill : () => onAsk(t.id)} style={{ width: 44, height: 44, margin: '-6px -4px -6px 0', border: 0, borderRadius: 10, background: 'transparent', color: 'var(--muted)', font: '600 20px sans-serif' }}>×</button>
          </>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ flex: 1, fontSize: 34, lineHeight: 1, fontWeight: 700, letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums', color: fg }}>{clock(r)}</span>
        {asking ? (
          <>
            <button type="button" onClick={() => onAsk(null)} style={{ ...btn, background: '#EFEBE1', color: 'var(--ink)' }}>Mégse</button>
            <button type="button" onClick={kill} style={{ ...btn, minWidth: 92, background: '#97481F', color: '#FFFFFF' }}>Törlés</button>
          </>
        ) : (
          <>
            <button type="button" aria-label="Még egy perc" onClick={() => void updateTimer(db, t.id, (x) => plusMinute(x, getNow()))} style={{ ...btn, padding: '0 12px', fontSize: 13, background: '#EFEBE1', color: 'var(--ink)', whiteSpace: 'nowrap' }}>+1 perc</button>
            <button type="button" onClick={main} style={{ ...btn, minWidth: 92, background: bar, color: '#FFFFFF' }}>{ring ? 'Leállítás' : run ? 'Szünet' : fresh ? 'Indítás' : 'Folytatás'}</button>
          </>
        )}
      </div>
      <div style={{ height: 6, borderRadius: 3, background: '#EFEBE1', overflow: 'hidden', marginRight: 4 }}>
        <div style={{ height: '100%', width: `${Math.round((r / t.total) * 1000) / 10}%`, borderRadius: 3, background: bar }} />
      </div>
    </div>
  )
}
