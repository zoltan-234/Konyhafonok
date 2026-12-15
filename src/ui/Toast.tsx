import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { FloatContext } from './float'

export type ToastAction = { label: string; run(): void }
export type ToastState = { text: string; action?: ToastAction }

export function useToast(): { toast: ToastState; say(msg: string, action?: ToastAction): void } {
  const [toast, setToast] = useState<ToastState>({ text: '' })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const say = useCallback((msg: string, action?: ToastAction) => {
    clearTimeout(timer.current)
    const clear = () => { clearTimeout(timer.current); setToast({ text: '' }) }
    setToast({ text: msg, action: action && { label: action.label, run: () => { clear(); action.run() } } })
    if (msg) timer.current = setTimeout(clear, action ? 5000 : 3500)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return { toast, say }
}

/** lift: ennyivel feljebb, ha a képernyő alján gomb van */
export function Toast({ toast, lift = 0 }: { toast: ToastState; lift?: number }) {
  // a lebegő időzítő ikon mellett jobbról helyet hagy
  const { show } = useContext(FloatContext)
  if (!toast.text) return null
  return (
    <div
      key={toast.text}
      className="toast"
      role="status"
      style={{
        position: 'absolute', left: 20, right: show ? 100 : 20, bottom: `calc(${100 + lift}px + env(safe-area-inset-bottom))`, zIndex: 10, background: 'var(--ink)',
        color: 'var(--bg)', borderRadius: 14, padding: toast.action ? '4px 6px 4px 16px' : '12px 16px', fontSize: 13.5, lineHeight: 1.4,
        display: 'flex', alignItems: 'center', gap: 10,
      }}
    >
      <span style={{ flex: 1, padding: toast.action ? '8px 0' : 0 }}>{toast.text}</span>
      {toast.action && (
        <button
          onClick={toast.action.run}
          style={{ minHeight: 44, padding: '0 10px', border: 0, background: 'none', color: '#DCE8DF', fontWeight: 700, fontSize: 13.5, fontFamily: 'var(--font-body)' }}
        >
          {toast.action.label}
        </button>
      )}
    </div>
  )
}
