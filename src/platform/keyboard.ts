import { useEffect, useState } from 'react'

const typing = () => {
  const el = document.activeElement
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'date'].includes(el.type))
}

/**
 * Nyitva van-e a képernyő-billentyűzet. A WebView a billentyűzethez méreteződik,
 * így ha egy szövegmezőben áll a kurzor és az ablak a legnagyobb látott magasság
 * háromnegyede alá ment, a billentyűzet nyitva van.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let max = window.innerHeight
    const check = () => {
      max = Math.max(max, window.innerHeight)
      setOpen(typing() && window.innerHeight < max * 0.75)
    }
    window.addEventListener('resize', check)
    document.addEventListener('focusin', check)
    document.addEventListener('focusout', check)
    return () => {
      window.removeEventListener('resize', check)
      document.removeEventListener('focusin', check)
      document.removeEventListener('focusout', check)
    }
  }, [])
  return open
}
