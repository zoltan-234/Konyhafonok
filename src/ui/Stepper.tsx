type Props = { value: string; onDec(): void; onInc(): void; decLabel: string; incLabel: string }

const btn = {
  width: 36, height: 36, flexShrink: 0, border: 0, borderRadius: 10,
  font: '600 17px sans-serif', color: 'var(--ink)',
} as const

export function Stepper({ value, onDec, onInc, decLabel, incLabel }: Props) {
  return (
    <>
      <button type="button" className="hit" aria-label={decLabel} onClick={onDec} style={{ ...btn, background: 'var(--sand)' }}>−</button>
      <span style={{ minWidth: 58, textAlign: 'center', fontSize: 14, fontWeight: 700 }}>{value}</span>
      <button type="button" className="hit" aria-label={incLabel} onClick={onInc} style={{ ...btn, background: 'var(--mint)' }}>+</button>
    </>
  )
}
