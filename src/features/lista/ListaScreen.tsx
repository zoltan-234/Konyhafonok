import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { db as defaultDb, type AppDb, type ListItem, type PantryItem } from '../../data/db'
import { addToList, buyAll, buyItem, clearList, listItems, removeListItems, restoreListItems, setListDept, unbuyItem, updateListItem } from '../../data/list'
import { DEFAULT_EXP_DAYS, getSetting, getShopOrder, setSetting } from '../../data/settings'
import { DEPTS, type Dept } from '../../domain/depts'
import { fmtNum, fmtShortDate, nameQty } from '../../domain/format'
import { listName, parseListText, replaceListName, sourcesText } from '../../domain/list-text'
import { Chip } from '../../ui/Chip'
import { NameField } from '../../ui/NameField'
import { useWords } from '../../ui/useWords'
import { Toast, useToast } from '../../ui/Toast'
import { BuySheet, type BuyInput } from './BuySheet'
import { afterBuyText, listSummary, withHeads } from './list-view'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { OrderSheet } from './OrderSheet'
import { loadWeights, setWeight } from '../../data/weights'
import { gPerDbFor } from '../../domain/weights'
import { WeightSheet } from '../../ui/WeightSheet'

const TAG_COLORS: Record<string, [string, string]> = { menü: ['#E6EEE8', '#1B3A2D'], widget: ['#FFF1DC', '#7A4E12'] }

export function ListaScreen({ db = defaultDb }: { db?: AppDb; today?: string }) {
  const items = useLiveQuery(() => listItems(db), [db])
  const order = useLiveQuery(() => getShopOrder(db), [db])
  const expDays = useLiveQuery(() => getSetting(db, 'expDays', DEFAULT_EXP_DAYS), [db]) ?? DEFAULT_EXP_DAYS
  const [draft, setDraft] = useState('')
  const dict = useWords(db)
  const [buy0, setBuy] = useState<{ id: string; home: PantryItem | undefined } | null>(null)
  const [orderOpen, setOrderOpen] = useState(false)
  const [ask, setAsk] = useState<ListItem | null>(null)
  // megvételkor: db és tömeg között hiányzik a darabsúly
  const [weightAsk, setWeightAsk] = useState<{ x: ListItem; b: BuyInput; name: string } | null>(null)
  const weights = useLiveQuery(() => loadWeights(db), [db]) ?? {}
  const { toast, say } = useToast()
  // az alsó „Mindet megvettem” sáv fölé ül a lebegő ikon
  const floatOn = useFloat(74)
  const buying = buy0 ? items?.find((x) => x.id === buy0.id) : undefined
  const list = items ?? []
  const left = list.filter((x) => !x.done).length
  const empty = items !== undefined && list.length === 0

  async function add() {
    const p = parseListText(draft)
    if ('error' in p) return say(p.error === 'empty' ? 'Írd be, mit kell venni, pl. tej 2 l' : 'A mennyiség legyen nagyobb nullánál')
    const r = await addToList(db, { ...p, source: { kind: 'kézi', label: 'kézi', qty: p.qty, unit: p.unit ?? 'db' } })
    setDraft('')
    setAsk(r.known ? null : r.item)
    // ismeretlen tételnél a kérdés doboza jelzi, hogy felkerült; az üzenet eltakarná
    if (!r.known) return say('')
    say(r.kind === 'merged'
      ? `${r.item.name} már a listán volt${r.item.unit === 'van' ? '' : `, összeadva: ${fmtNum(r.item.qty)} ${r.item.unit}`}`
      : `${nameQty(r.item.name, r.item.qty, r.item.unit)} a listán`)
  }

  async function answer(x: ListItem, dept: Dept) {
    setAsk(null)
    await setListDept(db, x.id, dept)
    say(`${x.name} → ${dept}, legközelebb magától oda teszem`)
  }

  async function open(x: ListItem) {
    say('')
    // a készletbeli tételt előre kikeressük, hogy az ablak ne villanjon rossz szöveggel
    setBuy({ id: x.id, home: await db.pantry.where('nameKey').equals(x.nameKey).first() })
  }

  // dupla koppintásra se vegye fel kétszer
  const busy = useRef(new Set<string>())
  async function quickBuy(x: ListItem) {
    if (busy.current.has(x.id)) return
    busy.current.add(x.id)
    try {
      const r = await buyItem(db, x.id, { qty: x.qty, unit: x.unit, place: x.place, dept: x.dept })
      if (r.kind === 'unitMismatch') { await open(x); return say(afterBuyText(r.existing, x.qty, x.unit).text) }
      if (r.kind === 'needWeight') return setWeightAsk({ x, b: { qty: x.qty, unit: x.unit, place: x.place, dept: x.dept }, name: r.existing.name })
      say(`${nameQty(x.name, x.qty, x.unit)} → ${x.place}`, { label: 'Visszavonás', run: () => void unbuyItem(db, x.id) })
    } finally {
      // még egy kis ideig zárva: a dupla koppintás második fele ne vegye vissza a frissen megvettet
      setTimeout(() => busy.current.delete(x.id), 400)
    }
  }

  async function toggle(x: ListItem) {
    if (busy.current.has(x.id)) return
    if (!x.done) return quickBuy(x)
    await unbuyItem(db, x.id)
    say(`${x.name} visszakerült a listára`)
  }

  async function buy(x: ListItem, b: BuyInput) {
    const r = await buyItem(db, x.id, b)
    if (r.kind === 'unitMismatch') return say(afterBuyText(r.existing, b.qty, b.unit).text)
    if (r.kind === 'needWeight') return setWeightAsk({ x, b, name: r.existing.name })
    setBuy(null)
    say(`${nameQty(x.name, b.qty, b.unit)} → ${b.place}${b.exp ? ` · lejár: ${fmtShortDate(b.exp)}` : ''}`)
  }

  async function keep(x: ListItem, b: BuyInput) {
    await updateListItem(db, x.id, b)
    setBuy(null)
    say(`${x.name}: ${b.unit === 'van' ? 'mennyiség nélkül' : `${fmtNum(b.qty)} ${b.unit}`} a listán`)
  }

  async function remove(x: ListItem) {
    const gone = await removeListItems(db, [x.id])
    setBuy(null)
    say(`${x.name} törölve a listáról`, { label: 'Visszavonás', run: () => void restoreListItems(db, gone) })
  }

  async function bottom() {
    if (left) {
      const r = await buyAll(db)
      say(`${r.bought} tétel a listán szereplő mennyiséggel a készletbe került${r.skipped ? `, ${r.skipped} más egységben van itthon, azt egyenként vedd fel` : ''}`)
    } else {
      const gone = await clearList(db)
      say('A lista kiürítve', { label: 'Visszavonás', run: () => void restoreListItems(db, gone) })
    }
  }

  async function move(from: number, to: number) {
    if (!order) return
    const o = [...order]
    ;[o[from], o[to]] = [o[to], o[from]]
    await setSetting(db, 'shopOrder', o)
  }

  const counts = new Map<Dept, number>()
  for (const x of list) if (!x.done) counts.set(x.dept, (counts.get(x.dept) ?? 0) + 1)

  return (
    <>
      <div style={{ padding: '28px 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 className="title" style={{ margin: 0, fontSize: 32 }}>Bevásárlólista</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{items ? listSummary(list) : ' '}</div>
          </div>
          <button
            type="button" aria-label="Bolti sorrend" onClick={() => { say(''); setOrderOpen(true) }}
            style={{ width: 44, height: 44, flexShrink: 0, border: '1px solid var(--line2)', borderRadius: 14, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#142922" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3" /></svg>
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <NameField
            label="Új tétel" placeholder="Mit kell venni? pl. tej 2 l" value={draft} onChange={setDraft} onEnter={() => void add()}
            {...dict} nameOf={listName} replace={replaceListName} height={48} style={{ borderRadius: 14, padding: '0 14px' }}
          />
          <button
            type="button" aria-label="Hozzáadás" onClick={() => void add()}
            style={{ width: 48, height: 48, border: 0, borderRadius: 14, background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FAF7F0" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        {ask && (
          <div data-testid="ask" style={{ padding: 12, borderRadius: 14, background: '#E6EEE8', color: '#1B3A2D', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Melyik részlegbe tegyem: {ask.name}?</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {DEPTS.map((d) => <Chip key={d} label={d} on={false} onClick={() => void answer(ask, d)} />)}
              <button type="button" onClick={() => setAsk(null)} style={{ height: 36, padding: '0 12px', border: 0, background: 'transparent', color: '#1B3A2D', font: '700 13px var(--font-body)' }}>Kihagyom</button>
            </div>
          </div>
        )}
      </div>

      <div className="scr" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `12px 20px ${floatOn ? FLOAT_PAD : 0}px`, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {withHeads(list).map(({ item: x, head }) => {
          const [tagBg, tagFg] = x.done ? ['#DCE8DF', '#1B3A2D'] : TAG_COLORS[x.sources[0]?.kind] ?? ['#EFEBE1', '#4B5751']
          const sub = sourcesText(x.sources)
          const q = x.done && x.bought ? x.bought : x
          return (
            <div key={x.id} style={{ display: 'contents' }}>
              {head && (
                <div data-testid="dept-head" style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: 'var(--muted)', margin: '6px 0 0' }}>{x.dept}</div>
              )}
              <div
                className="row"
                style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '3px 12px 3px 4px', background: x.done ? '#F3EFE6' : 'var(--card)', border: '1px solid var(--line)', borderRadius: 14, opacity: x.done ? 0.65 : 1, transition: 'opacity .35s ease, background .35s ease' }}
              >
                <button
                  type="button" className="box hit" aria-label="Megvettem" aria-pressed={x.done} onClick={() => void toggle(x)}
                  style={{ width: 40, height: 40, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, flexShrink: 0 }}
                >
                  <span style={{ width: 24, height: 24, borderRadius: 8, border: '2px solid var(--green)', background: x.done ? 'var(--green)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FAF7F0" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
                  </span>
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="name" style={{ fontSize: 15, fontWeight: 600, textDecoration: x.done ? 'line-through' : 'none' }}>{x.name}</div>
                  {sub && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 1 }}>{sub}</div>}
                </div>
                <span style={{ color: '#4B5751', font: '600 13px var(--font-body)', whiteSpace: 'nowrap' }}>{q.unit === 'van' ? '' : `${fmtNum(q.qty)} ${q.unit}`}</span>
                <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 6, background: tagBg, color: tagFg, whiteSpace: 'nowrap' }}>
                  {x.done ? `→ ${x.bought?.place ?? x.place}` : x.sources[0]?.label ?? 'kézi'}
                </span>
                <button
                  type="button" aria-label="Szerkesztés" disabled={x.done} onClick={() => void open(x)}
                  style={{ width: 44, height: 44, margin: '0 -10px 0 -6px', flexShrink: 0, border: 0, background: 'transparent', color: '#4B5751', opacity: x.done ? 0.35 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
                </button>
              </div>
            </div>
          )
        })}
        {empty && (
          <div style={{ padding: '80px 0 0', textAlign: 'center', color: 'var(--muted)', fontSize: 15, lineHeight: 1.5 }}>
            <div>Üres a lista.</div>
            <div>Írd be fent, mit kell venni.</div>
          </div>
        )}
      </div>

      <div style={{ padding: '10px 20px 12px' }}>
        <button
          type="button" disabled={empty || !items} onClick={() => void bottom()}
          style={{ opacity: empty ? 0.45 : 1, width: '100%', height: 52, border: 0, borderRadius: 16, background: 'var(--green)', color: 'var(--bg)', font: '700 15px var(--font-body)' }}
        >
          {left || empty ? 'Mindet megvettem → Itthonra' : 'Kész ✓ Lista kiürítése'}
        </button>
      </div>

      <Toast toast={toast} lift={68} />
      {buying && (
        <BuySheet
          key={buying.id} item={buying} home={buy0?.home} expDays={expDays} gPerDb={gPerDbFor(buying.name, weights)}
          onBuy={(b) => void buy(buying, b)} onKeep={(b) => void keep(buying, b)} onDelete={() => void remove(buying)} onClose={() => setBuy(null)}
        />
      )}
      {weightAsk && (
        <WeightSheet
          name={weightAsk.name} onClose={() => setWeightAsk(null)}
          onSave={(g) => { const w = weightAsk; setWeightAsk(null); void setWeight(db, w.name, g).then(() => buy(w.x, w.b)) }}
        />
      )}
      {orderOpen && order && <OrderSheet order={order} counts={counts} onMove={(a, b) => void move(a, b)} onClose={() => setOrderOpen(false)} />}
    </>
  )
}
