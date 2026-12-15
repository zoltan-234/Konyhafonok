import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, requestPersist } from './data/db'
import { saveToTarget } from './data/backup'
import { listItems } from './data/list'
import { seedWords } from './data/words'
import { DEFAULT_BACKUP, getSetting, type BackupSetting } from './data/settings'
import { backupDue } from './domain/backup-due'
import { todayIso } from './domain/dates'
import { AjanloScreen } from './features/ajanlo/AjanloScreen'
import { AtvaltoScreen } from './features/atvalto/AtvaltoScreen'
import { BeallitasokScreen } from './features/beallitasok/BeallitasokScreen'
import { HetiScreen } from './features/heti/HetiScreen'
import { IdozitoScreen } from './features/idozito/IdozitoScreen'
import { useTimers } from './features/idozito/useTimers'
import { ItthonScreen } from './features/itthon/ItthonScreen'
import { ListaScreen } from './features/lista/ListaScreen'
import { RecipesTab } from './features/receptek/RecipesTab'
import { timerState } from './domain/timer'
import { notifier } from './platform/alarm'
import { rescheduleRunning } from './data/timers'
import { onBack } from './platform/back'
import { useRinging } from './platform/beep'
import { useWords } from './ui/useWords'
import { useKeyboardOpen } from './platform/keyboard'
import { BottomNav, TABS, type Tab } from './ui/BottomNav'
import { FloatContext } from './ui/float'
import { Placeholder } from './ui/Placeholder'
import { TimerFloat } from './ui/TimerFloat'
import { Toast, useToast } from './ui/Toast'
import { importQueue, widgetSummary } from './data/widget-sync'
import { widgetBridge } from './platform/widget'

export type Tool = 'idozito' | 'atvalto' | 'beallitasok'

export default function App({ getNow = Date.now }: { getNow?: () => number }) {
  const [tab, setTab] = useState<Tab>('itthon')
  const [tool, setTool] = useState<Tool | null>(null)
  const [lift, setLift] = useState(0)
  useEffect(() => { void requestPersist(); void seedWords(db) }, [])
  const { toast, say } = useToast()
  // megnyitáskor (és a háttérből visszatérve): előbb a widget sorának átvétele,
  // aztán a havi mentés, ha ebben a hónapban még nem volt (hiba csak a beállításba)
  const backingUp = useRef(false)
  useEffect(() => {
    const run = async () => {
      if (backingUp.current || document.visibilityState === 'hidden') return
      backingUp.current = true
      try {
        const w = widgetBridge(), queue = await w.peekQueue()
        if (queue.length) {
          const { done, failed } = await importQueue(db, queue)
          await w.ackQueue(done)
          if (failed.length) say(`Widgetről nem tudtam felvenni: ${failed.join(', ')} – add hozzá kézzel`)
        }
        const today = todayIso(new Date(getNow()))
        if (backupDue(await getSetting<BackupSetting>(db, 'backup', DEFAULT_BACKUP), today)) await saveToTarget(db, today)
      } finally {
        backingUp.current = false
      }
    }
    void run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [getNow])
  // a widget mindig a lista mostani állapotát mutatja
  const listNow = useLiveQuery(() => listItems(db), [])
  const { words } = useWords(db)
  useEffect(() => { if (listNow && words) void widgetBridge().setSummary(widgetSummary(listNow, words)) }, [listNow, words])
  useEffect(() => widgetBridge().onOpenList(() => { setTool(null); setTab('lista') }), [])
  // gépelés közben az alsó menü helyét a lista kapja
  const keyboard = useKeyboardOpen()
  const { timers, now } = useTimers(undefined, getNow)
  // lejáratkor minden képernyőn sípol
  const beepOn = useLiveQuery(() => getSetting(db, 'beep', true), []) ?? true
  useRinging(timers.some((t) => timerState(t, now) === 'ring'), beepOn)
  useEffect(() => (tool ? onBack(() => setTool(null)) : undefined), [tool])
  // a riasztás értesítésére koppintva az Időzítő nyílik
  useEffect(() => notifier().onOpen?.(() => setTool('idozito')), [])
  // a telefon újraindítása után a futó időzítők riasztása újra
  useEffect(() => { void rescheduleRunning(db, getNow()) }, [])
  const show = !tool && !keyboard && timers.some((t) => t.end)
  const float = useMemo(() => ({ show, setLift }), [show])
  const title = TABS.find((t) => t.id === tab)!.label
  const openTool = (t: Tool) => setTool(t)
  return (
    <FloatContext.Provider value={float}>
      <div
        style={{
          height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative',
          background: 'var(--bg)', paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        {tool === 'idozito' && <IdozitoScreen getNow={getNow} onBack={() => setTool(null)} />}
        {tool === 'atvalto' && <AtvaltoScreen onBack={() => setTool(null)} />}
        {tool === 'beallitasok' && <BeallitasokScreen onBack={() => setTool(null)} />}
        <main style={{ flex: 1, minHeight: 0, flexDirection: 'column', display: tool ? 'none' : 'flex' }}>
          {/* a Receptek fül rejtve is megmarad, hogy fülváltáskor ne vesszen el a félkész recept */}
          <div style={{ flex: 1, minHeight: 0, flexDirection: 'column', position: 'relative', display: tab === 'receptek' ? 'flex' : 'none' }}>
            <RecipesTab active={tab === 'receptek' && !tool} onShowList={() => setTab('lista')} onTool={openTool} getNow={getNow} />
          </div>
          {tab === 'itthon' ? <ItthonScreen /> : tab === 'lista' ? <ListaScreen /> : tab === 'heti' ? <HetiScreen onShowList={() => setTab('lista')} /> : tab === 'receptek' ? null : tab === 'ajanlo' ? <AjanloScreen onShowList={() => setTab('lista')} /> : <Placeholder title={title} />}
        </main>
        {!keyboard && !tool && <BottomNav active={tab} onPick={setTab} />}
        <Toast toast={toast} lift={70} />
        {show && <TimerFloat timers={timers} now={now} lift={lift} onOpen={() => setTool('idozito')} />}
      </div>
    </FloatContext.Provider>
  )
}
