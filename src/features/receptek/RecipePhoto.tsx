import { useEffect, useState } from 'react'
import type { AppDb } from '../../data/db'
import { photoUrl } from '../../data/recipes'

/** A recept fotója a tárból; amíg nincs, a háttér látszik (children). */
export function RecipePhoto({ db, photoId, style, children }: { db: AppDb; photoId?: string; style: React.CSSProperties; children?: React.ReactNode }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!photoId) return setUrl(undefined)
    let live = true, made: string | undefined
    void photoUrl(db, photoId).then((u) => { made = u; if (live) setUrl(u); else if (u) URL.revokeObjectURL(u) })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [db, photoId])
  return (
    <div style={{ ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
      {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : children}
    </div>
  )
}

export const BowlIcon = ({ size = 30 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 11h16a8 8 0 0 1-16 0Z" /><path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3" />
  </svg>
)
