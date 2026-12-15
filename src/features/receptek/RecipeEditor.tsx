import { useEffect, useRef, useState } from 'react'
import { stepTimes } from '../../domain/times'
import type { SaveError } from '../../data/recipes'
import { CATEGORIES, type Category } from '../../domain/categories'
import { Capacitor } from '@capacitor/core'
import { resizeImage, takePhoto as nativePhoto } from '../../platform/photo'
import { Chip } from '../../ui/Chip'

/** A recept fejadatai szerkesztéskor: név, idő, kategória; a fotót a PhotoButtons kezeli. */
export type HeadDraft = { name: string; minutesText: string; category: Category }

/** Az időmező: szám, vagy szöveg, pl. „45 perc”, „másfél óra”. */
export function minutesOf(t: string): number | null {
  const n = Number(t.trim().replace(',', '.'))
  if (t.trim() && Number.isFinite(n)) return n > 0 ? Math.round(n) : null
  const found = stepTimes(t)[0]
  return found ? Math.round(found) : null
}

export function saveErrorText(e: SaveError, shownQty?: (qtyText: string) => string): string {
  if (e === 'noName') return 'Adj nevet a receptnek'
  if (e === 'noIngredient') return 'Legalább egy hozzávaló kell'
  return `Ezt a mennyiséget nem értem: ${shownQty ? shownQty(e.badQty) : e.badQty}. Írd így: 2 db, 25 dkg, vagy hagyd üresen.`
}

const del = { width: 40, height: 44, flexShrink: 0, border: 0, borderRadius: 10, background: '#FBEDE5', color: '#97481F', font: '600 18px sans-serif' } as const
export const dashedBtn = { flexShrink: 0, height: 44, border: '1.5px dashed var(--green)', borderRadius: 12, background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' } as const
export const delBtn = del

export function HeadFields({ value, onChange }: { value: HeadDraft; onChange(v: HeadDraft): void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <input className="inp" aria-label="Recept neve" placeholder="Recept neve" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} style={{ height: 44, fontWeight: 700 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          className="inp" aria-label="Idő percben" inputMode="numeric" placeholder="–" value={value.minutesText}
          onChange={(e) => onChange({ ...value, minutesText: e.target.value })} style={{ width: 64, height: 40, textAlign: 'center' }}
        />
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>perc</span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {CATEGORIES.map((c) => <Chip key={c} label={c} on={c === value.category} onClick={() => onChange({ ...value, category: c })} />)}
      </div>
    </div>
  )
}

/** Fotó választása (kamera vagy galéria), kicsinyítve; hasPhoto esetén törölhető. */
export function PhotoButtons({ hasPhoto, onPhoto, onError, native = Capacitor.isNativePlatform(), takePhoto = nativePhoto }: {
  hasPhoto: boolean; onPhoto(b: Blob | null): void; onError(msg: string): void
  /** telefonon a rendszer kamera/galéria választója nyílik, különben a fájlválasztó */
  native?: boolean; takePhoto?(): Promise<Blob | null>
}) {
  const input = useRef<HTMLInputElement>(null)
  async function camera() {
    try {
      const b = await takePhoto()
      if (b) onPhoto(b)
    } catch {
      onError('Ezt a képet nem tudtam beolvasni')
    }
  }
  async function picked(f: File | undefined) {
    if (!f) return
    try {
      onPhoto(await resizeImage(f))
    } catch {
      onError('Ezt a képet nem tudtam beolvasni')
    } finally {
      if (input.current) input.current.value = ''
    }
  }
  const btn = { height: 40, padding: '0 14px', border: 0, borderRadius: 12, font: '700 13px var(--font-body)' } as const
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input ref={input} type="file" accept="image/*" aria-label="Fotó választása" hidden onChange={(e) => void picked(e.target.files?.[0])} />
      <button type="button" onClick={() => (native ? void camera() : input.current?.click())} style={{ ...btn, background: '#DCE8DF', color: 'var(--green)' }}>{hasPhoto ? 'Másik fotó' : '+ Fotó'}</button>
      {hasPhoto && <button type="button" onClick={() => onPhoto(null)} style={{ ...btn, background: '#FBEDE5', color: '#97481F' }}>Fotó törlése</button>}
    </div>
  )
}

/** Lépések szerkesztése: szövegdoboz és törlés soronként, alul „+ Lépés”. */
export function StepsEditor({ steps, onChange, label = 'Lépés szövege', height = 78 }: { steps: string[]; onChange(s: string[]): void; label?: string; height?: number }) {
  return (
    <>
      {steps.map((t, i) => (
        <div key={i} style={{ flexShrink: 0, display: 'flex', gap: 6 }}>
          <textarea
            className="inp" aria-label={label} placeholder="Mi a teendő?" value={t}
            onChange={(e) => onChange(steps.map((x, j) => (j === i ? e.target.value : x)))}
            style={{ flex: 1, minWidth: 0, height, padding: 10, lineHeight: 1.4, resize: 'none' }}
          />
          <button type="button" aria-label="Lépés törlése" onClick={() => onChange(steps.filter((_, j) => j !== i))} style={del}>×</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...steps, ''])} style={dashedBtn}>+ Lépés</button>
    </>
  )
}

/** Egy kiválasztott, még nem mentett fotó előnézete. */
export function useBlobUrl(b: Blob | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    // a tesztkörnyezetben nincs createObjectURL
    const u = b && URL.createObjectURL ? URL.createObjectURL(b) : undefined
    setUrl(u)
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [b])
  return url
}
