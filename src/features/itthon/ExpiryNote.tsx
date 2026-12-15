import type { PantryItem } from '../../data/db'
import { expLabel } from '../../domain/dates'

type Props = { soon: { item: PantryItem; days: number }[]; onShow(): void; onClose(): void }

export function ExpiryNote({ soon, onShow, onClose }: Props) {
  return (
    <div
      className="note" role="status"
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 6px 10px 12px', background: '#FFF1DC', border: '1px solid #F0DDB5', borderRadius: 16 }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7A4E12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#7A4E12' }}>{soon.length} tétel hamarosan lejár</div>
        <div style={{ fontSize: 12, color: '#7A4E12', marginTop: 1, lineHeight: 1.35 }}>
          {soon.map((x) => `${x.item.name} (${expLabel(x.days).replace(' lejár', '')})`).join(', ')}
        </div>
      </div>
      <button
        type="button" className="hit" onClick={onShow}
        style={{ height: 36, padding: '0 10px', border: 0, borderRadius: 10, background: '#7A4E12', color: '#FFF6DF', font: '700 12px var(--font-body)' }}
      >
        Megnézem
      </button>
      <button
        type="button" className="hit" aria-label="Értesítés bezárása" onClick={onClose}
        style={{ width: 36, height: 36, border: 0, borderRadius: 10, background: 'transparent', color: '#7A4E12', font: '600 19px sans-serif' }}
      >
        ×
      </button>
    </div>
  )
}
