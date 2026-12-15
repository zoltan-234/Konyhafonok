import { useEffect } from 'react'

let ac: AudioContext | null = null

/** A WebView csak gombnyomás után enged hangot: indításkor nyitjuk meg. */
export function unlockSound(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    ac ??= new Ctx()
    void ac.resume()
  } catch {
    ac = null
  }
}

/** Két rövid, 880 Hz-es sípolás. */
export function beep(): void {
  if (!ac) return
  for (const at of [0, 0.22]) {
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + at
    o.frequency.value = 880
    g.gain.setValueAtTime(0.18, t0)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18)
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.2)
  }
}

/** Amíg igaz és a lap látható, 1,4 másodpercenként sípol; kikapcsolt hangnál (on = false) nem. */
export function useRinging(ringing: boolean, on = true): void {
  useEffect(() => {
    if (!ringing || !on) return
    const ring = () => { if (document.visibilityState === 'visible') beep() }
    ring()
    const iv = setInterval(ring, 1400)
    // újranyitás után a hang még zárva van: az első érintés feloldja
    const touch = () => { unlockSound(); ring() }
    document.addEventListener('pointerdown', touch, { once: true })
    return () => { clearInterval(iv); document.removeEventListener('pointerdown', touch) }
  }, [ringing, on])
}
