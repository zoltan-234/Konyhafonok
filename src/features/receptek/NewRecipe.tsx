import { useEffect, useRef, useState } from 'react'
import type { AppDb, Recipe } from '../../data/db'
import { saveRecipe } from '../../data/recipes'
import { DEFAULT_SERVINGS, getSetting } from '../../data/settings'
import { CATEGORIES, type Category } from '../../domain/categories'
import { fmtIngQty, parseQtyText, parseRecipe, pieceHint } from '../../domain/recipe-text'
import { Capacitor } from '@capacitor/core'
import { resizeImage, takePhoto } from '../../platform/photo'
import { fetchImage as webFetchImage, fetchPage as webFetchPage } from '../../platform/web'
import { normalizeUrl, readRecipeHtml } from '../../domain/web-recipe'
import { Chip } from '../../ui/Chip'
import { Toast, useToast } from '../../ui/Toast'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { loadWeights } from '../../data/weights'
import { useLiveQuery } from 'dexie-react-hooks'
import { dashedBtn, delBtn, minutesOf, saveErrorText, StepsEditor, useBlobUrl } from './RecipeEditor'

type Mode = 'hand' | 'paste' | 'link'
type Row = { key: string; name: string; qtyText: string }
type Draft = { name: string; servings: number; minutesText: string; category: Category; rows: Row[]; steps: string[]; photo: Blob | null }

const newKey = () => crypto.randomUUID()
const blank = (servings = DEFAULT_SERVINGS): Draft => ({
  name: '', servings, minutesText: '', category: 'Főétel', photo: null,
  rows: [0, 1, 2].map(() => ({ key: newKey(), name: '', qtyText: '' })), steps: [''],
})

type Props = {
  db: AppDb; onClose(): void; onOpen(id: string): void; onDirty?(dirty: boolean): void
  /** a Netről fül linkje: Linkről módban nyílik, és rögtön behúzza */
  url?: string
  fetchPage?(url: string): Promise<string>
  fetchImage?(url: string): Promise<Blob | null>
}

export function NewRecipe({ db, onClose, onOpen, onDirty, url, fetchPage = webFetchPage, fetchImage = webFetchImage }: Props) {
  const [mode, setMode] = useState<Mode>(url ? 'link' : 'paste')
  const [link, setLink] = useState(url ?? '')
  const [pulling, setPulling] = useState(false)
  // a behúzott recept linkje, mentéskor ez kerül a receptre
  const [pulled, setPulled] = useState<string | null>(null)
  const [view, setView] = useState<'input' | 'editor' | 'saved'>('input')
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<Draft>(blank)
  const servings = useLiveQuery(() => getSetting(db, 'servings', DEFAULT_SERVINGS), [db]) ?? DEFAULT_SERVINGS
  const [saved, setSaved] = useState<Recipe | null>(null)
  const { toast, say } = useToast()
  const preview = useBlobUrl(draft.photo)
  const file = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const dirty = view === 'editor' || (view === 'input' && !!text.trim())
  const floatOn = useFloat(view === 'editor' ? 80 : 0)
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  useEffect(() => { onDirty?.(dirty) }, [dirty, onDirty])
  useEffect(() => { if (view === 'editor') busy.current = false }, [view])
  const started = useRef(false)
  useEffect(() => {
    if (url && !started.current) { started.current = true; void pull() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])
  const set = (p: Partial<Draft>) => setDraft((x) => ({ ...x, ...p }))
  const setRow = (key: string, p: Partial<Row>) => setDraft((x) => ({ ...x, rows: x.rows.map((r) => (r.key === key ? { ...r, ...p } : r)) }))

  function pick(m: Mode) {
    say('')
    setMode(m)
    if (m === 'hand') { setDraft(blank(servings)); setView('editor') } else setView('input')
  }

  async function pull() {
    if (pulling) return
    const u = normalizeUrl(link)
    if (!u) return say('Illessz be egy linket, pl. nosalty.hu/recept/…')
    say('')
    setLink(u)
    setPulling(true)
    try {
      let html: string
      try {
        html = await fetchPage(u)
      } catch {
        return say('Nem sikerült letölteni az oldalt. Van internet?')
      }
      const r = readRecipeHtml(html)
      if (!r) return say('Ezen az oldalon nem találtam receptet. Másold be a szövegét a Beillesztés fülön.')
      let photo: Blob | null = null
      if (r.imageUrl) {
        // az oldalon belüli („/kepek/x.jpg”) link is: az oldal címéhez képest
        try {
          const img = await fetchImage(new URL(r.imageUrl, u).href)
          photo = img && (await resizeImage(img))
        } catch { /* hibás képcím vagy kép: a recept kép nélkül is jó */ }
      }
      setDraft({
        ...blank(), name: r.title, servings: r.servings, minutesText: r.minutes ? String(r.minutes) : '', steps: r.steps, photo,
        rows: r.ingredients.map((i) => ({ key: newKey(), name: i.name, qtyText: i.qty === null ? '' : fmtIngQty(i) })),
      })
      setPulled(u)
      setView('editor')
    } finally {
      setPulling(false)
    }
  }

  function recognise() {
    if (!text.trim()) return say('Előbb másold be a recept szövegét')
    const r = parseRecipe(text)
    if (!r.ingredients.length && !r.steps.length) return say('Ebben nem találtam hozzávalót vagy lépést')
    setDraft({
      ...blank(), name: r.title, servings: r.servings, steps: r.steps,
      rows: r.ingredients.map((i) => ({ key: newKey(), name: i.name, qtyText: i.qty === null ? '' : fmtIngQty(i) })),
    })
    setView('editor')
    say(r.found ? 'Felismerve, nézd át mentés előtt' : 'Nem volt benne adagszám, 4-re állítottam')
  }

  async function save() {
    // dupla koppintás ellen: a második koppintás már a mentés közben jön
    if (busy.current) return
    busy.current = true
    let ok = false
    try {
      ok = await doSave()
    } finally {
      // sikeres mentés után zárva marad, amíg újra a szerkesztő nem nyílik (a késői második koppintás se mentsen)
      if (!ok) busy.current = false
    }
  }

  async function doSave(): Promise<boolean> {
    const r = await saveRecipe(db, {
      name: draft.name, category: draft.category, minutes: minutesOf(draft.minutesText), servings: draft.servings,
      ingredients: draft.rows.map((x) => ({ name: x.name, qtyText: x.qtyText })), steps: draft.steps, photo: draft.photo ?? undefined,
      ...(mode === 'link' && pulled ? { url: pulled } : {}),
    })
    if (!r.ok) { say(saveErrorText(r.error)); return false }
    say('')
    setSaved(r.recipe)
    setView('saved')
    return true
  }

  // telefonon a rendszer kamera/galéria választója
  async function camera() {
    try {
      const b = await takePhoto()
      if (b) set({ photo: b })
    } catch {
      say('Ezt a képet nem tudtam beolvasni')
    }
  }

  async function photo(f: File | undefined) {
    if (!f) return
    try {
      set({ photo: await resizeImage(f) })
    } catch {
      say('Ezt a képet nem tudtam beolvasni')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  const sq = { width: 36, height: 36, border: 0, borderRadius: 10, font: '600 17px sans-serif', color: 'var(--ink)' } as const
  const big = { flex: 1, height: 50, borderRadius: 16, font: '700 14px var(--font-body)' } as const
  const named = draft.rows.filter((x) => x.name.trim()).length

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <div style={{ padding: '24px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" aria-label="Vissza" onClick={onClose} style={{ width: 44, height: 44, border: '1px solid var(--line2)', borderRadius: 14, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <h1 className="title" style={{ margin: 0, fontSize: 26 }}>Új recept</h1>
      </div>
      {view !== 'saved' && (
        <div role="tablist" style={{ margin: '16px 20px 0', display: 'flex', background: '#EFEBE1', borderRadius: 14, padding: 4 }}>
          {([['hand', 'Kézzel'], ['paste', 'Beillesztés'], ['link', 'Linkről']] as const).map(([m, label]) => (
            <button
              key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => pick(m)}
              style={{ flex: 1, height: 40, border: 0, borderRadius: 11, background: mode === m ? '#FFFFFF' : 'transparent', color: mode === m ? 'var(--ink)' : 'var(--muted)', boxShadow: mode === m ? '0 2px 8px rgba(20,41,34,.08)' : 'none', font: '600 13px var(--font-body)' }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `16px 20px ${20 + (floatOn ? FLOAT_PAD : 0)}px`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {view === 'input' && mode === 'link' && (
          <>
            <label htmlFor="link" style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>A recept linkje</label>
            <input
              id="link" className="inp" inputMode="url" placeholder="pl. nosalty.hu/recept/…" value={link}
              onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void pull() }}
              style={{ flexShrink: 0, height: 52, boxSizing: 'border-box', borderRadius: 16, padding: '0 14px', font: '400 14px var(--font-body)' }}
            />
            <button type="button" disabled={pulling} onClick={() => void pull()} style={{ flexShrink: 0, height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', opacity: pulling ? 0.6 : 1, font: '700 14px var(--font-body)' }}>{pulling ? 'Behúzás…' : 'Behúzás'}</button>
            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--muted)' }}>A hozzávalókat, a lépéseket és a képet behúzom, mentés előtt átnézheted.</div>
          </>
        )}
        {view === 'input' && mode !== 'link' && (
          <>
            <label htmlFor="paste" style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Másold be ide az egész receptet, az app szétszedi</label>
            <textarea
              id="paste" className="inp" value={text} onChange={(e) => setText(e.target.value)}
              style={{ flexShrink: 0, height: 330, resize: 'none', borderRadius: 16, padding: 14, font: '400 13.5px/1.55 var(--font-body)' }}
            />
            <button type="button" onClick={recognise} style={{ flexShrink: 0, height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 14px var(--font-body)' }}>Felismerés</button>
            <button type="button" onClick={() => setText('')} style={{ flexShrink: 0, height: 44, border: 0, background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' }}>Szöveg törlése</button>
          </>
        )}

        {view === 'editor' && (
          <>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              {mode === 'hand' ? 'Töltsd ki, amit tudsz' : `${named} hozzávaló · ${draft.steps.filter((s) => s.trim()).length} lépés – minden mező javítható`}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input ref={file} type="file" accept="image/*" aria-label="Fotó választása" hidden onChange={(e) => void photo(e.target.files?.[0])} />
              <button
                type="button" aria-label={draft.photo ? 'Másik fotó' : 'Fotó hozzáadása'} onClick={() => (Capacitor.isNativePlatform() ? void camera() : file.current?.click())}
                style={{ width: 76, height: 76, flexShrink: 0, padding: 0, border: 0, borderRadius: 16, background: '#E6EEE8', color: 'var(--green)', font: '600 11px var(--font-body)', overflow: 'hidden' }}
              >
                {preview ? <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '+ Kép'}
              </button>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input className="inp" aria-label="Recept neve" placeholder="Recept neve" value={draft.name} onChange={(e) => set({ name: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', height: 40, fontWeight: 700 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
                  <span style={{ flex: 1 }}>Adag</span>
                  <button type="button" className="hit" aria-label="Kevesebb adag" onClick={() => set({ servings: Math.max(1, draft.servings - 1) })} style={{ ...sq, background: 'var(--sand)' }}>−</button>
                  <span style={{ minWidth: 22, textAlign: 'center', fontSize: 15, fontWeight: 700 }}>{draft.servings}</span>
                  <button type="button" className="hit" aria-label="Több adag" onClick={() => set({ servings: draft.servings + 1 })} style={{ ...sq, background: '#DCE8DF' }}>+</button>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <input className="inp" aria-label="Idő percben" inputMode="numeric" placeholder="–" value={draft.minutesText} onChange={(e) => set({ minutesText: e.target.value })} style={{ width: 56, height: 36, textAlign: 'center' }} />
              <span style={{ fontSize: 13, color: 'var(--muted)', marginRight: 6 }}>perc</span>
              {CATEGORIES.map((c) => <Chip key={c} label={c} on={c === draft.category} onClick={() => set({ category: c })} />)}
            </div>
            <h2 style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 700 }}>Hozzávalók</h2>
            {draft.rows.map((x) => {
              const q = parseQtyText(x.qtyText)
              const hint = q ? pieceHint({ name: x.name, ...q }, weights) : ''
              return (
                <div key={x.key} style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="inp" aria-label="Hozzávaló" placeholder="Hozzávaló" value={x.name} onChange={(e) => setRow(x.key, { name: e.target.value })} style={{ flex: 1, minWidth: 0, height: 42 }} />
                    <input className="inp" aria-label="Mennyiség" placeholder="pl. 2 db" value={x.qtyText} onChange={(e) => setRow(x.key, { qtyText: e.target.value })} style={{ width: 112, height: 42 }} />
                    <button type="button" aria-label="Hozzávaló törlése" onClick={() => set({ rows: draft.rows.filter((y) => y.key !== x.key) })} style={{ ...delBtn, width: 38, height: 42 }}>×</button>
                  </div>
                  {hint && <div style={{ fontSize: 11.5, color: 'var(--muted)', paddingLeft: 4 }}>{hint}</div>}
                </div>
              )
            })}
            <button type="button" onClick={() => set({ rows: [...draft.rows, { key: newKey(), name: '', qtyText: '' }] })} style={dashedBtn}>+ Hozzávaló</button>
            <h2 style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 700 }}>Elkészítés</h2>
            <StepsEditor steps={draft.steps} onChange={(steps) => set({ steps })} label="Lépés" height={66} />
          </>
        )}

        {view === 'saved' && saved && (
          <div style={{ marginTop: 90, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
            <div className="title" style={{ fontSize: 24 }}>{saved.name}</div>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>{saved.servings} adag · {saved.ingredients.length} hozzávaló · {saved.steps.length} lépés elmentve</div>
            <button type="button" onClick={() => onOpen(saved.id)} style={{ ...big, flex: 'none', width: '100%', height: 52, border: 0, background: 'var(--green)', color: 'var(--bg)' }}>Recept megnyitása</button>
            <button type="button" onClick={onClose} style={{ ...big, flex: 'none', width: '100%', border: '1.5px solid var(--green)', background: 'transparent', color: 'var(--green)' }}>Vissza a receptekhez</button>
            <button type="button" onClick={() => { setText(''); setMode('paste'); setView('input') }} style={{ ...big, flex: 'none', width: '100%', border: 0, background: 'transparent', color: 'var(--green)' }}>Még egy recept</button>
          </div>
        )}
      </div>

      {view === 'editor' && (
        <div style={{ display: 'flex', gap: 10, padding: '12px 20px 14px', borderTop: '1px solid var(--line)' }}>
          <button type="button" onClick={() => (mode === 'hand' ? setDraft(blank(servings)) : setView('input'))} style={{ ...big, border: '1.5px solid var(--green)', background: 'transparent', color: 'var(--green)' }}>{mode === 'hand' ? 'Ürítés' : 'Vissza'}</button>
          <button type="button" onClick={() => void save()} style={{ ...big, border: 0, background: 'var(--green)', color: 'var(--bg)' }}>Mentés</button>
        </div>
      )}
      <Toast toast={toast} lift={view === 'editor' ? -10 : -70} />
    </div>
  )
}
