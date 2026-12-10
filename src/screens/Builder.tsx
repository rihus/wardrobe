import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Photo } from '../components/Photo'
import { SubNav } from '../components/SubNav'
import {
  OCCASIONS,
  OCCASION_INFO,
  SLOTS,
  SLOT_LABELS,
  blockedLocks,
  candidatePool,
  emptyRequiredSlots,
  localToday,
  pickDistinct,
  rankOutfits,
  type Context,
  type Occasion,
  type Outfit,
} from '../lib/engine'
import { useItems } from '../lib/items-context'
import { OCCASION_SHORT, outfitName } from '../lib/labels'
import { readPrefs, writePrefs } from '../lib/prefs'
import { deleteWear, logWear, saveOutfit } from '../lib/outfits'
import type { Item } from '../lib/types'
import { CATEGORIES, CATEGORY_LABELS } from '../lib/vocab'

const num = (v: string | null, d: number) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d)

const defaultName = (o: Outfit<Item>, occasion: Occasion) => outfitName(o.slots, occasion)

export function Builder() {
  const { items, loading, reload } = useItems()
  const [params, setParams] = useSearchParams()

  // Builder settings live in the URL, so they survive a trip to an item and back;
  // the last ones used are also kept on the device (Today starts from them).
  const [prefs] = useState(readPrefs)
  const occasion = (OCCASIONS as readonly string[]).includes(params.get('occ') ?? '') ? (params.get('occ') as Occasion) : prefs.occasion
  const tempHighF = num(params.get('hi'), prefs.tempHighF)
  const tempLowF = num(params.get('lo'), prefs.tempLowF)
  const rain = params.has('rain') ? params.get('rain') === '1' : prefs.rain
  useEffect(() => writePrefs({ occasion, tempHighF, tempLowF, rain }), [occasion, tempHighF, tempLowF, rain])
  const firstDay = params.get('d1') !== '0'
  const locked = useMemo(() => (params.get('lock') ?? '').split(',').filter(Boolean), [params])

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const setLocked = (ids: string[]) => set({ lock: ids.join(',') || null })
  const toggleLock = (id: string) => setLocked(locked.includes(id) ? locked.filter((x) => x !== id) : [...locked, id])

  const ctx: Context = useMemo(
    () => ({ occasion, tempHighF, tempLowF, rain, firstDay, locked, today: localToday() }),
    [occasion, tempHighF, tempLowF, rain, firstDay, locked],
  )
  const ranked = useMemo(() => rankOutfits(items, ctx), [items, ctx])

  // Shuffle: outfits already shown for these settings are skipped until all have been seen.
  const ctxKey = JSON.stringify(ctx)
  const [seen, setSeen] = useState<{ ctxKey: string; keys: Set<string> }>({ ctxKey, keys: new Set() })
  const seenKeys = useMemo(() => (seen.ctxKey === ctxKey ? seen.keys : new Set<string>()), [seen, ctxKey])
  const shown = useMemo(() => pickDistinct(ranked, 3, seenKeys, locked), [ranked, seenKeys, locked])
  const shuffle = () => {
    const keys = new Set([...seenKeys, ...shown.map((o) => o.key)])
    setSeen({ ctxKey, keys: pickDistinct(ranked, 1, keys, locked).length ? keys : new Set() })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const pool = useMemo(
    () =>
      candidatePool(items, {})
        .filter((i) => !locked.includes(i.id))
        .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name)),
    [items, locked],
  )
  const lockedItems = locked.map((id) => items.find((i) => i.id === id)).filter((i): i is Item => !!i)

  // Save / wear
  const [savedIds, setSavedIds] = useState<Record<string, string>>({}) // outfit key → saved outfit id
  const [naming, setNaming] = useState<{ key: string; name: string } | null>(null)
  const [worn, setWorn] = useState<{ logId: string; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await f()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const save = (o: Outfit<Item>, name: string) =>
    run(async () => {
      const id = await saveOutfit(name.trim() || defaultName(o, occasion), occasion, o.items.map((i) => i.id))
      setSavedIds((s) => ({ ...s, [o.key]: id }))
      setNaming(null)
    })

  const wear = (o: Outfit<Item>) =>
    run(async () => {
      const logId = await logWear(localToday(), occasion, o.items.map((i) => i.id), savedIds[o.key])
      setWorn({ logId, label: defaultName(o, occasion) })
      await reload()
    })

  const undoWear = () =>
    run(async () => {
      if (!worn) return
      await deleteWear(worn.logId)
      setWorn(null)
      await reload()
    })

  if (loading && !items.length) return <p className="pad muted">Loading…</p>

  const info = OCCASION_INFO[occasion]
  const missing = shown.length ? [] : emptyRequiredSlots(items, ctx)
  const blocked = shown.length ? [] : blockedLocks(items, ctx)

  return (
    <main>
      <header className="topbar">
        <h1>Outfits</h1>
        <button className="btn btn--small" onClick={shuffle} disabled={ranked.length <= shown.length}>
          Shuffle
        </button>
      </header>
      <SubNav group="outfits" />

      <section className="filters">
        <Chips
          label="Occasion"
          scroll
          options={OCCASIONS.map((o) => ({ value: o, label: OCCASION_SHORT[o] }))}
          value={occasion}
          onChange={(v) => set({ occ: v })}
        />
        <div className="builder-weather">
          <label className="field">
            <span>High °F</span>
            <input type="number" inputMode="numeric" value={tempHighF} onChange={(e) => set({ hi: e.target.value })} />
          </label>
          <label className="field">
            <span>Low °F</span>
            <input type="number" inputMode="numeric" value={tempLowF} onChange={(e) => set({ lo: e.target.value })} />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={rain} onChange={(e) => set({ rain: e.target.checked ? '1' : '0' })} />
            <span>Rain</span>
          </label>
        </div>
        {info.blazer === 'first-day' && (
          <label className="toggle">
            <input type="checkbox" checked={firstDay} onChange={(e) => set({ d1: e.target.checked ? null : '0' })} />
            <span>First day (a blazer is preferred)</span>
          </label>
        )}

        <div className="locks">
          {lockedItems.map((i) => (
            <button key={i.id} className="chip chip--on" onClick={() => toggleLock(i.id)} aria-label={`Unlock ${i.name}`}>
              🔒 {i.name} ✕
            </button>
          ))}
          <select
            className="lock-pick"
            value=""
            onChange={(e) => e.target.value && setLocked([...locked, e.target.value])}
            aria-label="Must include an item"
          >
            <option value="">{lockedItems.length ? '+ Must also include…' : 'Must include…'}</option>
            {CATEGORIES.map((c) => {
              const xs = pool.filter((i) => i.category === c)
              return xs.length ? (
                <optgroup key={c} label={CATEGORY_LABELS[c]}>
                  {xs.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </optgroup>
              ) : null
            })}
          </select>
        </div>
        {!lockedItems.length && (
          <p className="muted small">Tip: tap 🔓 on an item, say the pants you're wearing again, to keep it and see other shirts with it.</p>
        )}
      </section>

      {worn && (
        <p className="banner pad">
          Logged as worn today: {worn.label}.{' '}
          <button className="btn btn--small" onClick={() => void undoWear()} disabled={busy}>
            Undo
          </button>
        </p>
      )}
      {error && <p className="error pad">{error}</p>}

      {!shown.length ? (
        <section className="pad stack muted">
          <p>No outfit fits these settings.</p>
          {missing.length > 0 && (
            <p>
              Nothing usable for: {missing.map((s) => SLOT_LABELS[s].toLowerCase()).join(', ')}
              {missing.includes('outerwear') && ' (below 50°F a coat is required)'}. Items in the laundry, or marked tailor or donate,
              are left out.
            </p>
          )}
          {blocked.length > 0 && (
            <p>
              Not allowed with these settings: {blocked.map((i) => i.name).join(', ')}
              {ctx.rain && blocked.some((i) => i.category === 'shoes') && ' (suede and nubuck stay home in the rain)'}.
            </p>
          )}
          {locked.length > 0 && (
            <button className="btn" onClick={() => setLocked([])}>
              Remove the “must include” items
            </button>
          )}
        </section>
      ) : (
        <ol className="outfits">
          {shown.map((o, n) => (
            <li key={o.key} className="outfit">
              <div className="outfit__head">
                <strong>Option {n + 1}</strong>
                <span className="muted small">score {o.score}</span>
              </div>
              <ul className="outfit__items">
                {SLOTS.filter((s) => o.slots[s]).map((s) => {
                  const i = o.slots[s]!
                  const isLocked = locked.includes(i.id)
                  return (
                    <li key={s} className="outfit__item">
                      <Link to={`/item/${i.id}`} className="outfit__photo">
                        <Photo item={i} />
                      </Link>
                      <Link to={`/item/${i.id}`} className="outfit__name">
                        <span className="muted small">{SLOT_LABELS[s]}</span>
                        <span>{i.name}</span>
                      </Link>
                      <button
                        className={isLocked ? 'lock lock--on' : 'lock'}
                        onClick={() => toggleLock(i.id)}
                        aria-pressed={isLocked}
                        aria-label={isLocked ? `Unlock ${i.name}` : `Lock ${i.name} (must include)`}
                        title={isLocked ? 'Unlock' : 'Lock: keep this item in every suggestion'}
                      >
                        {isLocked ? '🔒' : '🔓'}
                      </button>
                    </li>
                  )
                })}
              </ul>

              <details className="why">
                <summary className="muted small">Why this outfit</summary>
                <ul>
                  {o.parts.map((p) => (
                    <li key={p.label}>
                      {p.points > 0 ? `+${p.points}` : p.points} {p.label}
                    </li>
                  ))}
                  {!o.parts.length && <li>Passes every rule</li>}
                </ul>
              </details>

              {naming?.key === o.key ? (
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void save(o, naming.name)
                  }}
                >
                  <input autoFocus value={naming.name} onChange={(e) => setNaming({ key: o.key, name: e.target.value })} aria-label="Outfit name" />
                  <button className="btn btn--primary" disabled={busy}>
                    Save
                  </button>
                  <button type="button" className="btn" onClick={() => setNaming(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="row outfit__actions">
                  <button
                    className="btn"
                    disabled={busy || !!savedIds[o.key]}
                    onClick={() => setNaming({ key: o.key, name: defaultName(o, occasion) })}
                  >
                    {savedIds[o.key] ? 'Saved ✓' : 'Save outfit'}
                  </button>
                  <button className="btn btn--primary" disabled={busy} onClick={() => void wear(o)}>
                    Wear today
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
