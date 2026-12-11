import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { ItemStrip } from '../components/ItemStrip'
import { Photo } from '../components/Photo'
import { SubNav } from '../components/SubNav'
import { OCCASIONS, SLOT_LABELS, localToday, type Occasion } from '../lib/engine'
import { useItems } from '../lib/items-context'
import { OCCASION_SHORT, dayLabel, plural } from '../lib/labels'
import { logWear } from '../lib/outfits'
import { readPrefs } from '../lib/prefs'
import { deleteTrip, emptySlotsOn, loadTrips, makeDays, packingList, planTrip, saveTrip, type Trip, type TripDay } from '../lib/trips'
import type { Item } from '../lib/types'
import { fillWeather } from '../lib/weather'

const shift = (d: string, by: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + by)
  return localToday(x)
}
const range = (t: Pick<Trip, 'start_date' | 'end_date'>) =>
  t.start_date === t.end_date ? dayLabel(t.start_date) : `${dayLabel(t.start_date)} – ${dayLabel(t.end_date)}`

/** Outfits → Trips: the list. */
export function TripList() {
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    loadTrips().then(setTrips, (e: Error) => setError(e.message))
  }, [])
  const today = localToday()

  return (
    <main>
      <header className="topbar">
        <h1>Trips</h1>
        <Link className="btn btn--small btn--primary" to="/trips/new">
          + New trip
        </Link>
      </header>
      <SubNav group="outfits" />
      {error && <p className="error pad">{error}</p>}
      <section className="pad stack">
        {trips === null ? (
          <p className="muted">Loading…</p>
        ) : !trips.length ? (
          <p className="muted">
            No trips yet. Add one with its days (occasion and weather for each); the app picks an outfit per day, reusing what's already packed, and
            writes the packing list.
          </p>
        ) : (
          <ul className="loglist">
            {trips.map((t) => (
              <li key={t.id}>
                <Link to={`/trips/${t.id}`} className="logrow triprow">
                  <strong>{t.name}</strong>
                  <span className="muted small">
                    {range(t)} · {plural(t.days.length, 'day')}
                    {t.end_date < today ? ' · past' : ''}
                    {t.days[0]?.place ? ` · ${t.days[0].place}` : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

type Draft = Omit<Trip, 'id' | 'created_at'> & { id?: string }

const packedKey = (id: string) => `wardrobe.packed.${id}`

/** Outfits → Trips → a trip: days, outfits per day, packing list. */
export function TripEdit() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const navigate = useNavigate()
  const { items, reload } = useItems()
  const today = localToday()

  const [draft, setDraft] = useState<Draft | null>(() => {
    if (!isNew) return null
    const p = readPrefs()
    const start = shift(today, 7)
    const end = shift(start, 3)
    return { name: '', start_date: start, end_date: end, days: makeDays(start, end, [], { temp_high_f: p.tempHighF, temp_low_f: p.tempLowF }), notes: null }
  })
  const [dirty, setDirty] = useState(false)
  const [stale, setStale] = useState(false) // days edited since planning
  const [skip, setSkip] = useState<Set<string>[]>([])
  const [city, setCity] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [packed, setPacked] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (isNew) return
    loadTrips().then(
      (ts) => {
        const t = ts.find((x) => x.id === id)
        if (!t) return setError('Trip not found.')
        setDraft(t)
        setCity(t.days.find((d) => d.place)?.place ?? '')
        try {
          setPacked(new Set(JSON.parse(localStorage.getItem(packedKey(t.id)) ?? '[]') as string[]))
        } catch {
          // nothing ticked yet
        }
      },
      (e: Error) => setError(e.message),
    )
  }, [id, isNew])

  const update = (patch: Partial<Draft>, daysChanged = false) => {
    setDraft((d) => (d ? { ...d, ...patch } : d))
    setDirty(true)
    if (daysChanged && draft?.days.some((d) => d.item_ids?.length)) setStale(true)
  }
  const setDay = (n: number, patch: Partial<TripDay>) => draft && update({ days: draft.days.map((d, k) => (k === n ? { ...d, ...patch } : d)) }, true)
  const setDates = (start: string, end: string) => {
    if (!draft || !start || !end) return
    if (end < start) end = start
    update({ start_date: start, end_date: end, days: makeDays(start, end, draft.days, { temp_high_f: readPrefs().tempHighF, temp_low_f: readPrefs().tempLowF }) }, true)
  }

  // Planning ignores the laundry: it will be washed by then.
  const pool = useMemo(() => items.map((i) => (i.in_laundry ? { ...i, in_laundry: false } : i)), [items])
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])

  const plan = (skips: Set<string>[]) => {
    if (!draft) return
    const p = planTrip(pool, draft.days, skips)
    update({ days: draft.days.map((d, n) => ({ ...d, item_ids: p[n]?.items.map((i) => i.id) ?? [] })) })
    setStale(false)
  }

  const other = (n: number) => {
    if (!draft) return
    const key = [...(draft.days[n].item_ids ?? [])].sort().join('+')
    const next = draft.days.map((_, k) => new Set(skip[k] ?? []))
    next[n].add(key)
    setSkip(next)
    plan(next)
  }

  const run = async (label: string, f: () => Promise<void>) => {
    setBusy(label)
    setError(null)
    setMsg(null)
    try {
      await f()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run('save', async () => {
      if (!draft) return
      const t = await saveTrip({ ...draft, name: draft.name.trim() || `Trip ${range(draft)}` })
      setDraft(t)
      setDirty(false)
      if (isNew) navigate(`/trips/${t.id}`, { replace: true })
    })

  const lookUp = () =>
    run('weather', async () => {
      if (!draft || !city.trim()) return
      const r = await fillWeather(draft.days, city.trim(), today)
      update({ days: r.days }, true)
      const later = r.days.filter((d) => d.weather_source === 'last year').length
      setMsg(`Weather for ${r.days[0]?.place ?? city}${later ? ` (${plural(later, 'day')} too far ahead for a forecast: last year's weather on those dates)` : ''}.`)
    })

  const wore = (d: TripDay) =>
    run(`wear-${d.date}`, async () => {
      await logWear(d.date, d.occasion, d.item_ids ?? [])
      await reload()
      setMsg(`Logged as worn on ${dayLabel(d.date)}.`)
    })

  const togglePacked = (itemId: string) => {
    if (!draft?.id) return
    const next = new Set(packed)
    if (next.has(itemId)) next.delete(itemId)
    else next.add(itemId)
    setPacked(next)
    localStorage.setItem(packedKey(draft.id), JSON.stringify([...next]))
  }

  if (!draft) return <p className="pad muted">{error ?? 'Loading…'}</p>

  const planned = draft.days.some((d) => d.item_ids?.length)
  const list = planned ? packingList(items, draft.days.map((d) => d.item_ids)) : null
  const middle = draft.days.slice(1, -1)
  const middleOcc = middle.length && middle.every((d) => d.occasion === middle[0].occasion) ? middle[0].occasion : null

  const packRow = (i: Item) => (
    <li key={i.id}>
      <label className="packrow">
        <input type="checkbox" checked={packed.has(i.id)} onChange={() => togglePacked(i.id)} disabled={!draft.id} />
        <Photo item={i} />
        <span className={packed.has(i.id) ? 'packrow__name packrow__name--done' : 'packrow__name'}>{i.name}</span>
      </label>
    </li>
  )

  return (
    <main>
      <header className="topbar">
        <button className="btn btn--small" onClick={() => navigate('/trips')} aria-label="Back to trips">
          ←
        </button>
        <h1 className="topbar__title">{draft.name || (isNew ? 'New trip' : 'Trip')}</h1>
        <button className="btn btn--small btn--primary" disabled={!!busy || (!dirty && !isNew)} onClick={() => void save()}>
          {busy === 'save' ? 'Saving…' : dirty || isNew ? 'Save' : 'Saved'}
        </button>
      </header>
      {error && <p className="error pad">{error}</p>}
      {msg && <p className="banner pad">{msg}</p>}

      <section className="pad stack">
        <label className="field">
          <span>Name</span>
          <input value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="e.g. Boston conference" />
        </label>
        <div className="row trip-dates">
          <label className="field">
            <span>First day</span>
            <input type="date" value={draft.start_date} onChange={(e) => setDates(e.target.value, draft.end_date < e.target.value ? e.target.value : draft.end_date)} />
          </label>
          <label className="field">
            <span>Last day</span>
            <input type="date" value={draft.end_date} min={draft.start_date} onChange={(e) => setDates(draft.start_date, e.target.value)} />
          </label>
        </div>
        <div className="row trip-city">
          <label className="field">
            <span>City (for the weather)</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Boston" />
          </label>
          <button className="btn" disabled={!!busy || !city.trim()} onClick={() => void lookUp()}>
            {busy === 'weather' ? 'Looking…' : 'Fill from forecast'}
          </button>
        </div>
        {middle.length > 0 && (
          <Chips
            label="Days in between"
            scroll
            options={OCCASIONS.map((o) => ({ value: o, label: OCCASION_SHORT[o] }))}
            value={middleOcc}
            onChange={(v) => v && update({ days: draft.days.map((d, n) => (n > 0 && n < draft.days.length - 1 ? { ...d, occasion: v } : d)) }, true)}
          />
        )}
        {middle.length > 0 && <p className="muted small">Sets every day between the first and last (those default to travel). Change single days below.</p>}
      </section>

      <section className="pad stack">
        <div className="row spread">
          <h2>Days</h2>
          <button className="btn btn--primary" disabled={!!busy} onClick={() => (setSkip([]), plan([]))}>
            {planned ? 'Re-plan outfits' : 'Plan outfits'}
          </button>
        </div>
        {stale && <p className="small error">Days changed since the outfits were planned: re-plan to update them.</p>}
        <ol className="days">
          {draft.days.map((d, n) => {
            const outfit = (d.item_ids ?? []).map((x) => byId.get(x)).filter((i): i is Item => !!i)
            const missing = planned && !outfit.length ? emptySlotsOn(pool, d) : []
            return (
              <li key={d.date} className="logrow">
                <div className="day__head">
                  <strong>{dayLabel(d.date)}</strong>
                  <select value={d.occasion} onChange={(e) => setDay(n, { occasion: e.target.value as Occasion })} aria-label={`Occasion on ${d.date}`}>
                    {OCCASIONS.map((o) => (
                      <option key={o} value={o}>
                        {OCCASION_SHORT[o]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="day__weather">
                  <label>
                    <span className="small muted">High</span>
                    <input type="number" inputMode="numeric" value={d.temp_high_f} onChange={(e) => setDay(n, { temp_high_f: Number(e.target.value), weather_source: null })} />
                  </label>
                  <label>
                    <span className="small muted">Low</span>
                    <input type="number" inputMode="numeric" value={d.temp_low_f} onChange={(e) => setDay(n, { temp_low_f: Number(e.target.value), weather_source: null })} />
                  </label>
                  <label className="toggle">
                    <input type="checkbox" checked={d.rain} onChange={(e) => setDay(n, { rain: e.target.checked, weather_source: null })} />
                    <span>Rain</span>
                  </label>
                  {d.weather_source && <span className="small muted">{d.weather_source}</span>}
                </div>
                {outfit.length > 0 && (
                  <>
                    <ItemStrip items={outfit} />
                    <div className="row logrow__foot">
                      <button className="btn btn--small" disabled={!!busy} onClick={() => other(n)}>
                        Other option
                      </button>
                      {d.date <= today && (
                        <button className="btn btn--small" disabled={!!busy} onClick={() => void wore(d)}>
                          Wore it
                        </button>
                      )}
                    </div>
                  </>
                )}
                {planned && !outfit.length && (
                  <p className="small error">
                    Nothing fits this day{missing.length ? `: no ${missing.map((s) => SLOT_LABELS[s].toLowerCase()).join(', ')} for it` : ''}
                    {d.temp_high_f < 50 && missing.includes('outerwear') ? ' (a coat is needed below 50°F)' : ''}.
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      </section>

      {list && (
        <section className="pad stack">
          <h2>Packing list</h2>
          <p className="muted small">
            {plural(list.wear.length + list.bag.length, 'item')}: wear the bulky ones on the way, pack the rest.{' '}
            {draft.id ? 'Tick items as you pack.' : 'Save the trip to tick items as you pack.'}
          </p>
          <h3 className="small muted">Wear on the way ({list.wear.length})</h3>
          <ul className="packlist">{list.wear.map(packRow)}</ul>
          <h3 className="small muted">In the bag ({list.bag.length})</h3>
          <ul className="packlist">{list.bag.map(packRow)}</ul>
        </section>
      )}

      {draft.id && (
        <section className="pad stack">
          <button
            className={confirmDelete ? 'btn btn--danger' : 'btn'}
            disabled={!!busy}
            onClick={() =>
              confirmDelete
                ? void run('delete', async () => {
                    await deleteTrip(draft.id!)
                    localStorage.removeItem(packedKey(draft.id!))
                    navigate('/trips', { replace: true })
                  })
                : setConfirmDelete(true)
            }
          >
            {confirmDelete ? 'Delete this trip? Tap again' : 'Delete trip'}
          </button>
        </section>
      )}
    </main>
  )
}
