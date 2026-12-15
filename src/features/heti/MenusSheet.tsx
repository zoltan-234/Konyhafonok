import { useState } from 'react'
import type { SavedMenu } from '../../data/db'
import { Sheet } from '../../ui/Sheet'

/** Mentett menük: betöltés a látott hétre, törlés, a hét mentése névvel. */
export function MenusSheet({ menus, hint, nameOf, onSave, onLoad, onDelete, onClose }: {
  menus: SavedMenu[]; hint: string; nameOf(id: string): string | undefined
  onSave(name: string): Promise<boolean>; onLoad(m: SavedMenu): void; onDelete(m: SavedMenu): void; onClose(): void
}) {
  const [name, setName] = useState('')
  async function save() {
    if (await onSave(name)) setName('')
  }
  return (
    <Sheet
      open title="Mentett menük" sub={hint} onClose={onClose}
      footer={<button type="button" onClick={onClose} style={{ width: '100%', height: 50, border: 0, borderRadius: 16, background: '#EFEBE1', color: 'var(--ink)', font: '700 14px var(--font-body)' }}>Bezárás</button>}
    >
      {menus.map((m) => {
        const names = [...new Set(Object.values(m.days).map(nameOf).filter((x): x is string => !!x))]
        return (
          <div key={m.id} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 10px 10px 14px', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 14 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>{m.name}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{`${Object.keys(m.days).length} étel · ${names.slice(0, 3).join(', ')}`}</div>
            </div>
            <button type="button" aria-label={`${m.name} törlése`} onClick={() => onDelete(m)} style={{ width: 44, height: 44, border: 0, borderRadius: 12, background: '#FBEDE5', color: '#97481F', font: '700 18px var(--font-body)' }}>×</button>
            <button type="button" onClick={() => onLoad(m)} style={{ height: 44, padding: '0 14px', border: 0, borderRadius: 12, background: 'var(--green)', color: 'var(--bg)', font: '700 13px var(--font-body)' }}>Betöltés</button>
          </div>
        )
      })}
      {!menus.length && <div style={{ fontSize: 13.5, color: 'var(--muted)', padding: '6px 2px' }}>Még nincs mentett menüd.</div>}
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginTop: 4 }}>Ez a hét mentése</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="inp" aria-label="Menü neve" placeholder="pl. Szokásos hét" value={name}
          onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save() }}
          style={{ flex: 1, minWidth: 0, height: 46 }}
        />
        <button type="button" onClick={() => void save()} style={{ height: 46, padding: '0 16px', border: 0, borderRadius: 12, background: 'var(--green)', color: 'var(--bg)', font: '700 13.5px var(--font-body)' }}>Mentés</button>
      </div>
    </Sheet>
  )
}
