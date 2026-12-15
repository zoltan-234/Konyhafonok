import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db as defaultDb, type AppDb, type Meal } from '../../data/db'
import { DEFAULT_BACKUP, DEFAULT_EXP_DAYS, DEFAULT_MEALS, DEFAULT_SERVINGS, getSetting, setSetting, type BackupSetting } from '../../data/settings'
import { todayIso } from '../../domain/dates'
import { onBack as onBackKey } from '../../platform/back'
import { SzokincsPage } from './SzokincsPage'
import { MentesPage, saveSubtitle } from './MentesPage'
import { Toast, useToast } from '../../ui/Toast'

const MEALS: [Meal, string][] = [['r', 'Reggeli'], ['e', 'Ebéd'], ['v', 'Vacsora']]
const card = { flexShrink: 0, background: '#FFFFFF', border: '1px solid #EFEADF', borderRadius: 20, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 } as const
const head = { fontSize: 16, fontWeight: 700 } as const
const sub = { fontSize: 12, color: 'var(--muted)' } as const
const stepBtn = (plus: boolean) => ({ width: 40, height: 40, flexShrink: 0, border: 0, borderRadius: 11, background: plus ? 'var(--green)' : '#EFEBE1', font: '600 18px sans-serif', color: plus ? 'var(--bg)' : 'var(--ink)' }) as const

function Step({ text, value, unit, noun, min, max, set }: { text: string; value: number; unit: string; noun: string; min: number; max: number; set(n: number): void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ flex: 1, fontSize: 13, color: 'var(--muted)', lineHeight: 1.4 }}>{text}</span>
      <button type="button" aria-label={`Kevesebb ${noun}`} onClick={() => set(Math.max(min, value - 1))} style={stepBtn(false)}>−</button>
      <span style={{ minWidth: 56, textAlign: 'center', fontSize: 15, fontWeight: 700 }}>{value} {unit}</span>
      <button type="button" aria-label={`Több ${noun}`} onClick={() => set(Math.min(max, value + 1))} style={stepBtn(true)}>+</button>
    </div>
  )
}

function Switch({ label, sub: s, on, set }: { label: string; sub: string; on: boolean; set(v: boolean): void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'transparent', textAlign: 'left', font: 'inherit', color: 'var(--ink)', minHeight: 44 }}>
      <span style={{ flex: 1 }}><span style={{ display: 'block', fontSize: 14.5, fontWeight: 700 }}>{label}</span><span style={{ display: 'block', ...sub, marginTop: 2 }}>{s}</span></span>
      <span aria-hidden="true" style={{ width: 46, height: 28, flexShrink: 0, borderRadius: 14, background: on ? 'var(--green)' : '#D9D3C6', position: 'relative', transition: 'background .25s' }}>
        <span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 22, height: 22, borderRadius: 11, background: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,.2)', transition: 'left .25s' }} />
      </span>
    </button>
  )
}

/** Beállítások: lejárati napok, alap adag, étkezések, hang, kijelző; innen nyílik az Adatok mentése. */
export function BeallitasokScreen({ db = defaultDb, onBack, today = todayIso() }: { db?: AppDb; onBack(): void; today?: string }) {
  const s = useLiveQuery(async () => ({
    days: await getSetting(db, 'expDays', DEFAULT_EXP_DAYS),
    serv: await getSetting(db, 'servings', DEFAULT_SERVINGS),
    meals: await getSetting(db, 'meals', DEFAULT_MEALS),
    beep: await getSetting(db, 'beep', true),
    wake: await getSetting(db, 'wake', true),
    backup: await getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP),
  }), [db])
  const [page, setPage] = useState<'' | 'mentes' | 'szavak'>('')
  const { toast, say } = useToast()
  // a mentés oldaláról a vissza gomb előbb a fő oldalra lép
  useEffect(() => (page ? onBackKey(() => setPage('')) : undefined), [page])

  function toggleMeal(m: Meal) {
    if (!s) return
    const on = s.meals.includes(m)
    if (on && s.meals.length === 1) return say('Legalább egy étkezés maradjon')
    void setSetting(db, 'meals', MEALS.map(([k]) => k).filter((k) => (k === m ? !on : s.meals.includes(k))))
  }

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg)', position: 'relative' }}>
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" aria-label="Vissza" onClick={() => (page ? setPage('') : onBack())} style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 14, background: '#FFFFFF', border: '1px solid var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <div>
          {page && <div style={sub}>Beállítások</div>}
          <h1 className="title" style={{ margin: 0, fontSize: 26 }}>{page === 'mentes' ? 'Adatok mentése' : page === 'szavak' ? 'Szókincs' : 'Beállítások'}</h1>
        </div>
      </div>
      {s && page === '' && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 20px calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <button type="button" aria-label="Adatok mentése" onClick={() => setPage('mentes')} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: 14, border: '1px solid #EFEADF', borderRadius: 18, background: '#FFFFFF', textAlign: 'left', font: 'inherit', color: 'var(--ink)' }}>
            <span aria-hidden="true" style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 13, background: 'var(--mint)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 18Z" /><path d="M12 11v5M9.5 13.5 12 11l2.5 2.5" /></svg></span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>Adatok mentése</span><span style={{ display: 'block', ...sub, marginTop: 2 }}>{saveSubtitle(s.backup)}</span></span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9AA39E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
          <button type="button" aria-label="Szókincs" onClick={() => setPage('szavak')} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: 14, border: '1px solid #EFEADF', borderRadius: 18, background: '#FFFFFF', textAlign: 'left', font: 'inherit', color: 'var(--ink)' }}>
            <span aria-hidden="true" style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 13, background: 'var(--mint)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z" /><path d="M9 9h6M9 13h4" /></svg></span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>Szókincs</span><span style={{ display: 'block', ...sub, marginTop: 2 }}>Megjegyzett nevek, ezekből javaslok gépeléskor</span></span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9AA39E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
          <div style={card}>
            <div style={head}>Lejárat figyelése</div>
            <Step text="Ennyi nappal előtte szóljon" value={s.days} unit="nap" noun="nap" min={1} max={14} set={(n) => void setSetting(db, 'expDays', n)} />
          </div>
          <div style={card}>
            <div style={head}>Receptek</div>
            <Step text="Új receptnél ennyi adag legyen alapból" value={s.serv} unit="adag" noun="adag" min={1} max={20} set={(n) => void setSetting(db, 'servings', n)} />
          </div>
          <div style={card}>
            <div style={head}>Heti menü</div>
            <div style={sub}>Mely étkezéseket tervezed?</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {MEALS.map(([m, label]) => {
                const on = s.meals.includes(m)
                return (
                  <button key={m} type="button" aria-pressed={on} onClick={() => toggleMeal(m)} style={{ height: 38, padding: '0 14px', borderRadius: 999, border: `1px solid ${on ? 'var(--green)' : 'var(--line2)'}`, background: on ? 'var(--green)' : '#FFFFFF', color: on ? 'var(--bg)' : 'var(--ink)', font: '600 13px var(--font-body)', transition: 'all .2s' }}>{label}</button>
                )
              })}
            </div>
          </div>
          <div style={card}>
            <Switch label="Időzítő hangja" sub="Sípol, ha egy időzítő lejár" on={s.beep} set={(v) => void setSetting(db, 'beep', v)} />
            <Switch label="Ne aludjon el a kijelző" sub="Amíg egy recept nyitva van" on={s.wake} set={(v) => void setSetting(db, 'wake', v)} />
          </div>
        </div>
      )}
      {s && page && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 20px calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {page === 'mentes' ? <MentesPage db={db} today={today} say={say} /> : <SzokincsPage db={db} say={say} />}
        </div>
      )}
      <Toast toast={toast} />
    </div>
  )
}
