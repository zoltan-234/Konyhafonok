import { Capacitor, registerPlugin } from '@capacitor/core'
import type { QueueItem, WidgetSummary } from '../data/widget-sync'

/** A kezdőképernyő-widget natív része; a tesztek hamisat adnak be. */
export interface WidgetBridge {
  setSummary(s: WidgetSummary): Promise<void>
  /** a várósor elemei; nem törli őket */
  peekQueue(): Promise<QueueItem[]>
  /** az első n elem törlése a sorból (a feldolgozás után) */
  ackQueue(n: number): Promise<void>
  /** a widget „Lista” gombja nyitotta az appot */
  onOpenList(fn: () => void): () => void
}

const Native = registerPlugin<{
  setSummary(s: WidgetSummary): Promise<void>
  peekQueue(): Promise<{ items: QueueItem[] }>
  ackQueue(o: { n: number }): Promise<void>
  addListener(e: 'openList', fn: () => void): Promise<{ remove(): Promise<void> }>
}>('Widget')

const native: WidgetBridge = {
  setSummary: (s) => Native.setSummary(s).catch(() => {}),
  peekQueue: () => Native.peekQueue().then((r) => r.items, () => []),
  ackQueue: (n) => Native.ackQueue({ n }),
  onOpenList(fn) {
    // hidegindításkor a natív oldal megtartja az eseményt, amíg ez a figyelő be nem kötődik
    const h = Native.addListener('openList', fn)
    return () => { void h.then((x) => x.remove()) }
  },
}
const none: WidgetBridge = { setSummary: async () => {}, peekQueue: async () => [], ackQueue: async () => {}, onOpenList: () => () => {} }

let current: WidgetBridge | null = null
export const setWidgetBridge = (b: WidgetBridge) => { current = b }
export const widgetBridge = (): WidgetBridge => (current ??= Capacitor.isNativePlatform() ? native : none)
