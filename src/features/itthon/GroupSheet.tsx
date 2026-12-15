import { useState } from 'react'
import type { PantryItem } from '../../data/db'
import { Chip } from '../../ui/Chip'
import { Sheet } from '../../ui/Sheet'

export type GroupDraft = { id?: string; name: string; itemIds: string[] }

type Props = {
  initial: GroupDraft; items: PantryItem[]; level: number
  onSave(g: GroupDraft): void; onDelete(): void; onClose(): void
}

const btn = { height: 52, border: 0, borderRadius: 16, font: '700 14px var(--font-body)' } as const

export function GroupSheet({ initial, items, level, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(initial.name)
  const [ids, setIds] = useState(initial.itemIds)
  const toggle = (id: string) => setIds((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]))
  return (
    <Sheet
      open level={level} title={initial.id ? 'Csoport szerkesztése' : 'Új csoport'} onClose={onClose}
      footer={
        <div style={{ display: 'flex', gap: 10 }}>
          {initial.id && <button type="button" onClick={onDelete} style={{ ...btn, padding: '0 16px', background: '#FBEDE5', color: '#97481F' }}>Csoport törlése</button>}
          <button type="button" onClick={onClose} style={{ ...btn, flex: 1, background: 'var(--sand)', color: 'var(--ink)' }}>Mégse</button>
          <button type="button" onClick={() => onSave({ id: initial.id, name, itemIds: ids })} style={{ ...btn, flex: 1.3, background: 'var(--green)', color: 'var(--bg)' }}>Mentés</button>
        </div>
      }
    >
      <input className="inp" aria-label="Csoport neve" placeholder="pl. Felvágottak, Reggeli" value={name} onChange={(e) => setName(e.target.value)} style={{ height: 50, fontSize: 16 }} />
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>Mi tartozzon bele? · {ids.length} kiválasztva</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {items.map((x) => <Chip key={x.id} label={x.name} on={ids.includes(x.id)} onClick={() => toggle(x.id)} />)}
      </div>
    </Sheet>
  )
}
