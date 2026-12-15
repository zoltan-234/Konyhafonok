import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db as defaultDb, type AppDb, type Recipe } from '../../data/db'
import { addMissingToList, dropRef, listedRefs, recipeRef } from '../../data/list'
import { clearSlot, setSlot, slotsBetween } from '../../data/menu'
import { listPantry } from '../../data/pantry'
import { listRecipes } from '../../data/recipes'
import { todayIso } from '../../domain/dates'
import { normalize } from '../../domain/format'
import { rankRecipes, type Ranked } from '../../domain/suggest'
import { onBack } from '../../platform/back'
import { Toast, useToast } from '../../ui/Toast'
import { RecipeDetail } from '../receptek/RecipeDetail'
import { BowlIcon, RecipePhoto } from '../receptek/RecipePhoto'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { loadWeights } from '../../data/weights'
import { CATEGORY_TINT } from '../receptek/recipe-view'

const h2 = { margin: 0, fontSize: 16, fontWeight: 700 } as const
const sectionHead = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 } as const
const card = { background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18 } as const

/** Mit főzzek? – ami itthon van, abból; „Ezt főzöm ma” a mai vacsorához. Receptre koppintva a részletek (csak nézni). */
export function AjanloScreen({ db = defaultDb, today = todayIso(), onShowList }: { db?: AppDb; today?: string; onShowList?(): void }) {
  const recipes = useLiveQuery(() => listRecipes(db), [db])
  const pantry = useLiveQuery(() => listPantry(db), [db]) ?? []
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  const listed = useLiveQuery(async () => listedRefs(await db.list.toArray()), [db]) ?? new Set<string>()
  const todays = useLiveQuery(() => slotsBetween(db, today, today), [db, today]) ?? []
  const [heroIdx, setHeroIdx] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const { toast, say } = useToast()
  const floatOn = useFloat()
  useEffect(() => (openId ? onBack(() => setOpenId(null)) : undefined), [openId])

  if (openId) return <RecipeDetail key={openId} db={db} id={openId} onClose={() => setOpenId(null)} canEdit={false} onShowList={onShowList} today={today} />
  if (!recipes) return null

  const { ready, almost, rest } = rankRecipes(recipes, pantry, weights)
  const hero = ready.length ? ready[heroIdx % ready.length] : undefined
  const planned = !!hero && todays.some((s) => s.meal === 'v' && s.recipeId === hero.id)
  // hosszú (linkről behúzott) recepteknél se nőjön óriásira: legfeljebb 3 név, a többi számmal
  const missText = (r: Ranked) => r.missing.slice(0, 3).map((m) => m.text).join(', ') + (r.missing.length > 3 ? ` + még ${r.missing.length - 3}` : '')
  const onList = (r: Ranked) => r.missing.every((m) => listed.has(`${recipeRef(r.recipe.id)}|${normalize(m.name)}`))
  const open = (r: Recipe) => { say(''); setOpenId(r.id) }

  async function plan(r: Recipe) {
    if (planned) {
      await clearSlot(db, today, 'v')
      return say(`${r.name} lekerült a heti menüről`)
    }
    await setSlot(db, today, 'v', r.id)
    say(`${r.name} bekerült a mai vacsorához`)
  }

  async function toggleList(r: Ranked) {
    const ref = recipeRef(r.recipe.id)
    if (onList(r)) {
      await dropRef(db, ref)
      return say(`Lekerült a listáról: ${missText(r)}`)
    }
    await addMissingToList(db, r.missing.filter((m) => !listed.has(`${ref}|${normalize(m.name)}`)), { kind: 'recept', label: r.recipe.name, ref })
    say(`Listára került: ${missText(r)}`)
  }

  const row = (r: Ranked, withList: boolean) => {
    const on = withList && onList(r)
    return (
      <div key={r.recipe.id} className="card" style={{ ...card, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 10px 10px 12px' }}>
        <button type="button" aria-label={r.recipe.name} onClick={() => open(r.recipe)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, border: 0, padding: 0, background: 'none', color: 'var(--ink)', textAlign: 'left', font: '400 14px var(--font-body)' }}>
          <RecipePhoto db={db} photoId={r.recipe.photoId} style={{ width: 48, height: 48, borderRadius: 12, background: CATEGORY_TINT[r.recipe.category] }}><BowlIcon size={22} /></RecipePhoto>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 700, fontSize: 14.5 }}>{r.recipe.name}</span>
            <span style={{ display: 'block', fontSize: 12, color: '#97481F', marginTop: 2 }}>Hiányzik: {missText(r)}</span>
          </span>
        </button>
        {withList && (
          <button
            type="button" aria-pressed={on} onClick={() => void toggleList(r)}
            style={{ height: 38, padding: '0 12px', border: 0, borderRadius: 10, background: on ? '#DCE8DF' : 'var(--green)', color: on ? 'var(--green)' : 'var(--bg)', font: '700 12px var(--font-body)', whiteSpace: 'nowrap', transition: 'all .2s' }}
          >
            {on ? 'listán ✓' : '+ Lista'}
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `28px 20px ${16 + (floatOn ? FLOAT_PAD : 0)}px`, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h1 className="title" style={{ margin: 0, fontSize: 32 }}>Mit főzzek?</h1>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Ami itthon van, abból – saját receptek</div>
        </div>
        {!recipes.length && <div style={{ padding: '28px 12px', textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>Még nincs recepted. A Receptek fülön vehetsz fel.</div>}
        {recipes.length > 0 && (hero ? (
          <div style={{ flexShrink: 0, background: 'var(--green)', color: 'var(--bg)', borderRadius: 22, padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#A9C7B4' }}>Most azonnal megy</div>
              {ready.length > 1 && (
                <button type="button" onClick={() => { say(''); setHeroIdx((i) => i + 1) }} style={{ height: 36, padding: '0 12px', border: 0, borderRadius: 11, background: 'rgba(250,247,240,.16)', color: 'var(--bg)', font: '700 12.5px var(--font-body)' }}>Mást mutass</button>
              )}
            </div>
            <h2 className="title" style={{ margin: '6px 0 0', fontSize: 24 }}>
              <button type="button" onClick={() => open(hero)} style={{ border: 0, padding: 0, background: 'none', color: 'var(--bg)', font: 'inherit', textAlign: 'left' }}>{hero.name}</button>
            </h2>
            <div style={{ fontSize: 13, color: '#CFE0D5', marginTop: 4 }}>{hero.minutes ? `${hero.minutes} perc · ` : ''}minden hozzávaló itthon van</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
              {hero.ingredients.slice(0, 3).map((i) => <span key={i.name} style={{ fontSize: 12, padding: '4px 10px', borderRadius: 8, background: 'rgba(250,247,240,.14)' }}>{i.name.toLowerCase()}</span>)}
            </div>
            <button
              type="button" onClick={() => void plan(hero)}
              style={{ marginTop: 14, width: '100%', height: 46, border: 0, borderRadius: 14, background: planned ? '#DCE8DF' : 'var(--bg)', color: 'var(--green)', font: '700 14px var(--font-body)', transition: 'all .25s' }}
            >
              {planned ? 'A mai vacsora ✓' : 'Ezt főzöm ma'}
            </button>
          </div>
        ) : (
          <div style={{ ...card, flexShrink: 0, padding: 16, fontSize: 14, color: 'var(--muted)', lineHeight: 1.5 }}>Most egyik recepthez sincs meg minden. Nézd meg, mi hiányzik keveset.</div>
        ))}
        {ready.length > 1 && (
          <>
            <div style={sectionHead}><h2 style={h2}>Minden megvan</h2><span style={{ fontSize: 13, color: 'var(--muted)' }}>{ready.length} recept</span></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {ready.filter((r) => r !== hero).map((r) => (
                <button key={r.id} type="button" className="card" aria-label={r.name} onClick={() => open(r)} style={{ ...card, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, color: 'var(--ink)', textAlign: 'left', font: '400 14px var(--font-body)' }}>
                  <RecipePhoto db={db} photoId={r.photoId} style={{ width: '100%', height: 78, borderRadius: 12, background: CATEGORY_TINT[r.category] }}><BowlIcon /></RecipePhoto>
                  <span className="title" style={{ fontSize: 16 }}>{r.name}</span>
                  <span style={{ fontSize: 12, color: '#2F6B4F', fontWeight: 600 }}>{r.minutes ? `${r.minutes} perc · ` : ''}minden megvan</span>
                </button>
              ))}
            </div>
          </>
        )}
        {almost.length > 0 && (
          <>
            <div style={sectionHead}><h2 style={h2}>1–2 dolog hiányzik</h2><span style={{ fontSize: 13, color: 'var(--muted)' }}>{almost.length} recept</span></div>
            {almost.map((r) => row(r, true))}
          </>
        )}
        {rest.length > 0 && (
          <>
            <div style={sectionHead}><h2 style={h2}>Több dolog hiányzik</h2><span style={{ fontSize: 13, color: 'var(--muted)' }}>{rest.length} recept</span></div>
            {rest.map((r) => row(r, false))}
          </>
        )}
      </div>
      <Toast toast={toast} />
    </>
  )
}
