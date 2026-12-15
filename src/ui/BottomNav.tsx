import type { MouseEvent, ReactNode } from 'react'

export type Tab = 'receptek' | 'itthon' | 'ajanlo' | 'heti' | 'lista'

const icon = (d: ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

export const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'receptek', label: 'Receptek', icon: icon(<><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>) },
  { id: 'itthon', label: 'Itthon', icon: icon(<><rect x="6" y="3" width="12" height="18" rx="2" /><path d="M6 10h12M9 6v2M9 13v3" /></>) },
  { id: 'ajanlo', label: 'Mit főzzek', icon: icon(<path d="M12 3l2.2 5.2L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.8Z" />) },
  { id: 'heti', label: 'Heti menü', icon: icon(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>) },
  { id: 'lista', label: 'Lista', icon: icon(<><path d="M4 5h2l2 11h10l2-8H7" /><circle cx="9.5" cy="19.5" r="1.2" /><circle cx="16.5" cy="19.5" r="1.2" /></>) },
]

type Props = { active: Tab; onPick(t: Tab): void }

export function BottomNav({ active, onPick }: Props) {
  return (
    <nav
      aria-label="Fő menü"
      style={{
        flexShrink: 0, height: 'calc(84px + env(safe-area-inset-bottom))', background: 'var(--card)', borderTop: '1px solid var(--line)',
        display: 'flex', justifyContent: 'space-around', alignItems: 'flex-start',
        padding: '10px 6px env(safe-area-inset-bottom)',
      }}
    >
      {TABS.map((t) => {
        const on = t.id === active
        return (
          <a
            key={t.id}
            href={'#' + t.id}
            aria-current={on ? 'page' : undefined}
            onClick={(e: MouseEvent) => { e.preventDefault(); onPick(t.id) }}
            style={{
              width: 72, minHeight: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              textDecoration: 'none', color: on ? 'var(--ink)' : 'var(--muted)', fontSize: 11, fontWeight: on ? 700 : 500,
            }}
          >
            <span
              style={{
                width: 52, height: 32, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: on ? 'var(--mint)' : 'transparent', transition: 'background .3s',
              }}
            >
              {t.icon}
            </span>
            {t.label}
          </a>
        )
      })}
    </nav>
  )
}
