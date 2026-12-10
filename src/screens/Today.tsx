import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { ItemStrip } from '../components/ItemStrip'
import { Photo } from '../components/Photo'
import { SubNav } from '../components/SubNav'
import { OCCASIONS, localToday, suggest, type Occasion } from '../lib/engine'
import { deleteOutfit, loadOutfits, loadWearLog, type SavedOutfit, type WearEntry } from '../lib/history'
import { useItems } from '../lib/items-context'
import { OCCASION_SHORT, dayLabel, occasionLabel, plural } from '../lib/labels'
import { deleteWear, logWear } from '../lib/outfits'
import { readPrefs } from '../lib/prefs'
import type { Item } from '../lib/types'
import { CATEGORIES, CATEGORY_LABELS } from '../lib/vocab'

const shiftDay = (d: string, by: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + by)
  return localToday(x)
}

/** Today: log what was worn (from a suggestion, a saved outfit or by hand) and see recent days. */
export function Today() {
  const { items, reload } = useItems()
  const today = localToday()
  const [prefs] = useState(readPrefs)
  const [date, setDate] = useState(today)
  const [occasion, setOccasion] = useState<Occasion>(prefs.occasion)
  const [log, setLog] = useState<WearEntry[] | null>(null)
  const [outfits, setOutfits] = useState<SavedOutfit[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null) // id waiting for a second tap

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const itemsOf = useCallback((ids: string[]) => ids.map((id) => byId.get(id)).filter((i): i is Item => !!i), [byId])

  const load = useCallback(async () => {
    try {
      const [l, o] = await Promise.all([loadWearLog(), loadOutfits()])
      setLog(l)
      setOutfits(o)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => {
    // load sets state only after its awaits.
    // oxlint-disable-next-line react/set-state-in-effect
    void load()
  }, [load])

  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await f()
      await Promise.all([load(), reload()]) // the trigger updated wear counts
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setConfirm(null)
    }
  }

  const wear = (ids: string[], occ: string, outfitId?: string) =>
    run(async () => {
      await logWear(date, occ, ids, outfitId)
      setPicked([])
      setPicking(false)
    })

  const suggestions = useMemo(
    () => suggest(items, { occasion, tempHighF: prefs.tempHighF, tempLowF: prefs.tempLowF, rain: prefs.rain, firstDay: true, today: date }),
    [items, occasion, prefs, date],
  )

  const loggedOn = (log ?? []).filter((e) => e.worn_on === date)
  const wornIds = new Set(loggedOn.flatMap((e) => e.item_ids))
  const same = (ids: string[]) => loggedOn.some((e) => e.item_ids.length === ids.length && ids.every((id) => e.item_ids.includes(id)))

  const wearable = useMemo(
    () =>
      items
        .filter((i) => i.status !== 'wishlist')
        .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || b.wear_count - a.wear_count || a.name.localeCompare(b.name)),
    [items],
  )
  const change = (ids: string[]) => {
    setPicked(ids)
    setPicking(true)
    requestAnimationFrame(() => document.getElementById('pick')?.scrollIntoView({ behavior: 'smooth' }))
  }
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  // Recent days, newest first, skipping the day shown at the top.
  const recent = useMemo(() => {
    const days = new Map<string, WearEntry[]>()
    for (const e of log ?? []) if (e.worn_on !== date) days.set(e.worn_on, [...(days.get(e.worn_on) ?? []), e])
    return [...days.entries()].slice(0, 14)
  }, [log, date])

  const remove = (e: WearEntry) => (confirm === e.id ? void run(() => deleteWear(e.id)) : setConfirm(e.id))

  const entry = (e: WearEntry) => (
    <li key={e.id} className="logrow">
      <ItemStrip items={itemsOf(e.item_ids)} />
      <div className="row logrow__foot">
        <span className="muted small">
          {occasionLabel(e.occasion)}
          {e.outfit_id && outfits?.find((o) => o.id === e.outfit_id) ? ` · ${outfits.find((o) => o.id === e.outfit_id)!.name}` : ''}
        </span>
        <button className={confirm === e.id ? 'btn btn--small btn--danger' : 'btn btn--small'} disabled={busy} onClick={() => remove(e)}>
          {confirm === e.id ? 'Delete?' : 'Delete'}
        </button>
      </div>
    </li>
  )

  return (
    <main>
      <header className="topbar">
        <h1>Today</h1>
      </header>
      <SubNav group="outfits" />

      <section className="filters">
        <div className="row daypick">
          <button className="btn btn--small" onClick={() => setDate(shiftDay(date, -1))} aria-label="Day before">
            ←
          </button>
          <strong>{dayLabel(date, today)}</strong>
          <button className="btn btn--small" onClick={() => setDate(shiftDay(date, 1))} disabled={date >= today} aria-label="Day after">
            →
          </button>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
        </div>
        <Chips label="Occasion" scroll options={OCCASIONS.map((o) => ({ value: o, label: OCCASION_SHORT[o] }))} value={occasion} onChange={(v) => v && setOccasion(v)} />
      </section>

      {error && <p className="error pad">{error}</p>}

      <section className="pad stack">
        <h2>{date === today ? 'Worn today' : dayLabel(date, today) === 'Yesterday' ? 'Worn yesterday' : `Worn on ${dayLabel(date)}`}</h2>
        {log === null ? (
          <p className="muted">Loading…</p>
        ) : loggedOn.length ? (
          <ul className="loglist">{loggedOn.map(entry)}</ul>
        ) : (
          <p className="muted">Nothing logged yet. Pick a suggestion, a saved outfit, or tap the items you wore.</p>
        )}
      </section>

      <section className="pad stack">
        <div className="row spread">
          <h2>Suggested</h2>
          <Link className="btn btn--small" to={`/outfits?occ=${occasion}`}>
            More in Suggest
          </Link>
        </div>
        <p className="muted small">
          {OCCASION_SHORT[occasion]}, high {prefs.tempHighF}°F / low {prefs.tempLowF}°F{prefs.rain ? ', rain' : ''} (the weather last set in Suggest).
        </p>
        {suggestions.length ? (
          <ul className="loglist">
            {suggestions.map((o) => (
              <li key={o.key} className="logrow">
                <ItemStrip items={o.items} />
                <div className="row logrow__foot">
                  <button className="btn btn--small" onClick={() => change(o.items.map((i) => i.id))}>
                    Change items
                  </button>
                  <button className="btn btn--small btn--primary" disabled={busy || same(o.items.map((i) => i.id))} onClick={() => void wear(o.items.map((i) => i.id), occasion)}>
                    {same(o.items.map((i) => i.id)) ? 'Logged ✓' : 'Wore this'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No suggestion fits; pick the items instead.</p>
        )}
      </section>

      <section className="pad stack">
        <h2>Saved outfits</h2>
        {outfits === null ? (
          <p className="muted">Loading…</p>
        ) : !outfits.length ? (
          <p className="muted">None yet. In Suggest, “Save outfit” keeps one here for a one-tap log.</p>
        ) : (
          <ul className="loglist">
            {outfits.map((o) => (
              <li key={o.id} className="logrow">
                <strong className="small">{o.name}</strong>
                <ItemStrip items={itemsOf(o.item_ids)} />
                <div className="row logrow__foot">
                  <button
                    className={confirm === o.id ? 'btn btn--small btn--danger' : 'btn btn--small'}
                    disabled={busy}
                    onClick={() => (confirm === o.id ? void run(() => deleteOutfit(o.id)) : setConfirm(o.id))}
                  >
                    {confirm === o.id ? 'Delete outfit?' : 'Delete'}
                  </button>
                  <button
                    className="btn btn--small btn--primary"
                    disabled={busy || same(o.item_ids)}
                    onClick={() => void wear(o.item_ids, o.occasion ?? occasion, o.id)}
                  >
                    {same(o.item_ids) ? 'Logged ✓' : 'Wore this'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="pad stack" id="pick">
        <div className="row spread">
          <h2>Pick items</h2>
          <button className="btn btn--small" onClick={() => setPicking((p) => !p)} aria-expanded={picking}>
            {picking ? 'Hide' : 'Show closet'}
          </button>
        </div>
        {picking &&
          CATEGORIES.map((c) => {
            const xs = wearable.filter((i) => i.category === c)
            return xs.length ? (
              <div key={c} className="stack">
                <h3 className="small muted">{CATEGORY_LABELS[c]}</h3>
                <ul className="picker">
                  {xs.map((i) => (
                    <li key={i.id}>
                      <button className={picked.includes(i.id) ? 'pick pick--on' : 'pick'} onClick={() => toggle(i.id)} aria-pressed={picked.includes(i.id)}>
                        <Photo item={i} />
                        <span className="pick__name">{i.name}</span>
                        {wornIds.has(i.id) && <span className="badge">logged</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null
          })}
        {picked.length > 0 && (
          <div className="pickbar">
            <ItemStrip items={itemsOf(picked)} />
            <div className="row">
              <button className="btn btn--primary" disabled={busy} onClick={() => void wear(picked, occasion)}>
                Log {plural(picked.length, 'item')}
              </button>
              <button className="btn" onClick={() => setPicked([])}>
                Clear
              </button>
            </div>
          </div>
        )}
      </section>

      {recent.length > 0 && (
        <section className="pad stack">
          <h2>Recent days</h2>
          {recent.map(([d, es]) => (
            <div key={d} className="stack">
              <h3 className="small muted">{dayLabel(d, today)}</h3>
              <ul className="loglist">{es.map(entry)}</ul>
            </div>
          ))}
        </section>
      )}
    </main>
  )
}
