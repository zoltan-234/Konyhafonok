import { useRef, useState, type CSSProperties } from 'react'
import { capitalize, normalize } from '../domain/format'
import { suggestWords } from '../domain/words'

type Props = {
  label: string; placeholder: string; value: string; onChange(v: string): void
  /** a szókincs nevei; undefined: még tölt, addig nincs ⊕ */
  words: string[] | undefined
  onLearn(name: string): void
  onEnter?(): void; autoFocus?: boolean; height?: number; style?: CSSProperties
  /** a Listán a szövegben mennyiség is van: a név kiolvasása és cseréje */
  nameOf?(text: string): string
  replace?(text: string, word: string): string
}

/** Névmező: gépelés közben a szókincsből javasol, az ismeretlen nevet a ⊕ megjegyzi. */
export function NameField({ label, placeholder, value, onChange, words, onLearn, onEnter, autoFocus, height = 44, style, nameOf = (t) => t, replace = (_t, w) => w }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const name = nameOf(value)
  const key = normalize(name)
  const hits = open && words ? suggestWords(words, name) : []
  const isNew = key.length >= 2 && !!words && !words.some((w) => normalize(w) === key)
  return (
    <div ref={box} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <input
        className="inp" aria-label={label} placeholder={placeholder} value={value} autoFocus={autoFocus} enterKeyHint="done" autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          // ha alul már nincs hely (nyitott billentyűzet), fölfelé nyílik
          const r = box.current!.getBoundingClientRect()
          setUp(window.innerHeight - r.bottom < 230 && r.top > 230)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') { setOpen(false); onEnter?.() } else if (e.key === 'Escape') setOpen(false) }}
        style={{ width: '100%', height, ...style, ...(isNew ? { paddingRight: 42 } : {}) }}
      />
      {isNew && (
        <button
          type="button" aria-label={`Megjegyzem a szókincsbe: ${capitalize(name)}`} title="Megjegyzem a szókincsbe" onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setOpen(false); onLearn(name) }}
          style={{ position: 'absolute', right: 0, top: 0, width: 42, height, padding: 0, border: 0, background: 'transparent', color: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>
        </button>
      )}
      {hits.length > 0 && (
        <div
          role="group" aria-label="Javaslatok"
          // fölfelé nyílva is a legjobb találat legyen a mező mellett: a távolabbi vége kilóghat a képből
          style={{ display: 'flex', flexDirection: up ? 'column-reverse' : 'column', position: 'absolute', left: 0, right: 0, [up ? 'bottom' : 'top']: height + 4, zIndex: 5, background: 'var(--card)', border: '1px solid var(--line2)', borderRadius: 14, boxShadow: '0 10px 30px rgba(12,24,19,.22)', overflow: 'hidden' }}
        >
          {hits.map((w) => (
            // a mousedown elnyelése nélkül a mező előbb elveszítené a fókuszt, és a lista eltűnne a koppintás alól
            <button
              key={w} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(replace(value, w)); setOpen(false) }}
              style={{ flexShrink: 0, width: '100%', minHeight: 44, padding: '8px 12px', border: 0, borderBottom: '1px solid var(--line)', background: 'transparent', textAlign: 'left', color: 'var(--ink)', font: '600 14px var(--font-body)' }}
            >
              {w}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
