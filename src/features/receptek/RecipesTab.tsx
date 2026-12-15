import type { Tool } from '../../App'
import { useEffect, useState } from 'react'
import { db as defaultDb, type AppDb } from '../../data/db'
import { onBack } from '../../platform/back'
import { Sheet } from '../../ui/Sheet'
import { NewRecipe } from './NewRecipe'
import { RecipeDetail } from './RecipeDetail'
import { RecipeList } from './RecipeList'

type View = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'new'; url?: string }

/**
 * A Receptek fül nézetei: lista, részletek, új recept; a vissza gomb a listára visz.
 * Nem mentett módosításnál előbb rákérdez. active: a fül látszik-e (rejtve is megmarad a félkész munka).
 */
export function RecipesTab({ db = defaultDb, active = true, onShowList, onTool, getNow, fetchPage }: {
  db?: AppDb; active?: boolean; onShowList?(): void; onTool?(t: Tool): void; getNow?(): number
  /** tesztekhez: a receptoldal letöltése */
  fetchPage?(url: string): Promise<string>
}) {
  const [view, setView] = useState<View>({ kind: 'list' })
  const [dirty, setDirty] = useState(false)
  const [asking, setAsking] = useState(false)
  const toList = () => { setDirty(false); setAsking(false); setView({ kind: 'list' }) }
  const leave = () => (dirty ? setAsking(true) : toList())
  useEffect(() => (active && view.kind !== 'list' ? onBack(() => (dirty ? setAsking(true) : toList())) : undefined), [active, view, dirty])
  const open = (id: string) => { setDirty(false); setView({ kind: 'detail', id }) }
  return (
    <>
      {view.kind === 'detail' ? <RecipeDetail key={view.id} db={db} id={view.id} onClose={leave} onDirty={setDirty} onShowList={onShowList} onTimers={onTool && (() => onTool('idozito'))} getNow={getNow} active={active} />
        : view.kind === 'new' ? <NewRecipe db={db} onClose={leave} onOpen={open} onDirty={setDirty} url={view.url} fetchPage={fetchPage} />
        : <RecipeList db={db} onOpen={open} onNew={() => setView({ kind: 'new' })} onTool={onTool} onImport={(url) => setView({ kind: 'new', url })} active={active} />}
      <Sheet
        open={active && asking} title="Elveted a módosításokat?" onClose={() => setAsking(false)}
        footer={
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => setAsking(false)} style={{ flex: 1, height: 50, border: 0, borderRadius: 16, background: 'var(--sand)', color: 'var(--ink)', font: '700 14px var(--font-body)' }}>Mégse</button>
            <button type="button" onClick={toList} style={{ flex: 1, height: 50, border: 0, borderRadius: 16, background: '#97481F', color: '#FFFFFF', font: '700 14px var(--font-body)' }}>Elvetem</button>
          </div>
        }
      >
        <div style={{ fontSize: 14.5, lineHeight: 1.5, color: 'var(--muted)' }}>A nem mentett változtatások elvesznek.</div>
      </Sheet>
    </>
  )
}
