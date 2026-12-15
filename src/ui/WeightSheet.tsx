import { useState } from 'react'
import { Sheet } from './Sheet'

/** Egyszeri kérdés: hány dkg 1 db; a hívó menti, és újrapróbálja a felvételt. */
export function WeightSheet({ name, onSave, onClose }: { name: string; onSave(gPerDb: number): void; onClose(): void }) {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const save = () => {
    const dkg = Number(text.trim().replace(',', '.'))
    if (!text.trim() || !Number.isFinite(dkg) || dkg <= 0) return setBad(true)
    onSave(Math.round(dkg * 100) / 10)
  }
  return (
    <Sheet
      open level={1} title={`Hány dkg 1 db ${name}?`} onClose={onClose}
      sub="Egyszer kell megadni, utána a készlet és a receptek ezzel számolnak."
      footer={<button type="button" onClick={save} style={{ width: '100%', height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 15px var(--font-body)' }}>Mentés</button>}
    >
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 600 }}>
        <input
          aria-label="Darabsúly dkg-ban" inputMode="decimal" value={text} aria-invalid={bad} autoFocus
          onChange={(e) => { setText(e.target.value); setBad(false) }} onKeyDown={(e) => { if (e.key === 'Enter') save() }}
          style={{ width: 110, height: 52, boxSizing: 'border-box', border: `2px solid ${bad ? '#A4532E' : 'var(--green)'}`, borderRadius: 14, padding: '0 14px', font: '700 20px var(--font-body)', color: 'var(--ink)', background: 'var(--bg)' }}
        />
        dkg
      </label>
      {bad && <div role="alert" style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: '#97481F' }}>Adj meg egy súlyt dkg-ban</div>}
    </Sheet>
  )
}
