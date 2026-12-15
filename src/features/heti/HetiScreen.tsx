import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { DEFAULT_MEALS, getSetting } from '../../data/settings'
import { db as defaultDb, type AppDb, type Meal, type MenuSlot, type SavedMenu } from '../../data/db'
import { listedRefs } from '../../data/list'
import {
  clearSlot, deleteMenu, LEFTOVER, listMenus, listPeriodMissing, loadMenu, MEAL_NAME, MEAL_ORDER, periodListed, periodMissing, restoreMenu, restoreWeek,
  saveMenu, setSlot, slotKey, slotsBetween,
} from '../../data/menu'
import { listPantry } from '../../data/pantry'
import { listRecipes } from '../../data/recipes'
import { todayIso } from '../../domain/dates'
import { capitalize, fmtNum, fmtShortDate } from '../../domain/format'
import { addDays, DAY_NAMES, DAY_SHORT, monthDays, MONTH_NAMES, rangeLabel, weekdayIndex, weekStart } from '../../domain/week'
import { Toast, useToast } from '../../ui/Toast'
import { MenusSheet } from './MenusSheet'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { loadWeights } from '../../data/weights'
import { ADD, DaySheet, MEAL_COLOR, SlotSheet } from './SlotSheet'

type Open = { date: string; meal: Meal | null } | null
const navBtn = { width: 44, height: 44, border: '1px solid var(--line2)', borderRadius: 12, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as const
const mealName = (m: Meal) => MEAL_NAME[m].toLowerCase()

/** Heti menü: hét és hónap nézet, fogásválasztó, a hiányzók összesítése és listára tétele, mentett menük. */
export function HetiScreen({ db = defaultDb, today = todayIso(), onShowList }: { db?: AppDb; today?: string; onShowList?(): void }) {
  const [view, setView] = useState<'het' | 'ho'>('het')
  const [from, setFrom] = useState(() => weekStart(today))
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }))
  const [open, setOpen] = useState<Open>(null)
  const [menusOpen, setMenusOpen] = useState(false)
  const [showMiss, setShowMiss] = useState(false)
  const { toast, say } = useToast()

  const week = view === 'het'
  const days = week ? Array.from({ length: 7 }, (_, i) => addDays(from, i)) : monthDays(month.y, month.m)
  const first = days[0], last = days[days.length - 1]
  const mealSet = useLiveQuery(() => getSetting(db, 'meals', DEFAULT_MEALS), [db]) ?? DEFAULT_MEALS
  const meals = MEAL_ORDER.filter((m) => mealSet.includes(m))
  // a kikapcsolt étkezés fogása megmarad, csak nem látszik és nem számít
  const slots = (useLiveQuery(() => slotsBetween(db, first, last), [db, first, last]) ?? []).filter((s) => mealSet.includes(s.meal))
  const recipes = useLiveQuery(() => listRecipes(db), [db]) ?? []
  const pantry = useLiveQuery(() => listPantry(db), [db]) ?? []
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  const listed = useLiveQuery(async () => listedRefs(await db.list.toArray()), [db]) ?? new Set<string>()
  const menus = useLiveQuery(() => listMenus(db), [db]) ?? []
  const weekSlots = useLiveQuery(() => slotsBetween(db, from, addDays(from, 6)), [db, from]) ?? []

  const nameOf = (id: string) => (id === LEFTOVER ? 'Maradék' : recipes.find((r) => r.id === id)?.name ?? '')
  const slotAt = (date: string, meal: Meal): MenuSlot | undefined => slots.find((s) => s.key === slotKey(date, meal))
  const missing = periodMissing(slots, recipes, pantry, weights)
  // az összesítő sáv fölé ül a lebegő ikon; kinyitva magasabb
  const floatOn = useFloat(showMiss && missing.length ? 300 : 96)
  const isListed = missing.length > 0 && periodListed(missing, listed)
  const what = week ? 'héthez' : 'hónaphoz'
  const dayName = (date: string) => DAY_NAMES[weekdayIndex(date)]

  function go(n: number) {
    setShowMiss(false)
    say('')
    if (week) setFrom(addDays(from, 7 * n))
    else setMonth(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (((m + n) % 12) + 12) % 12 }))
  }

  function pickView(v: 'het' | 'ho') {
    if (v === view) return
    setShowMiss(false)
    if (v === 'ho') setMonth({ y: Number(from.slice(0, 4)), m: Number(from.slice(5, 7)) - 1 })
    else setFrom(weekStart(days.includes(today) ? today : first))
    setView(v)
  }

  async function pick(recipeId: string) {
    if (!open?.meal) return
    const { date, meal } = open
    await setSlot(db, date, meal, recipeId)
    setOpen(null)
    say(`${nameOf(recipeId)} – ${dayName(date)} ${mealName(meal)}`)
  }

  async function clear() {
    if (!open?.meal) return
    const old = await clearSlot(db, open.date, open.meal)
    setOpen(null)
    say('Törölve a menüből', old && { label: 'Visszavonás', run: () => void setSlot(db, old.date, old.meal, old.recipeId) })
  }

  async function toList() {
    const n = await listPeriodMissing(db, first, last, meals)
    setShowMiss(false)
    say(`${n} tétel felkerült a listára`)
  }

  async function onSave(name: string): Promise<boolean> {
    const r = await saveMenu(db, name, from)
    if (r === 'noName') { say('Adj nevet a menünek'); return false }
    if (r === 'empty') { say('Ez a hét még üres, nincs mit menteni'); return false }
    say(`${r.name} elmentve`)
    return true
  }

  async function onLoad(m: SavedMenu) {
    const old = await loadMenu(db, m.id, from)
    setMenusOpen(false)
    setView('het')
    say(`${m.name} betöltve erre a hétre`, { label: 'Visszavonás', run: () => void restoreWeek(db, from, old) })
  }

  async function onDelete(m: SavedMenu) {
    const gone = await deleteMenu(db, m.id)
    say(`${m.name} törölve`, { label: 'Visszavonás', run: () => void restoreMenu(db, gone) })
  }

  const openSlot = open?.meal ? slotAt(open.date, open.meal) : undefined
  return (
    <>
      <div style={{ padding: '28px 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div>
            <h1 className="title" style={{ margin: 0, fontSize: 32 }}>Heti menü</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{week ? rangeLabel(from) : `${month.y}. ${MONTH_NAMES[month.m]}`}</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" aria-label={week ? 'Előző hét' : 'Előző hónap'} onClick={() => go(-1)} style={navBtn}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            </button>
            <button type="button" aria-label={week ? 'Következő hét' : 'Következő hónap'} onClick={() => go(1)} style={navBtn}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div role="tablist" aria-label="Nézet" style={{ flex: 1, display: 'flex', padding: 4, background: '#EFEBE1', borderRadius: 14 }}>
            {([['het', 'Hét'], ['ho', 'Hónap']] as const).map(([v, label]) => {
              const on = v === view
              return (
                <button
                  key={v} type="button" role="tab" aria-selected={on} onClick={() => pickView(v)}
                  style={{ flex: 1, height: 38, border: 0, borderRadius: 11, background: on ? '#FFFFFF' : 'transparent', color: on ? 'var(--ink)' : 'var(--muted)', boxShadow: on ? '0 2px 6px rgba(20,41,34,.12)' : 'none', font: '700 13.5px var(--font-body)', transition: 'background .25s,color .25s' }}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <button
            type="button" aria-label="Mentett menük" onClick={() => { say(''); setShowMiss(false); setMenusOpen(true) }}
            style={{ height: 46, padding: '0 14px', border: '1px solid var(--line2)', borderRadius: 14, background: 'var(--card)', color: 'var(--ink)', font: '700 13.5px var(--font-body)', display: 'flex', alignItems: 'center', gap: 7 }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h9l3 3v15H6z" /><path d="M9 3v5h6" /></svg>
            Menük
          </button>
        </div>
      </div>

      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `14px 20px ${14 + (floatOn ? FLOAT_PAD : 0)}px`, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {week && days.map((date, i) => {
          const isToday = date === today
          return (
            <div key={date} className="pane" style={{ flexShrink: 0, display: 'flex', gap: 12, alignItems: 'stretch' }}>
              <div style={{ width: 44, flexShrink: 0, borderRadius: 14, background: isToday ? 'var(--green)' : '#EFEBE1', color: isToday ? 'var(--bg)' : 'var(--ink)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 600 }}>{DAY_SHORT[i]}</span>
                <span style={{ fontSize: 18, fontWeight: 700 }}>{Number(date.slice(8))}</span>
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {meals.map((m) => {
                  const s = slotAt(date, m)
                  return (
                    <button
                      key={m} type="button" className="slot" onClick={() => { say(''); setShowMiss(false); setOpen({ date, meal: m }) }}
                      style={{ width: '100%', height: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, font: '400 13.5px var(--font-body)', textAlign: 'left' }}
                    >
                      <span style={{ fontSize: 11, color: 'var(--muted)', width: 46 }}>{MEAL_NAME[m]}</span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, color: s ? 'var(--ink)' : '#2F6B4F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s ? nameOf(s.recipeId) : ADD}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
        {!week && (
          <>
            <div className="pane" style={{ flexShrink: 0, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 20, padding: '12px 10px 14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginBottom: 6 }}>
                {DAY_SHORT.map((w) => <span key={w} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>{w}</span>)}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
                {Array.from({ length: weekdayIndex(first) }, (_, i) => <div key={`b${i}`} style={{ height: 54 }} />)}
                {days.map((date) => {
                  const isToday = date === today, at = meals.map((m) => [m, slotAt(date, m)] as const)
                  return (
                    <button
                      key={date} type="button" className="cell" onClick={() => { say(''); setShowMiss(false); setOpen({ date, meal: null }) }}
                      aria-label={`${fmtShortDate(date)}, ${at.map(([m, s]) => `${mealName(m)}: ${s ? nameOf(s.recipeId) : 'nincs'}`).join(', ')}`}
                      style={{ height: 54, padding: 0, border: 0, borderRadius: 12, background: isToday ? 'var(--green)' : at.some(([, s]) => s) ? '#F3F6F1' : 'transparent', color: isToday ? 'var(--bg)' : 'var(--ink)', font: '400 14px var(--font-body)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                    >
                      <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1 }}>{Number(date.slice(8))}</span>
                      <span aria-hidden="true" style={{ display: 'flex', gap: 4 }}>
                        {at.map(([m, s]) => {
                          const c = isToday && m === 'e' ? 'var(--bg)' : MEAL_COLOR[m]
                          return <span key={m} style={{ width: 7, height: 7, borderRadius: 4, boxSizing: 'border-box', background: s ? c : 'transparent', border: `1.5px solid ${s ? c : '#D4CDBD'}` }} />
                        })}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div style={{ flexShrink: 0, display: 'flex', gap: 16, justifyContent: 'center', fontSize: 12, color: 'var(--muted)' }}>
              {meals.map((m) => <span key={m} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: MEAL_COLOR[m] }} />{mealName(m)}</span>)}
              <span>koppints egy napra</span>
            </div>
          </>
        )}
      </div>

      <div style={{ flexShrink: 0, margin: '0 16px 12px', background: 'var(--green)', color: 'var(--bg)', borderRadius: 20, padding: 14, display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 12px 28px rgba(20,41,34,.25)' }}>
        {showMiss && missing.length > 0 && (
          <div className="scr" style={{ maxHeight: 210, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, padding: '2px 4px 6px' }}>
            {missing.map((m) => (
              <div key={`${m.name}-${m.unit}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                <span>{capitalize(m.name)}</span><b>{m.unit ? `${fmtNum(m.qty)} ${m.unit}` : ''}</b>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button" aria-expanded={showMiss && missing.length > 0} onClick={() => { say(''); setShowMiss((x) => !x) }}
            style={{ flex: 1, minWidth: 0, minHeight: 44, border: 0, background: 'transparent', color: 'var(--bg)', textAlign: 'left', padding: '0 0 0 4px', font: '400 14px var(--font-body)' }}
          >
            <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>
              {missing.length ? `${missing.length} tétel hiányzik a ${what}` : slots.length ? `Minden megvan a ${what}` : `Még üres ez a ${week ? 'hét' : 'hónap'}`}
            </span>
            <span style={{ display: 'block', fontSize: 12, color: '#CFE0D5', marginTop: 2 }}>
              {missing.length ? (showMiss ? 'elrejtés' : 'koppints, és megmutatom, mi') : slots.length ? 'nem kell vásárolni' : 'válassz receptet egy naphoz'}
            </span>
          </button>
          {missing.length > 0 && !isListed && (
            <button type="button" onClick={() => void toList()} style={{ height: 44, padding: '0 16px', border: 0, borderRadius: 12, background: 'var(--bg)', color: 'var(--green)', font: '700 13px var(--font-body)' }}>Listára</button>
          )}
          {isListed && (
            <button type="button" onClick={onShowList} style={{ height: 44, padding: '0 14px', border: 0, borderRadius: 12, background: '#DCE8DF', color: 'var(--green)', font: '700 13px var(--font-body)' }}>Megnézem</button>
          )}
        </div>
      </div>

      <Toast toast={toast} lift={90} />
      {open && !open.meal && (
        <DaySheet
          title={`${capitalize(dayName(open.date))}, ${fmtShortDate(open.date)}`} nameOf={nameOf}
          meals={meals} slots={Object.fromEntries(meals.map((m) => [m, slotAt(open.date, m)]))}
          onPick={(meal) => setOpen({ date: open.date, meal })} onClose={() => setOpen(null)}
        />
      )}
      {open?.meal && (
        <SlotSheet
          title={`${capitalize(dayName(open.date))}, ${mealName(open.meal)}`} current={openSlot?.recipeId}
          recipes={recipes} pantry={pantry} weights={weights}
          onPick={(id) => void pick(id)} onClear={() => void clear()} onClose={() => setOpen(null)}
        />
      )}
      {menusOpen && (
        <MenusSheet
          menus={menus} nameOf={(id) => nameOf(id) || undefined}
          hint={`Betöltés ide: ${rangeLabel(from)}${weekSlots.length ? ' · a mostani menüt lecseréli' : ''}`}
          onSave={onSave} onLoad={(m) => void onLoad(m)} onDelete={(m) => void onDelete(m)} onClose={() => setMenusOpen(false)}
        />
      )}
    </>
  )
}
