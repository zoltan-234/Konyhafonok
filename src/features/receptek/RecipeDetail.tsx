import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import type { AppDb, Recipe } from '../../data/db'
import { cookRecipe, undoCook, type CookUndo } from '../../data/cook'
import { addMissingToList, dropRef, listedRefs, recipeRef } from '../../data/list'
import { listPantry } from '../../data/pantry'
import { deleteRecipe, getRecipe, restoreRecipe, saveRecipe, setNote, type DeletedRecipe } from '../../data/recipes'
import { todayIso } from '../../domain/dates'
import { capitalize, fmtNum, fmtShortDate, normalize } from '../../domain/format'
import { fmtIngQty } from '../../domain/recipe-text'
import { ingredientStock, missingItems, scaleQty, type MissingItem } from '../../domain/recipe-stock'
import { addTimer, listTimers } from '../../data/timers'
import { stepTimes } from '../../domain/times'
import { clock, remaining, timerState } from '../../domain/timer'
import { alarmPermission } from '../../platform/alarm'
import { hostOf } from '../../domain/web-recipe'
import { unlockSound } from '../../platform/beep'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { getSetting } from '../../data/settings'
import { useWakeLock } from '../../platform/wake'
import { Sheet } from '../../ui/Sheet'
import { useTimers } from '../idozito/useTimers'
import { Toast, useToast } from '../../ui/Toast'
import { dashedBtn, delBtn, HeadFields, minutesOf, PhotoButtons, saveErrorText, StepsEditor, useBlobUrl, type HeadDraft } from './RecipeEditor'
import { BowlIcon, RecipePhoto } from './RecipePhoto'
import { loadWeights } from '../../data/weights'
import { CATEGORY_TINT } from './recipe-view'

type Tab = 'ing' | 'steps' | 'note'
type Row = { key: string; name: string; q: string; u: string }
type Edit = { head: HeadDraft; rows: Row[]; steps: string[]; photo?: Blob | null }

const mini = { height: 34, padding: '0 10px', border: 0, borderRadius: 10, font: '700 12px var(--font-body)', whiteSpace: 'nowrap', flexShrink: 0 } as const
const EDIT_UNITS = ['db', 'g', 'dkg', 'kg', 'ml', 'dl', 'l', 'ek', 'tk', 'csomag']
const qtyText = (r: Row) => (r.q.trim() ? `${r.q.trim()} ${r.u}` : '')
const newKey = () => crypto.randomUUID()

function toEdit(r: Recipe): Edit {
  return {
    head: { name: r.name, minutesText: r.minutes === null ? '' : String(r.minutes), category: r.category },
    rows: r.ingredients.map((i) => ({ key: newKey(), name: i.name, q: i.qty === null ? '' : fmtNum(i.qty), u: i.unit || 'db' })),
    steps: [...r.steps],
  }
}

type Props = {
  db: AppDb; id: string; onClose(): void
  /** szerkesztés közben true, hogy kilépéskor rá lehessen kérdezni */
  onDirty?(dirty: boolean): void
  /** „Listán ✓ – megnézem”: a Lista fülre visz */
  onShowList?(): void
  /** false: csak nézni lehet (pl. a Mit főzzek? fülről) */
  canEdit?: boolean
  today?: string
  /** az időzítők megnyitása (fejléc gomb, futó lépés-időzítő) */
  onTimers?(): void
  getNow?(): number
  /** a fül látszik-e (a lebegő ikon helyéhez) */
  active?: boolean
}

const TIMER_ICON = <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6" /></svg>
const fmtMin = (m: number) => String(m).replace('.', ',')

export function RecipeDetail({ db, id, onClose, onDirty, onShowList, canEdit = true, today = todayIso(), onTimers, getNow = Date.now, active = true }: Props) {
  const live = useLiveQuery(() => getRecipe(db, id), [db, id])
  const pantry = useLiveQuery(() => listPantry(db), [db]) ?? []
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  const listed = useLiveQuery(async () => listedRefs(await db.list.toArray()), [db]) ?? new Set<string>()
  // a Megfőztem visszavonásához; a nézet elhagyásáig él
  const [cooked, setCooked] = useState<CookUndo | null>(null)
  const [deleted, setDeleted] = useState<DeletedRecipe | null>(null)
  const recipe = live ?? deleted?.recipe
  const [servings, setServings] = useState<number | null>(null)
  // a lista görgetésére a kép keskeny fejlécsávvá csukódik (főzés közben több hely jut a lépéseknek)
  const [compact, setCompact] = useState(false)
  // jegyzetírás közben is összecsukva, hogy a mező a billentyűzet fölé kerüljön
  const [typing, setTyping] = useState(false)
  const [tab, setTab] = useState<Tab>('ing')
  const [edit, setEdit] = useState<Edit | null>(null)
  const [asking, setAsking] = useState(false)
  const { toast, say } = useToast()
  const preview = useBlobUrl(edit?.photo)
  const { timers, now } = useTimers(db, getNow)
  // az alsó sáv (Hiányzók / Megfőztem) fölé ül a lebegő ikon
  const floatOn = useFloat(!edit && tab !== 'note' ? 80 : 0, active)
  const wakeOn = useLiveQuery(() => getSetting(db, 'wake', true), [db]) ?? true
  useWakeLock(active && wakeOn)
  useEffect(() => { onDirty?.(!!edit) }, [edit, onDirty])

  // dupla koppintásra ne induljon két időzítő
  const starting = useRef(false)
  if (!recipe) return null

  async function startStep(step: number, min: number) {
    if (starting.current) return
    starting.current = true
    try {
      // a hangot a koppintásban oldjuk fel; ütemezni csak az engedély után
      const now = getNow()
      unlockSound()
      await alarmPermission()
      // a lista még nem frissült: az adatbázisban nézzük, fut-e már ez a lépés
      const same = (await listTimers(db)).some((x) => x.from?.recipeId === recipe!.id && x.from.step === step && x.from.min === min)
      if (same) return
      await addTimer(db, { name: `${recipe!.name}, ${step}. lépés`, minutes: min, from: { recipeId: recipe!.id, step, min } }, now)
      say(`${fmtMin(min)} perc elindítva`)
    } finally {
      starting.current = false
    }
  }
  function stepButton(step: number, min: number) {
    const t = timers.find((x) => x.from?.recipeId === recipe!.id && x.from.step === step && x.from.min === min)
    const st = t && timerState(t, now), done = st === 'ring'
    const label = !t ? `${fmtMin(min)} perc indítása` : done ? 'Lejárt' : `${t.end ? 'Fut' : 'Szünetel'}: ${clock(remaining(t, now))}`
    return (
      <button
        key={min} type="button" onClick={() => (t ? onTimers?.() : void startStep(step, min))}
        style={{ height: 40, padding: '0 14px 0 11px', border: 0, borderRadius: 12, background: done ? '#FBEDE5' : t ? 'var(--green)' : '#DCE8DF', color: done ? '#97481F' : t ? 'var(--bg)' : 'var(--green)', font: '700 13px var(--font-body)', fontVariantNumeric: 'tabular-nums', display: 'flex', alignItems: 'center', gap: 7, transition: 'background .25s, color .25s' }}
      >
        {TIMER_ICON}{label}
      </button>
    )
  }
  const base = recipe.servings
  const n = servings ?? base

  async function done() {
    if (!edit || !recipe) return
    const r = await saveRecipe(db, {
      id: recipe.id, name: edit.head.name, category: edit.head.category, minutes: minutesOf(edit.head.minutesText), servings: base,
      ingredients: edit.rows.map((x) => ({ name: x.name, qtyText: qtyText(x) })), steps: edit.steps, photo: edit.photo,
    })
    if (!r.ok) return say(saveErrorText(r.error, (t) => edit.rows.find((x) => qtyText(x) === t)?.q ?? t))
    setEdit(null)
    say('Recept elmentve')
  }

  const ref = recipeRef(recipe.id)
  const isListed = (name: string) => listed.has(`${ref}|${normalize(name)}`)
  const missing = cooked ? [] : missingItems(recipe, n, pantry, weights)
  const open = missing.filter((m) => !isListed(m.name))

  async function toList(items: MissingItem[], msg: string) {
    await addMissingToList(db, items, { kind: 'recept', label: recipe!.name, ref })
    say(msg)
  }

  async function offList(name: string) {
    await dropRef(db, ref, normalize(name))
    say(`${name} lekerült a listáról`)
  }

  async function cook() {
    if (cooked) {
      await undoCook(db, cooked)
      setCooked(null)
      return say('Visszavonva, a készlet a régi')
    }
    const r = await cookRecipe(db, recipe!.id, n, today)
    setCooked(r.undo)
    setEdit(null)
    say(r.used.length ? `Levonva a készletből: ${r.used.join(', ')}` : 'Megfőzve, nem volt mit levonni')
  }

  async function doDelete() {
    setAsking(false)
    setEdit(null)
    setDeleted(await deleteRecipe(db, recipe!.id))
  }

  async function undoDelete() {
    if (!deleted) return
    await restoreRecipe(db, deleted)
    setDeleted(null)
    say('Recept visszaállítva')
  }

  if (deleted) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '0 32px', textAlign: 'center' }}>
        <h2 className="title" style={{ margin: 0, fontSize: 25 }}>Recept törölve</h2>
        <div style={{ fontSize: 14.5, lineHeight: 1.5, color: 'var(--muted)' }}>A {recipe.name} már nincs a receptjeid között.</div>
        <button type="button" onClick={() => void undoDelete()} style={{ marginTop: 12, width: '100%', height: 50, border: '1.5px solid var(--green)', borderRadius: 16, background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' }}>Törlés visszavonása</button>
        <button type="button" onClick={onClose} style={{ width: '100%', height: 50, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 14px var(--font-body)' }}>Vissza a receptekhez</button>
      </div>
    )
  }

  const setRow = (key: string, p: Partial<Row>) => edit && setEdit({ ...edit, rows: edit.rows.map((x) => (x.key === key ? { ...x, ...p } : x)) })
  const nextUnit = (u: string) => EDIT_UNITS[(EDIT_UNITS.indexOf(u) + 1) % EDIT_UNITS.length]
  const showPhoto = edit?.photo === null ? undefined : recipe.photoId
  const small = (compact || typing) && !edit
  const backIcon = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
  const timerIcon = <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6" /></svg>
  function onListScroll(el: HTMLElement) {
    // shortcut: a 360 px a kép és a fejrész becsült magassága háromsoros névvel; ha a fejrész tovább nő, mérni kell
    // (ennél kevesebb görgetnivalónál összecsukva nem lenne mit görgetni, és villogna)
    if (!compact && !edit && el.scrollTop > 40 && el.scrollHeight - el.clientHeight > 360) setCompact(true)
    else if (compact && el.scrollTop <= 0) setCompact(false)
  }
  const topBtn = { position: 'absolute', top: 20, height: 44, border: 0, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 } as const

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
      {small && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--line2)', background: 'var(--bg)' }}>
          <button type="button" aria-label="Vissza" onClick={onClose} style={{ width: 44, height: 44, border: 0, borderRadius: 14, background: 'var(--sand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{backIcon}</button>
          <div style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 17, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{recipe.name}</div>
          {onTimers && <button type="button" aria-label="Időzítő" onClick={onTimers} style={{ width: 44, height: 44, border: 0, borderRadius: 14, background: 'var(--sand)', color: '#142922', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{timerIcon}</button>}
        </div>
      )}
      <div style={{ height: small ? 0 : 230, transition: 'height .2s', overflow: 'hidden', flexShrink: 0, position: 'relative' }}>
        {preview
          ? <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <RecipePhoto db={db} photoId={showPhoto} style={{ width: '100%', height: '100%', background: CATEGORY_TINT[recipe.category] }}><BowlIcon size={56} /></RecipePhoto>}
        {!small && <button type="button" aria-label="Vissza" onClick={onClose} style={{ ...topBtn, left: 16, width: 44, background: 'rgba(250,247,240,.92)' }}>
          {backIcon}
        </button>}
        {!small && onTimers && (
          <button type="button" aria-label="Időzítő" onClick={onTimers} style={{ ...topBtn, left: 68, width: 44, background: 'rgba(250,247,240,.92)', color: '#142922' }}>
            {timerIcon}
          </button>
        )}
        {!small && canEdit && <button
          type="button" aria-pressed={!!edit} onClick={() => (edit ? void done() : (setEdit(toEdit(recipe)), setTab(tab === 'note' ? 'ing' : tab)))}
          style={{ ...topBtn, right: 16, padding: '0 14px', gap: 8, background: edit ? 'var(--green)' : 'rgba(250,247,240,.92)', color: edit ? 'var(--bg)' : 'var(--ink)', font: '700 13px var(--font-body)' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16Z" /></svg>
          {edit ? 'Kész' : 'Szerkesztés'}
        </button>}
      </div>

      <div style={{ marginTop: small ? 0 : -24, background: 'var(--bg)', borderRadius: small ? 0 : '24px 24px 0 0', position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '22px 20px 0', gap: 14 }}>
        {edit ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <HeadFields value={edit.head} onChange={(head) => setEdit({ ...edit, head })} />
            <PhotoButtons hasPhoto={!!preview || !!showPhoto} onPhoto={(photo) => setEdit({ ...edit, photo })} onError={say} />
          </div>
        ) : small ? null : (
          <div>
            <h1 className="title" style={{ margin: 0, fontSize: 28 }}>{recipe.name}</h1>
            <div style={{ marginTop: 6, fontSize: 13, color: 'var(--muted)' }}>{[recipe.minutes !== null ? `${recipe.minutes} perc` : null, recipe.category, recipe.url ? hostOf(recipe.url) : 'saját recept'].filter(Boolean).join(' · ')}</div>
          </div>
        )}
        {!edit && !small && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '8px 8px 8px 14px' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Adag</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" className="hit" aria-label="Kevesebb adag" onClick={() => setServings(Math.max(1, n - 1))} style={{ width: 36, height: 36, border: 0, borderRadius: 10, background: 'var(--sand)', font: '600 18px sans-serif', color: 'var(--ink)' }}>−</button>
              <span style={{ width: 32, textAlign: 'center', fontWeight: 700, fontSize: 16 }}>{n}</span>
              <button type="button" className="hit" aria-label="Több adag" onClick={() => setServings(n + 1)} style={{ width: 36, height: 36, border: 0, borderRadius: 10, background: 'var(--green)', font: '600 18px sans-serif', color: 'var(--bg)' }}>+</button>
            </div>
          </div>
        )}
        <div role="tablist" style={{ display: 'flex', gap: 20, borderBottom: '1px solid var(--line2)' }}>
          {([['ing', 'Hozzávalók'], ['steps', 'Elkészítés'], ['note', 'Jegyzet']] as const).filter(([t]) => !edit || t !== 'note').map(([t, label]) => (
            <button
              key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              style={{ border: 0, background: 'none', padding: '0 0 10px', marginBottom: -1, font: '600 14px var(--font-body)', color: tab === t ? 'var(--ink)' : 'var(--muted)', borderBottom: `2.5px solid ${tab === t ? 'var(--green)' : 'transparent'}` }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="scr" role="tabpanel" onScroll={(e) => onListScroll(e.currentTarget)} style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 20 + (floatOn ? FLOAT_PAD : 0) }}>
          {tab === 'ing' && !edit && recipe.ingredients.map((i, k) => {
            const need = scaleQty(i.qty, base, n)
            const st = ingredientStock(i, need, pantry, weights)
            const home = cooked && pantry.find((p) => p.nameKey === normalize(i.name) && p.kind !== 'haztartas')
            const good = st.ok || !!cooked
            const m = missing.find((x) => x.name === i.name)
            const on = !good && isListed(i.name)
            const note = cooked ? `Maradt itthon: ${home && home.qty > 0 ? `${fmtNum(home.qty)} ${home.unit}` : 'semmi'}` : st.note
            return (
              <div key={k} className="row" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--card)', borderRadius: 14, border: '1px solid var(--line)' }}>
                <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 9, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: good ? '#DCE8DF' : '#FBEDE5', color: good ? 'var(--green)' : '#97481F', fontSize: 14, fontWeight: 700 }}>{good ? '✓' : '!'}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{i.name}</div>
                  <div style={{ fontSize: 12, color: good ? 'var(--muted)' : '#97481F' }}>{note}</div>
                </div>
                <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtIngQty({ qty: need, unit: i.unit })}</span>
                {m && !on && (
                  <button type="button" className="hit" onClick={() => void toList([m], `${capitalize(m.text)} felkerült a listára`)} style={{ ...mini, background: '#FBEDE5', color: '#97481F' }}>+ Lista</button>
                )}
                {on && (
                  <button type="button" className="hit" aria-label="Levétel a listáról" onClick={() => void offList(i.name)} style={{ ...mini, background: '#DCE8DF', color: 'var(--green)' }}>Listán ✓</button>
                )}
              </div>
            )
          })}
          {tab === 'ing' && edit && (
            <>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Mennyiségek {base} adagra megadva</div>
              {edit.rows.map((x) => (
                <div key={x.key} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input className="inp" aria-label="Hozzávaló neve" placeholder="Hozzávaló" value={x.name} onChange={(e) => setRow(x.key, { name: e.target.value })} style={{ flex: 1, minWidth: 0, height: 44 }} />
                  <input className="inp" aria-label="Mennyiség" inputMode="decimal" value={x.q} onChange={(e) => setRow(x.key, { q: e.target.value })} style={{ width: 58, height: 44, textAlign: 'center' }} />
                  <button type="button" aria-label="Mértékegység váltása" onClick={() => setRow(x.key, { u: nextUnit(x.u) })} style={{ width: 64, height: 44, flexShrink: 0, border: 0, borderRadius: 10, background: '#DCE8DF', color: 'var(--green)', font: '700 13px var(--font-body)' }}>{x.u}</button>
                  <button type="button" aria-label="Hozzávaló törlése" onClick={() => setEdit({ ...edit, rows: edit.rows.filter((y) => y.key !== x.key) })} style={delBtn}>×</button>
                </div>
              ))}
              <button type="button" onClick={() => setEdit({ ...edit, rows: [...edit.rows, { key: newKey(), name: '', q: '1', u: 'db' }] })} style={dashedBtn}>+ Hozzávaló</button>
            </>
          )}
          {tab === 'steps' && !edit && recipe.steps.map((t, k) => (
            <div key={k} className="row" style={{ flexShrink: 0, display: 'flex', gap: 12, padding: 12, background: 'var(--card)', borderRadius: 14, border: '1px solid var(--line)' }}>
              <span style={{ width: 26, height: 26, borderRadius: 13, background: '#DCE8DF', color: 'var(--green)', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{k + 1}</span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
                <span style={{ fontSize: 14, lineHeight: 1.5 }}>{t}</span>
                {stepTimes(t).map((m) => stepButton(k + 1, m))}
              </div>
            </div>
          ))}
          {tab === 'steps' && !edit && !recipe.steps.length && <div style={{ fontSize: 14, color: 'var(--muted)', padding: '20px 0', textAlign: 'center' }}>Még nincs lépés. A Szerkesztéssel írhatsz.</div>}
          {tab === 'steps' && edit && <StepsEditor steps={edit.steps} onChange={(steps) => setEdit({ ...edit, steps })} />}
          {tab === 'note' && !edit && <NoteBox db={db} recipe={recipe} onTyping={setTyping} />}
          {edit && (
            <button
              type="button" onClick={() => { say(''); setAsking(true) }}
              style={{ flexShrink: 0, height: 48, marginTop: 10, border: 0, borderRadius: 12, background: '#FBEDE5', color: '#97481F', font: '700 14px var(--font-body)' }}
            >
              Recept törlése
            </button>
          )}
        </div>
      </div>

      {!edit && tab !== 'note' && (
        <div style={{ flexShrink: 0, padding: '12px 20px 14px', background: 'var(--bg)', borderTop: '1px solid var(--line)', display: 'flex', gap: 10 }}>
          {open.length > 0 && (
            <button
              type="button" onClick={() => void toList(open, `Listára került: ${open.map((x) => x.text).join(', ')}`)}
              style={{ flex: 1, height: 50, borderRadius: 16, border: '1.5px solid var(--green)', background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' }}
            >
              Hiányzók a listára ({open.length})
            </button>
          )}
          {missing.length > 0 && !open.length && (
            <button type="button" onClick={onShowList} style={{ flex: 1, height: 50, border: 0, borderRadius: 16, background: '#DCE8DF', color: 'var(--green)', font: '700 14px var(--font-body)' }}>
              Listán ✓ – megnézem
            </button>
          )}
          <button type="button" onClick={() => void cook()} style={{ flex: 1, height: 50, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 14px var(--font-body)' }}>
            {cooked ? 'Visszavonás' : 'Megfőztem ✓'}
          </button>
        </div>
      )}
      <Toast toast={toast} lift={!edit && tab !== 'note' ? 0 : -70} />
      <Sheet
        open={asking} title="Biztos törlöd a receptet?" onClose={() => setAsking(false)}
        footer={
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => setAsking(false)} style={{ flex: 1, height: 50, border: 0, borderRadius: 16, background: 'var(--sand)', color: 'var(--ink)', font: '700 14px var(--font-body)' }}>Mégse</button>
            <button type="button" onClick={() => void doDelete()} style={{ flex: 1, height: 50, border: 0, borderRadius: 16, background: '#97481F', color: '#FFFFFF', font: '700 14px var(--font-body)' }}>Törlés</button>
          </div>
        }
      >
        <div style={{ fontSize: 14.5, lineHeight: 1.5, color: 'var(--muted)' }}>A {recipe.name} a hozzávalókkal, a lépésekkel, a jegyzeteddel és a fotóval együtt törlődik.</div>
      </Sheet>
    </div>
  )
}

/** Saját jegyzet: gépelés közben fél másodperc múlva ment, bezáráskor is. */
function NoteBox({ db, recipe, onTyping }: { db: AppDb; recipe: Recipe; onTyping(on: boolean): void }) {
  const [note, setText] = useState(recipe.note)
  const pending = useRef<string | null>(null)
  useEffect(() => {
    if (note === recipe.note) return
    pending.current = note
    const t = setTimeout(() => { pending.current = null; void setNote(db, recipe.id, note) }, 500)
    return () => clearTimeout(t)
  }, [note, db, recipe.id, recipe.note])
  useEffect(() => () => { if (pending.current !== null) void setNote(db, recipe.id, pending.current) }, [db, recipe.id])
  return (
    <div className="row" style={{ flexShrink: 0, padding: 14, background: '#FFF6DF', borderRadius: 14, border: '1px solid #F0E2B8' }}>
      <label htmlFor="note" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Saját jegyzetem</label>
      <textarea
        id="note" value={note} onChange={(e) => setText(e.target.value)} onFocus={() => onTyping(true)} onBlur={() => onTyping(false)} placeholder="Írj ide bármit az elkészítéshez…"
        style={{ display: 'block', width: '100%', height: 120, boxSizing: 'border-box', border: 0, padding: 0, resize: 'none', background: 'transparent', color: 'var(--ink)', font: '400 14px/1.5 var(--font-body)', outline: 0 }}
      />
      <div style={{ marginTop: 8, fontSize: 12, color: '#6B5C2E' }}>Utoljára főzve: {recipe.lastCooked ? fmtShortDate(recipe.lastCooked) : 'még nem'}</div>
    </div>
  )
}
