import { useEffect, useState } from 'react'
import type { AddResult } from '../../data/pantry'
import { parseNum, round2 } from '../../domain/format'
import { defaultUnitForTag, TAGS, type Tag } from '../../domain/tags'
import { unitIn, UNITS, type Unit } from '../../domain/units'
import { WeightSheet } from '../../ui/WeightSheet'
import { Chip } from '../../ui/Chip'
import { NameField } from '../../ui/NameField'
import { QtyField } from '../../ui/QtyField'
import { Sheet } from '../../ui/Sheet'

type Props = {
  /** a szókincs a névmezőhöz */
  words: string[] | undefined
  onLearn(name: string): void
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

export function AddItemSheet({ words, onLearn, initialName, initialTag, onClose, onDone, onAdd, say, learnedPlace, onSaveWeight }: Props) {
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
    const q = unit === 'van' ? 1 : parseNum(qty)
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
    // a „nincs mennyiség” a felhasználó döntése, azt a hely nem írja felül
    if (u && unit !== 'van') setUnit(u)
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
        <NameField
          label="Alapanyag neve" placeholder="pl. vaj" value={name} onChange={setName} autoFocus
          words={words} onLearn={onLearn} onEnter={() => void submit()} height={50} style={{ fontSize: 16 }}
        />
        <QtyField
          qty={qty} unit={unit} units={UNITS} none="van" height={50} onEnter={() => void submit()}
          onChange={(p) => { if (p.qty !== undefined) setQtyText(p.qty); if (p.unit) setUnit(p.unit as Unit) }}
        />
      </div>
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
