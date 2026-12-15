import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useState } from 'react'
import { db as defaultDb, type AppDb, type Kind, type PantryItem } from '../../data/db'
import { deleteGroup, listGroups, restoreGroup, saveGroup, toggleInGroup } from '../../data/groups'
import { addToList, removeFromListByName, restoreListItems } from '../../data/list'
import { addPantry, changeQty, deletePantry, listPantry, restorePantry, setAmount, setExp, setKind, setMin, stepMin, toggleFav, toggleTag } from '../../data/pantry'
import { DEFAULT_EXP_DAYS, getSetting } from '../../data/settings'
import { todayIso } from '../../domain/dates'
import { fmtNum, normalize } from '../../domain/format'
import { restockQty } from '../../domain/restock'
import { TAGS, type Tag } from '../../domain/tags'
import { stepFor, type Unit } from '../../domain/units'
import { Chip } from '../../ui/Chip'
import { useWords } from '../../ui/useWords'
import { Toast, useToast } from '../../ui/Toast'
import { AddItemSheet } from './AddItemSheet'
import { ExpiryNote } from './ExpiryNote'
import { GroupSheet, type GroupDraft } from './GroupSheet'
import { ItemDetailsSheet } from './ItemDetailsSheet'
import { PantryRow } from './PantryRow'
import { FLOAT_PAD, useFloat } from '../../ui/float'
import { setWeight } from '../../data/weights'
import { filterPantry, soonList, summaryText, type Filter } from './pantry-view'

type Sel = Exclude<Filter, { group: unknown }> | { groupId: string }
const FIXED: Sel[] = ['Mind', '★ Kedvencek', 'Lejárat szerint', ...TAGS]
const kezi = { kind: 'kézi', label: 'kézi' } as const
const GROUP_ERR = { noName: 'Adj nevet a csoportnak', taken: 'Ilyen nevű szűrő már van', noItems: 'Válassz legalább egy tételt' }

export function ItthonScreen({ db = defaultDb, today = todayIso() }: { db?: AppDb; today?: string }) {
  const all = useLiveQuery(() => listPantry(db), [db])
  // a kaja és a háztartási dolgok soha nem keverednek: minden ebből a nézetből számol
  const [kind, setKindView] = useState<Kind>('kaja')
  const items = all?.filter((i) => (i.kind ?? 'kaja') === kind)
  const groups = useLiveQuery(() => listGroups(db), [db]) ?? []
  const listed = useLiveQuery(async () => new Set((await db.list.toArray()).filter((x) => !x.done).map((x) => x.nameKey)), [db]) ?? new Set<string>()
  const expDays = useLiveQuery(() => getSetting(db, 'expDays', DEFAULT_EXP_DAYS), [db]) ?? DEFAULT_EXP_DAYS
  const [sel, setSel] = useState<Sel>('Mind')
  const [q, setQ] = useState('')
  const [sortDesc, setSortDesc] = useState(false)
  const [noteOff, setNoteOff] = useState(false)
  const [sheet, setSheet] = useState<{ name: string; tag: Tag } | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [groupDraft, setGroupDraft] = useState<GroupDraft | null>(null)
  const { toast, say } = useToast()
  const floatOn = useFloat()
  const dict = useWords(db)

  const group = typeof sel === 'object' ? groups.find((g) => g.id === sel.groupId) : undefined
  const filter: Filter = typeof sel === 'object' ? (group ? { group } : 'Mind') : sel
  const shown = items ? filterPantry(items, filter, q, { today, expDays, sortDesc }) : []
  const soon = items ? soonList(items, today, expDays) : []
  const hasQ = q.trim() !== ''
  const details = detailsId ? items?.find((i) => i.id === detailsId) : undefined
  const isOn = (s: Sel) => (typeof s === 'object' ? typeof sel === 'object' && sel.groupId === s.groupId : s === sel)

  function openSheet() {
    say('')
    setSheet({ name: hasQ ? q.trim() : '', tag: typeof sel === 'string' && (TAGS as readonly string[]).includes(sel) ? (sel as Tag) : kind === 'haztartas' ? 'Szekrény' : 'Hűtő' })
  }

  const restockMsg = (i: PantryItem) => i.unit === 'van' ? `${i.name} elfogyott, felírtam a listára` : `${i.name}: kevesebb van itthon, mint ${fmtNum(i.min!)} ${i.unit}, felírtam a listára`

  // egyszerre egy sor lehet elhúzva (a kuka látszik)
  const [swiped, setSwiped] = useState<string | null>(null)
  async function remove(item: PantryItem) {
    const r = await deletePantry(db, item.id)
    setSwiped(null)
    say(`${item.name} törölve`, { label: 'Visszavonás', run: () => void restorePantry(db, r) })
  }

  async function change(item: PantryItem, delta: number) {
    const r = await changeQty(db, item.id, delta)
    if (r.listed) say(restockMsg(r.item))
    else if (r.ranOut) say(`${r.item.name} elfogyott`)
  }

  async function amount(item: PantryItem, qty: number, unit: Unit) {
    const r = await setAmount(db, item.id, qty, unit)
    if (r.listed) say(restockMsg(r.item))
  }

  async function toggleList(i: PantryItem) {
    if (listed.has(i.nameKey)) {
      const gone = await removeFromListByName(db, i.nameKey)
      say(`${i.name} lekerült a listáról`, { label: 'Visszavonás', run: () => void restoreListItems(db, gone) })
    } else {
      const qty = restockQty(i.qty, i.min) ?? stepFor(i.unit)
      await addToList(db, { name: i.name, qty, unit: i.unit, source: { ...kezi, qty, unit: i.unit } })
      say(`${i.name} felkerült a listára`)
    }
  }

  async function qToList() {
    const name = q.trim()
    await addToList(db, { name, qty: 1, unit: null, source: { ...kezi, qty: 1, unit: 'db' } })
    say(`${name} felkerült a listára`)
    setQ('')
  }

  const learnedPlace = useCallback((n: string) => db.learned.get(normalize(n)).then((l) => l?.place), [db])

  async function onToggleTag(i: PantryItem, t: Tag) {
    if ((await toggleTag(db, i.id, t)) === 'last') say('Legalább egy hely kell')
  }

  async function onMin(i: PantryItem, min: number | undefined, delta?: number) {
    const r = delta === undefined ? await setMin(db, i.id, min) : await stepMin(db, i.id, delta)
    if (r.listed) say(restockMsg(r.item))
  }

  async function moveKind(i: PantryItem) {
    const to: Kind = i.kind === 'haztartas' ? 'kaja' : 'haztartas'
    await setKind(db, i.id, to)
    setDetailsId(null)
    say(`${i.name} átkerült a ${to === 'haztartas' ? 'Háztartáshoz' : 'Kajához'}`)
  }

  function pickKind(k: Kind) {
    if (k === kind) return
    setKindView(k)
    setSel('Mind')
    setQ('')
    say('')
  }

  async function onSaveGroup(g: GroupDraft) {
    const r = await saveGroup(db, g)
    if (!r.ok) return say(GROUP_ERR[r.error])
    setGroupDraft(null)
    say(`${r.group.name} elmentve, ${r.group.itemIds.length} tétel`)
    if (!details) setSel({ groupId: r.group.id })
  }

  async function onDeleteGroup(id: string) {
    const g = await deleteGroup(db, id)
    setGroupDraft(null)
    setSel('Mind')
    say(`${g.name} csoport törölve, a tételek megmaradtak`, { label: 'Visszavonás', run: () => void restoreGroup(db, g) })
  }

  return (
    <>
      <div style={{ padding: '28px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 className="title" style={{ margin: 0, fontSize: 32 }}>Itthon</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{items ? summaryText(items, today, expDays) : ' '}</div>
          </div>
          <button
            type="button" aria-label="Alapanyag hozzáadása" onClick={openSheet}
            style={{ width: 44, height: 44, border: 0, borderRadius: 14, background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FAF7F0" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        <div role="tablist" aria-label="Készlet" style={{ display: 'flex', background: '#EFEBE1', borderRadius: 14, padding: 4 }}>
          {(['kaja', 'haztartas'] as const).map((k) => {
            const on = k === kind
            return (
              <button
                key={k} type="button" role="tab" aria-selected={on} onClick={() => pickKind(k)}
                style={{
                  flex: 1, height: 40, border: 0, borderRadius: 11, font: '600 14px var(--font-body)', transition: 'all .25s',
                  background: on ? '#FFFFFF' : 'transparent', color: on ? 'var(--ink)' : 'var(--muted)', boxShadow: on ? '0 2px 6px rgba(20,41,34,.12)' : 'none',
                }}
              >
                {k === 'kaja' ? 'Kaja' : 'Háztartás'}
              </button>
            )
          })}
        </div>
        {!noteOff && soon.length > 0 && (
          <ExpiryNote
            soon={soon} onClose={() => setNoteOff(true)}
            onShow={() => { setSel('Lejárat szerint'); setSortDesc(false); setQ(''); setNoteOff(true) }}
          />
        )}
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, height: 46, padding: '0 14px', background: 'var(--card)', border: '1px solid var(--line2)', borderRadius: 14 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5E6B64" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            type="search" aria-label="Keresés a készletben" placeholder="Keresés, pl. tej, bors…" value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', font: '400 14px var(--font-body)', color: 'var(--ink)' }}
          />
        </label>
        <div className="chips" style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -20px', padding: '4px 20px' }}>
          {FIXED.map((t) => <Chip key={String(t)} label={String(t)} on={isOn(t)} onClick={() => setSel(t)} />)}
          {groups.map((g) => <Chip key={g.id} label={g.name} on={isOn({ groupId: g.id })} onClick={() => setSel({ groupId: g.id })} />)}
          <Chip label="+ Csoport" on={false} dashed onClick={() => { say(''); setGroupDraft({ name: '', itemIds: [] }) }} />
        </div>
      </div>

      <div className="scr" onClick={() => setSwiped(null)} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `8px 20px ${14 + (floatOn ? FLOAT_PAD : 0)}px`, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sel === 'Lejárat szerint' && (
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{(items ?? []).filter((x) => x.exp !== undefined).length} tétel dátummal</span>
            <button
              type="button" className="hit hit-y" onClick={() => setSortDesc((x) => !x)}
              aria-label={`Rendezés: ${sortDesc ? 'legkésőbb lejáró elöl' : 'legkorábban lejáró elöl'}, koppints a megfordításhoz`}
              style={{ height: 34, padding: '0 10px', border: 0, borderRadius: 9, background: '#DCE8DF', color: '#1B3A2D', font: '700 12px var(--font-body)', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: `rotate(${sortDesc ? 180 : 0}deg)`, transition: 'transform .3s' }}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
              {sortDesc ? 'Legkésőbbi elöl' : 'Legkorábbi elöl'}
            </button>
          </div>
        )}
        {group && (
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{group.name} · {group.itemIds.length} tétel</span>
            <button
              type="button" className="hit hit-y" onClick={() => setGroupDraft({ id: group.id, name: group.name, itemIds: [...group.itemIds] })}
              style={{ height: 34, padding: '0 10px', border: 0, borderRadius: 9, background: '#DCE8DF', color: '#1B3A2D', font: '700 12px var(--font-body)' }}
            >
              Csoport szerkesztése
            </button>
          </div>
        )}
        {shown.map((i) => (
          <PantryRow
            key={i.id} item={i} today={today} expDays={expDays} listed={listed.has(i.nameKey)}
            onStar={() => void toggleFav(db, i.id)} onOpen={() => { say(''); setDetailsId(i.id) }}
            onDec={() => void change(i, -stepFor(i.unit))} onInc={() => void change(i, stepFor(i.unit))}
            onToggleList={() => void toggleList(i)}
            swiped={swiped === i.id} onSwipe={(on) => setSwiped(on ? i.id : null)} onDelete={() => void remove(i)}
          />
        ))}
        {items && shown.length === 0 && (
          <div style={{ padding: '28px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, color: 'var(--muted)', fontSize: 14, textAlign: 'center' }}>
            <div>
              {hasQ ? 'Nincs ilyen itthon.'
                : items.length === 0 && sel === 'Mind' ? 'Még üres a készlet. Koppints a + gombra.'
                : sel === '★ Kedvencek' ? 'Még nincs kedvenced. Koppints egy tétel csillagára.'
                : sel === 'Lejárat szerint' ? 'Egyik tételnél sincs lejárati dátum. Koppints egy tétel nevére, és add meg.'
                : 'Nincs ilyen itthon.'}
            </div>
            {hasQ && (
              <button
                type="button" onClick={() => void qToList()}
                style={{ height: 46, padding: '0 18px', border: 0, borderRadius: 14, background: 'var(--green)', color: 'var(--bg)', font: '700 14px var(--font-body)' }}
              >
                Felírom a listára: {q.trim()}
              </button>
            )}
            {hasQ && (
              <button
                type="button" onClick={openSheet}
                style={{ height: 46, padding: '0 18px', border: '1.5px solid var(--green)', borderRadius: 14, background: 'transparent', color: 'var(--green)', font: '700 14px var(--font-body)' }}
              >
                Mégis van itthon, felveszem
              </button>
            )}
          </div>
        )}
      </div>

      <Toast toast={toast} />
      {sheet && (
        <AddItemSheet
          {...dict}
          initialName={sheet.name} initialTag={sheet.tag} say={say}
          onAdd={(input) => addPantry(db, { ...input, kind })} learnedPlace={learnedPlace} onSaveWeight={(n, g) => setWeight(db, n, g)}
          onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); setQ(''); setSel('Mind') }}
        />
      )}
      {details && (
        <ItemDetailsSheet
          item={details} groups={groups} today={today} expDays={expDays}
          onFav={() => void toggleFav(db, details.id)}
          onAmount={(qty, unit) => void amount(details, qty, unit)}
          onMin={(m) => void onMin(details, m)}
          onMinStep={(dl) => void onMin(details, undefined, dl)}
          onExp={(e) => { void setExp(db, details.id, e); setNoteOff(false) }}
          onToggleTag={(t) => void onToggleTag(details, t)}
          onToggleGroup={(gid) => void toggleInGroup(db, gid, details.id)}
          onNewGroup={() => { say(''); setGroupDraft({ name: '', itemIds: [details.id] }) }}
          onMoveKind={() => void moveKind(details)}
          onClose={() => setDetailsId(null)}
        />
      )}
      {groupDraft && items && (
        <GroupSheet
          key={groupDraft.id ?? 'new'} initial={groupDraft} items={items} level={details ? 1 : 0}
          onSave={(g) => void onSaveGroup(g)} onDelete={() => void onDeleteGroup(groupDraft.id!)} onClose={() => setGroupDraft(null)}
        />
      )}
    </>
  )
}
