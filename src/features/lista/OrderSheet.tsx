import type { Dept } from '../../domain/depts'
import { Sheet } from '../../ui/Sheet'

type Props = { order: Dept[]; counts: Map<Dept, number>; onMove(from: number, to: number): void; onClose(): void }

const arrow = { width: 38, height: 38, border: 0, borderRadius: 10, background: 'var(--sand)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as const

export function OrderSheet({ order, counts, onMove, onClose }: Props) {
  return (
    <Sheet
      open title="Bolti sorrend" sub="Rakd sorba, ahogy a boltban végigmész. A lista e szerint rendeződik." onClose={onClose}
      footer={<button type="button" onClick={onClose} style={{ width: '100%', height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 15px var(--font-body)' }}>Kész</button>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {order.map((name, i) => {
          const c = counts.get(name) ?? 0
          return (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 48, padding: '0 6px 0 14px', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 13 }}>
              <span style={{ width: 22, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>{i + 1}.</span>
              <span style={{ flex: 1, fontSize: 14.5, fontWeight: 600 }}>{name}</span>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>{c ? `${c} tétel` : ''}</span>
              <button type="button" className="hit" aria-label={`Feljebb: ${name}`} disabled={i === 0} onClick={() => onMove(i, i - 1)} style={{ ...arrow, opacity: i === 0 ? 0.35 : 1 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
              </button>
              <button type="button" className="hit" aria-label={`Lejjebb: ${name}`} disabled={i === order.length - 1} onClick={() => onMove(i, i + 1)} style={{ ...arrow, opacity: i === order.length - 1 ? 0.35 : 1 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
            </div>
          )
        })}
      </div>
    </Sheet>
  )
}
