import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Photo } from '../components/Photo'
import { SubNav } from '../components/SubNav'
import { cullQueue, type CullMode } from '../lib/cull'
import { useItems } from '../lib/items-context'
import { dayLabel, plural } from '../lib/labels'
import type { Status } from '../lib/vocab'
import { CATEGORY_LABELS, FORMALITY_LABELS, STATUS_LABELS } from '../lib/vocab'

const DECISIONS: { status: Status; label: string; hint: string }[] = [
  { status: 'keep', label: 'Keep', hint: 'fits, I wear it' },
  { status: 'tailor', label: 'Tailor', hint: 'keep, after a fix' },
  { status: 'donate', label: 'Donate', hint: 'let it go' },
]

/** Cull review: one item at a time, big photo, Keep / Tailor / Donate / Skip. */
export function Cull() {
  const { items, updateItem, loading } = useItems()
  const [mode, setMode] = useState<CullMode>('all')
  // The queue is fixed when the review starts, so deciding doesn't reshuffle it.
  const [queue, setQueue] = useState<string[] | null>(null)
  const [pos, setPos] = useState(0)
  const [decided, setDecided] = useState<Record<string, Status>>({})
  const [fixNote, setFixNote] = useState<string | null>(null) // asking what the tailor should fix
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ids = useMemo(() => queue ?? cullQueue(items, mode).map((i) => i.id), [queue, items, mode])
  const start = (m: CullMode) => {
    setMode(m)
    setQueue(cullQueue(items, m).map((i) => i.id))
    setPos(0)
    setFixNote(null)
  }

  const item = items.find((i) => i.id === ids[pos])
  const next = () => {
    setFixNote(null)
    setPos((p) => p + 1)
  }

  const decide = async (status: Status) => {
    if (!item) return
    if (!queue) setQueue(ids)
    setBusy(true)
    setError(null)
    try {
      if (item.status !== status) await updateItem(item.id, { status })
      setDecided((d) => ({ ...d, [item.id]: status }))
      if (status === 'tailor' && !item.fit_notes) setFixNote('')
      else next()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const saveFix = async () => {
    if (!item) return
    const t = (fixNote ?? '').trim()
    if (t) {
      setBusy(true)
      try {
        await updateItem(item.id, { fit_notes: t })
      } catch (e) {
        setError((e as Error).message)
        setBusy(false)
        return
      }
      setBusy(false)
    }
    next()
  }

  if (loading && !items.length) return <p className="pad muted">Loading…</p>

  const counts = Object.values(decided).reduce<Record<string, number>>((n, s) => ({ ...n, [s]: (n[s] ?? 0) + 1 }), {})
  const summary = DECISIONS.filter((d) => counts[d.status]).map((d) => `${counts[d.status]} ${d.label.toLowerCase()}`)

  return (
    <main>
      <header className="topbar">
        <h1>Cull</h1>
        {item && (
          <span className="muted">
            {pos + 1} of {ids.length}
          </span>
        )}
      </header>
      <SubNav group="closet" />

      <section className="filters">
        <Chips
          label="Which items"
          scroll
          options={[
            { value: 'all' as CullMode, label: 'Undecided, then the rest' },
            { value: 'undecided' as CullMode, label: 'Undecided only' },
          ]}
          value={mode}
          onChange={(v) => v && start(v)}
        />
        {ids.length > 0 && <progress className="progress" max={ids.length} value={Math.min(pos, ids.length)} />}
      </section>

      {error && <p className="error pad">{error}</p>}

      {!item ? (
        <section className="pad stack empty">
          <p>{ids.length ? 'All done.' : mode === 'undecided' ? 'No undecided items left.' : 'Nothing to review.'}</p>
          {summary.length > 0 && <p className="muted">This round: {summary.join(', ')}.</p>}
          {ids.length > 0 && (
            <button className="btn" onClick={() => start(mode)}>
              Start again
            </button>
          )}
          <Link className="btn" to="/">
            Back to the closet
          </Link>
        </section>
      ) : (
        <section className="cull">
          <Link to={`/item/${item.id}`} className="cull__photo">
            <Photo item={item} className="photo--large" />
          </Link>
          <div className="pad stack">
            <div>
              <h2 className="cull__name">{item.name}</h2>
              <p className="muted small">
                {CATEGORY_LABELS[item.category]}
                {item.subcategory ? ` · ${item.subcategory}` : ''} · {FORMALITY_LABELS[item.formality]} · now{' '}
                <span className={`badge badge--${item.status}`}>{STATUS_LABELS[item.status]}</span>
              </p>
            </div>
            <p>
              <b>{item.wear_count ? `Worn ${plural(item.wear_count, 'time')}` : 'Never logged as worn'}</b>
              {item.last_worn_at && <span className="muted"> · last {dayLabel(item.last_worn_at)}</span>}
            </p>
            {item.fit_notes && <p className="small">Fit: {item.fit_notes}</p>}
            {item.condition_notes && <p className="small">Condition: {item.condition_notes}</p>}

            {fixNote !== null ? (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveFix()
                }}
              >
                <label className="field">
                  <span>What should the tailor fix? (optional)</span>
                  <input autoFocus value={fixNote} onChange={(e) => setFixNote(e.target.value)} placeholder="e.g. take in the waist, shorten sleeves" />
                </label>
                <div className="row">
                  <button className="btn btn--primary" disabled={busy}>
                    {fixNote.trim() ? 'Save and next' : 'Next'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="cull__buttons">
                  {DECISIONS.map((d) => (
                    <button
                      key={d.status}
                      className={`btn cull__btn cull__btn--${d.status}${item.status === d.status ? ' cull__btn--now' : ''}`}
                      disabled={busy}
                      onClick={() => void decide(d.status)}
                    >
                      <b>{d.label}</b>
                      <span className="small">{d.hint}</span>
                    </button>
                  ))}
                </div>
                <div className="row">
                  <button className="btn" disabled={busy || pos === 0} onClick={() => (setFixNote(null), setPos((p) => p - 1))}>
                    ← Back
                  </button>
                  <button className="btn cull__skip" disabled={busy} onClick={() => (queue ? next() : (setQueue(ids), next()))}>
                    Skip →
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </main>
  )
}
