import type { Tool } from '../../App'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { AppDb } from '../../data/db'
import { listPantry } from '../../data/pantry'
import { listRecipes } from '../../data/recipes'
import { haveCount } from '../../domain/recipe-stock'
import { Chip } from '../../ui/Chip'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { BowlIcon, RecipePhoto } from './RecipePhoto'
import { loadWeights } from '../../data/weights'
import { CATEGORY_TINT, FILTERS, filterRecipes, haveLabel, recipeMeta, type RecipeFilter } from './recipe-view'
import { normalizeUrl } from '../../domain/web-recipe'
import { Toast, useToast } from '../../ui/Toast'

const headBtn = { width: 44, height: 44, borderRadius: 14, background: 'var(--card)', border: '1px solid var(--line2)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, color: 'var(--ink)' } as const

export function RecipeList({ db, onOpen, onNew, onTool, onImport, active = true }: {
  db: AppDb; onOpen(id: string): void; onNew(): void; onTool?(t: Tool): void
  /** a Netről nézet linkdobozából: a normalizált link */
  onImport?(url: string): void
  active?: boolean
}) {
  const floatOn = useFloat(0, active)
  const recipes = useLiveQuery(() => listRecipes(db), [db])
  const pantry = useLiveQuery(() => listPantry(db), [db])
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<RecipeFilter>('Mind')
  const [web, setWeb] = useState(false)
  const [link, setLink] = useState('')
  const { toast, say } = useToast()
  const all = recipes ?? []
  const mine = all.filter((r) => !!r.url === web)
  const shown = filterRecipes(mine, cat, q)
  const own = all.filter((r) => !r.url).length

  function pull() {
    if (!link.trim()) return say('Előbb illeszd be a recept linkjét')
    const url = normalizeUrl(link)
    if (!url) return say('Ez nem tűnik linknek. Így nézzen ki: nosalty.hu/recept/…')
    say(''); setLink('')
    onImport?.(url)
  }
  const tab = (on: boolean) => ({ flex: 1, height: 40, border: 0, borderRadius: 11, font: '600 14px var(--font-body)', transition: 'all .25s', background: on ? '#FFFFFF' : 'transparent', color: on ? 'var(--ink)' : 'var(--muted)', boxShadow: on ? '0 2px 8px rgba(20,41,34,.08)' : 'none' })
  return (
    <>
      <div style={{ padding: '28px 20px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h1 className="title" style={{ margin: 0, fontSize: 32 }}>Receptek</h1>
          <div style={{ display: 'flex', gap: 8 }}>
          {onTool && (
            <button type="button" aria-label="Időzítő" onClick={() => onTool('idozito')} style={headBtn}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6" /></svg>
            </button>
          )}
          {onTool && (
            <button type="button" aria-label="Átváltó" onClick={() => onTool('atvalto')} style={headBtn}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" /></svg>
            </button>
          )}
          <button
            type="button" aria-label="Új recept" onClick={onNew}
            style={{ width: 44, height: 44, border: 0, borderRadius: 14, background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FAF7F0" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          {onTool && (
            <button type="button" aria-label="Beállítások" onClick={() => onTool('beallitasok')} style={headBtn}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
            </button>
          )}
          </div>
        </div>
        <div role="tablist" style={{ display: 'flex', background: '#EFEBE1', borderRadius: 14, padding: 4 }}>
          <button type="button" role="tab" aria-selected={!web} onClick={() => setWeb(false)} style={tab(!web)}>Saját · {own}</button>
          <button type="button" role="tab" aria-selected={web} onClick={() => setWeb(true)} style={tab(web)}>Netről · {all.length - own}</button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, height: 46, padding: '0 14px', background: 'var(--card)', border: '1px solid var(--line2)', borderRadius: 14 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5E6B64" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search" aria-label="Keresés" placeholder="Keresés receptre vagy hozzávalóra" value={q} onChange={(e) => setQ(e.target.value)}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', font: '400 14px var(--font-body)', color: 'var(--ink)' }}
          />
        </label>
        <div className="scr" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
          {FILTERS.map((c) => <Chip key={c} label={c} on={c === cat} onClick={() => setCat(c)} />)}
        </div>
      </div>
      {web && (
        <div style={{ margin: '16px 20px 0', padding: 14, background: '#E6EEE8', borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>Recept behúzása linkről</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              aria-label="Recept linkje" placeholder="Illeszd be a recept linkjét…" value={link} inputMode="url"
              onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') pull() }}
              style={{ flex: 1, minWidth: 0, height: 44, boxSizing: 'border-box', border: '1px solid #C9D8CE', borderRadius: 12, padding: '0 12px', font: '400 13px var(--font-body)', background: '#FFFFFF', color: 'var(--ink)' }}
            />
            <button type="button" onClick={pull} style={{ height: 44, padding: '0 14px', border: 0, borderRadius: 12, background: 'var(--green)', color: 'var(--bg)', font: '600 13px var(--font-body)' }}>Behúzás</button>
          </div>
        </div>
      )}
      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `16px 20px ${16 + (floatOn ? FLOAT_PAD : 0)}px`, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {shown.map((r) => {
          const h = haveLabel(haveCount(r, pantry ?? [], weights))
          return (
            <button
              key={r.id} type="button" className="card" aria-label={r.name} onClick={() => onOpen(r.id)}
              style={{ flexShrink: 0, display: 'flex', gap: 14, padding: 10, background: 'var(--card)', borderRadius: 20, border: '1px solid var(--line)', textAlign: 'left', font: 'inherit', color: 'inherit' }}
            >
              <RecipePhoto db={db} photoId={r.photoId} style={{ width: 84, height: 84, borderRadius: 14, background: CATEGORY_TINT[r.category] }}><BowlIcon /></RecipePhoto>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, minWidth: 0 }}>
                <div className="title" style={{ fontSize: 18 }}>{r.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{recipeMeta(r)}</div>
                {pantry && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, height: 6, borderRadius: 3, background: '#EFEBE1', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: h.pct, background: h.color, borderRadius: 3 }} />
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: h.color }}>{h.text}</span>
                  </div>
                )}
              </div>
            </button>
          )
        })}
        {recipes && !recipes.length && (
          <div style={{ padding: '60px 12px', textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>Még nincs recepted. Koppints a + gombra.</div>
        )}
        {recipes && recipes.length > 0 && web && !mine.length && (
          <div style={{ padding: '40px 12px', textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>Még nincs netes recepted. Illeszd be fent egy recept linkjét.</div>
        )}
        {mine.length > 0 && !shown.length && (
          <div style={{ padding: '28px 12px', textAlign: 'center', color: 'var(--muted)', fontSize: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            Nincs ilyen recept.
            <button type="button" onClick={() => { setQ(''); setCat('Mind') }} style={{ height: 44, padding: '0 16px', border: 0, borderRadius: 12, background: '#DCE8DF', color: 'var(--green)', font: '700 13px var(--font-body)' }}>Szűrők törlése</button>
          </div>
        )}
      </div>
      <Toast toast={toast} />
    </>
  )
}
