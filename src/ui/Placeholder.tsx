export function Placeholder({ title }: { title: string }) {
  return (
    <div style={{ padding: '28px 20px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h1 className="title" style={{ margin: 0, fontSize: 32 }}>{title}</h1>
      <div style={{ fontSize: 14, color: 'var(--muted)' }}>Hamarosan</div>
    </div>
  )
}
