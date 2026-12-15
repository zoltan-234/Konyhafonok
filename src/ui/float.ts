import { createContext, useContext, useEffect } from 'react'

/** A lebegő időzítő ikon: látszik-e, és mennyivel üljön feljebb (az aktív képernyő alsó sávja). */
export const FloatContext = createContext<{ show: boolean; setLift(n: number): void }>({ show: false, setLift: () => {} })

/** Az aktív képernyő bejelenti az alsó sávja magasságát; visszaadja, hogy látszik-e az ikon. */
export function useFloat(lift = 0, active = true): boolean {
  const { show, setLift } = useContext(FloatContext)
  useEffect(() => {
    if (!active || !lift) return
    setLift(lift)
    return () => setLift(0)
  }, [lift, active, setLift])
  return show && active
}

/** a görgethető lista alja ennyivel több helyet kap, ha az ikon látszik */
export const FLOAT_PAD = 92
