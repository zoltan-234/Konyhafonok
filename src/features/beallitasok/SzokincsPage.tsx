import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { AppDb } from '../../data/db'
import { nameUses, renameUses, type Uses } from '../../data/rename'
import { addWord, deleteWord, listWords, mergeWord, restoreWord, updateWord, type Word } from '../../data/words'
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
  const [ask, setAsk] = useState<Ask | null>(null)
  if (!words) return null
  const key = normalize(q)
  const shown = words.filter((w) => normalize(w.name).includes(key))
  const isNew = key.length >= 2 && !words.some((w) => w.nameKey === key)

  async function remove(w: Word) {
    const gone = await deleteWord(db, w.nameKey)
    setEdit(null)
    say(`${w.name} törölve a szókincsből`, gone && { label: 'Visszavonás', run: () => void restoreWord(db, gone) })
  }

  async function save(old: Word, p: Patch): Promise<'ok' | 'noName'> {
    const r = await updateWord(db, old.nameKey, p)
    if (r === 'noName') return r
    const name = capitalize(p.name), uses = await nameUses(db, old.nameKey, name)
    setEdit(null)
    if (r === 'taken' || uses.recipes + uses.pantry + uses.list > 0) setAsk({ old, name, uses, merge: r === 'taken' })
    else say(`${name} elmentve`)
    return 'ok'
  }

  async function rename({ old, name, merge }: Ask) {
    setAsk(null)
    if (merge) await mergeWord(db, old.nameKey, normalize(name))
    const { separate } = await renameUses(db, old.nameKey, name)
    say(old.name === name ? `${name}, mindenhol átírva` : separate ? `Átírtam, de Itthon a ${old.name} és a ${name} más egységben van, ezért külön maradt. Írd át az egyik egységét.` : `${old.name} → ${name}, mindenhol átírva`)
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
      {edit && <WordSheet key={edit.nameKey} word={edit} say={say} onDelete={() => void remove(edit)} onClose={() => setEdit(null)} onSave={(w) => save(edit, w)} />}
      {ask && (
        <Sheet
          open title={ask.merge ? `${ask.name} már van a szókincsben` : 'Átírjam mindenhol?'} onClose={() => setAsk(null)}
          footer={
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setAsk(null)} style={{ ...big, background: 'var(--sand)', color: 'var(--ink)' }}>{ask.merge ? 'Mégse' : 'Nem, maradjon'}</button>
              <button type="button" onClick={() => void rename(ask)} style={{ ...big, background: 'var(--green)', color: 'var(--bg)' }}>{ask.merge ? 'Összevonom' : 'Igen, átírom'}</button>
            </div>
          }
        >
          <div style={{ fontSize: 14, lineHeight: 1.5 }}>
            {ask.merge && <>A „{ask.old.name}” szó törlődik, és a „{ask.name}” marad. </>}
            {usesText(ask.uses) && <>{ask.old.name === ask.name ? 'Az ékezet nélküli vagy kisbetűs név helyett' : `„${ask.old.name}” helyett`} „{ask.name}” lesz itt: <b>{usesText(ask.uses)}</b>. Ha valahol már van {ask.name}, összevonom vele.</>}
          </div>
        </Sheet>
      )}
    </>
  )
}

type Ask = { old: Word; name: string; uses: Uses; /** az új név már külön szó */ merge: boolean }
const big = { flex: 1, height: 52, border: 0, borderRadius: 16, font: '700 14px var(--font-body)' } as const
const usesText = (u: Uses) => [u.recipes && `${u.recipes} recept`, u.pantry && `${u.pantry} itthoni tétel`, u.list && `${u.list} tétel a listán`].filter(Boolean).join(', ')

type Patch = { name: string; dept?: Dept; place?: Tag; gPerDb?: number }
function WordSheet({ word, say, onSave, onDelete, onClose }: { word: Word; say(m: string): void; onSave(w: Patch): Promise<'ok' | 'noName'>; onDelete(): void; onClose(): void }) {
  const [name, setName] = useState(word.name)
  const [dept, setDept] = useState(word.dept)
  const [place, setPlace] = useState(word.place)
  const [weight, setWeight] = useState(word.gPerDb ? fmtNum(word.gPerDb) : '')
  async function save() {
    const g = weight.trim() ? parseNum(weight) : undefined
    if (g === null) return say('A darabsúly szám legyen, grammban')
    if ((await onSave({ name, dept, place, gPerDb: g })) === 'noName') say('Adj nevet a szónak')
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
