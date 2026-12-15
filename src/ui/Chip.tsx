type Props = { label: string; on: boolean; onClick(): void; dashed?: boolean }

export function Chip({ label, on, onClick, dashed }: Props) {
  return (
    <button
      type="button"
      className="hit hit-y"
      aria-pressed={on}
      onClick={onClick}
      style={{
        flexShrink: 0, height: 36, padding: '0 14px', borderRadius: 'var(--r-chip)',
        border: `1px ${dashed ? 'dashed' : 'solid'} ${on || dashed ? 'var(--green)' : 'var(--line2)'}`,
        background: on ? 'var(--green)' : dashed ? 'transparent' : 'var(--card)',
        color: on ? 'var(--bg)' : dashed ? 'var(--green)' : 'var(--ink)',
        font: '600 13px var(--font-body)', whiteSpace: 'nowrap', transition: 'all .25s',
      }}
    >
      {label}
    </button>
  )
}
