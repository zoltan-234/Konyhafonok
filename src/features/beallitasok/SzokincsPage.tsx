import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { AppDb } from '../../data/db'
import { addWord, deleteWord, listWords, restoreWord, updateWord, type Word } from '../../data/words'
import { DEPTS, type Dept } from '../../domain/depts'
import { capitalize, fmtNum, normalize, parseNum } from '../../domain/format'
import { TAGS, type Tag } from '../../domain/tags'
import { Chip } from '../../ui/Chip'
import { Sheet } from '../../ui/Sheet'
import type { ToastAction } from '../../ui/Toast'

const label = { fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 } as const
const wrap = { display: 'flex', gap: 6, flexWrap: 'wrap' } as const

/** Szókincs: a megjegyzett szavak keresése, felvétele, módosítása és törlése. */
export function SzokincsPage({ db, say }: { db: AppDb; say(msg: string, action?: ToastAction): void }) {
  const words = useLiveQuery(() => listWords(db), [db])
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Word | null>(null)
  if (!words) return null
  const key = normalize(q)
  const shown = words.filter((w) => normalize(w.name).includes(key))
  const isNew = key.length >= 2 && !words.some((w) => w.nameKey === key)

  async function remove(w: Word) {
    const gone = await deleteWord(db, w.nameKey)
    setEdit(null)
    say(`${w.name} törölve a szókincsből`, gone && { label: 'Visszavonás', run: () => void restoreWord(db, gone) })
  }

  return (
    <>
      <input className="inp" type="search" aria-label="Keresés a szókincsben" placeholder="Keresés vagy új szó" value={q} onChange={(e) => setQ(e.target.value)} style={{ flexShrink: 0, height: 48, borderRadius: 14, padding: '0 14px' }} />
      {isNew && (
        <button type="button" onClick={() => { void addWord(db, q); say(`${capitalize(q)} a szókincsben`); setQ('') }} style={{ flexShrink: 0, height: 46, border: '1.5px dashed var(--green)', borderRadius: 14, background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' }}>+ Felveszem: {capitalize(q)}</button>
      )}
      <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{shown.length} szó · koppints rá a módosításhoz</div>
      <div style={{ flexShrink: 0, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, overflow: 'hidden', display: shown.length ? 'block' : 'none' }}>
        {shown.map((w) => (
          <button key={w.nameKey} type="button" onClick={() => { say(''); setEdit(w) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, padding: '8px 14px', border: 0, borderBottom: '1px solid var(--line)', background: 'transparent', textAlign: 'left', color: 'var(--ink)', font: 'inherit' }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{w.name}</span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{[w.dept, w.place].filter(Boolean).join(' · ')}</span>
          </button>
        ))}
      </div>
      {edit && <WordSheet key={edit.nameKey} word={edit} say={say} onDelete={() => void remove(edit)} onClose={() => setEdit(null)} onSave={(w) => updateWord(db, edit.nameKey, w)} />}
    </>
  )
}

type Patch = { name: string; dept?: Dept; place?: Tag; gPerDb?: number }
function WordSheet({ word, say, onSave, onDelete, onClose }: { word: Word; say(m: string): void; onSave(w: Patch): ReturnType<typeof updateWord>; onDelete(): void; onClose(): void }) {
  const [name, setName] = useState(word.name)
  const [dept, setDept] = useState(word.dept)
  const [place, setPlace] = useState(word.place)
  const [weight, setWeight] = useState(word.gPerDb ? fmtNum(word.gPerDb) : '')
  async function save() {
    const g = weight.trim() ? parseNum(weight) : undefined
    if (g === null) return say('A darabsúly szám legyen, grammban')
    const r = await onSave({ name, dept, place, gPerDb: g })
    if (r === 'noName') return say('Adj nevet a szónak')
    if (r === 'taken') return say(`${capitalize(name)} már benne van a szókincsben`)
    onClose()
    say(`${capitalize(name)} elmentve`)
  }
  return (
    <Sheet
      open title={word.name} onClose={onClose}
      footer={
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={onDelete} style={{ height: 52, padding: '0 18px', border: 0, borderRadius: 16, background: '#FBEDE5', color: '#97481F', font: '700 14px var(--font-body)' }}>Törlés</button>
          <button type="button" onClick={() => void save()} style={{ flex: 1, height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 14px var(--font-body)' }}>Mentés</button>
        </div>
      }
    >
      <input className="inp" aria-label="Szó" value={name} onChange={(e) => setName(e.target.value)} style={{ flexShrink: 0, height: 50, fontSize: 16 }} />
      <div><div style={label}>Részleg a boltban</div><div role="group" aria-label="Részleg" style={wrap}>{DEPTS.map((d) => <Chip key={d} label={d} on={d === dept} onClick={() => setDept(d === dept ? undefined : d)} />)}</div></div>
      <div><div style={label}>Helye itthon</div><div role="group" aria-label="Helye itthon" style={wrap}>{TAGS.map((t) => <Chip key={t} label={t} on={t === place} onClick={() => setPlace(t === place ? undefined : t)} />)}</div></div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--muted)' }}>
        <span style={{ flex: 1 }}>1 db súlya (nem kötelező)</span>
        <input className="inp" aria-label="Darabsúly grammban" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} style={{ width: 84, height: 44, textAlign: 'center' }} /> g
      </label>
    </Sheet>
  )
}
