import { useEffect, useState } from 'react'
import type { AddResult } from '../../data/pantry'
import { parseNum, round2 } from '../../domain/format'
import { defaultUnitForTag, TAGS, type Tag } from '../../domain/tags'
import { unitIn, UNITS, type Unit } from '../../domain/units'
import { WeightSheet } from '../../ui/WeightSheet'
import { Chip } from '../../ui/Chip'
import { Sheet } from '../../ui/Sheet'

type Props = {
  initialName: string
  initialTag: Tag
  onClose(): void
  onDone(): void
  onAdd(input: { name: string; qty: number; unit: Unit; tags: Tag[] }): Promise<AddResult>
  say(msg: string): void
  /** a névhez megjegyzett hely, ha van */
  learnedPlace?(name: string): Promise<Tag | undefined>
  /** darabsúly mentése (g/db), ha db és tömeg között kell */
  onSaveWeight?(name: string, gPerDb: number): Promise<unknown>
}

const label = { fontSize: 12, fontWeight: 700, color: 'var(--muted)' } as const
const wrap = { display: 'flex', gap: 6, flexWrap: 'wrap' } as const
const big = { flex: 1, height: 52, border: 0, borderRadius: 16, font: '700 14px var(--font-body)' } as const

export function AddItemSheet({ initialName, initialTag, onClose, onDone, onAdd, say, learnedPlace, onSaveWeight }: Props) {
  const [name, setName] = useState(initialName)
  const [qty, setQtyText] = useState('1')
  const [unit, setUnit] = useState<Unit>(defaultUnitForTag(initialTag) ?? 'db')
  const [tag, setTag] = useState<Tag>(initialTag)
  const [busy, setBusy] = useState(false)
  const [weightFor, setWeightFor] = useState<string | null>(null)
  // amíg a felhasználó maga nem választ címkét, a megjegyzett hely van kijelölve
  const [picked, setPicked] = useState(false)

  useEffect(() => {
    if (picked || !learnedPlace) return
    let live = true
    void learnedPlace(name).then((t) => { if (live) setTag(t ?? initialTag) })
    return () => { live = false }
  }, [name, picked, learnedPlace, initialTag])

  async function submit() {
    if (busy) return
    if (!name.trim()) return say('Írd be, mi az')
    const q = parseNum(qty)
    if (q === null || round2(q) <= 0) return say('Adj meg egy mennyiséget')
    setBusy(true)
    try {
      const r = await onAdd({ name, qty: q, unit, tags: [tag] })
      if (r.kind === 'unitMismatch') return say(`${r.existing.name} már szerepel, ${unitIn(r.existing.unit)} vezeted. Válaszd azt az egységet.`)
      if (r.kind === 'needWeight') return onSaveWeight ? setWeightFor(r.existing.name) : say(`${r.existing.name} már szerepel, ${unitIn(r.existing.unit)} vezeted. Válaszd azt az egységet.`)
      say(r.kind === 'merged' ? `${r.item.name} már volt, hozzáadtam` : `${r.item.name} felvéve: ${tag}`)
      onDone()
    } finally {
      setBusy(false)
    }
  }

  function pickTag(t: Tag) {
    setPicked(true)
    setTag(t)
    const u = defaultUnitForTag(t)
    if (u) setUnit(u)
  }

  return (
    <>
    <Sheet
      open title="Mi van itthon?" onClose={onClose}
      footer={
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={onClose} style={{ ...big, background: 'var(--sand)', color: 'var(--ink)' }}>Mégse</button>
          <button type="button" onClick={() => void submit()} style={{ ...big, flex: 1.4, background: 'var(--green)', color: 'var(--bg)' }}>Felvétel</button>
        </div>
      }
    >
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="inp" aria-label="Alapanyag neve" placeholder="pl. vaj" value={name} autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit() }}
          style={{ flex: 1, minWidth: 0, height: 50, fontSize: 16 }}
        />
        <input
          className="inp" aria-label="Mennyiség" inputMode="decimal" value={qty}
          onChange={(e) => setQtyText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit() }}
          style={{ width: 76, height: 50, fontSize: 16, textAlign: 'center' }}
        />
      </div>
      <div style={label}>Mértékegység</div>
      <div style={wrap}>{UNITS.map((u) => <Chip key={u} label={u} on={u === unit} onClick={() => setUnit(u)} />)}</div>
      <div style={label}>Hova tartozik?</div>
      <div style={wrap}>{TAGS.map((t) => <Chip key={t} label={t} on={t === tag} onClick={() => pickTag(t)} />)}</div>
    </Sheet>
    {weightFor && onSaveWeight && (
      <WeightSheet
        name={weightFor} onClose={() => setWeightFor(null)}
        onSave={(g) => { setWeightFor(null); void onSaveWeight(weightFor, g).then(submit) }}
      />
    )}
    </>
  )
}
