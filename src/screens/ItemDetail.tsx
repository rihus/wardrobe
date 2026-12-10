import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Photo } from '../components/Photo'
import { useItems } from '../lib/items-context'
import { CATEGORY_LABELS, COLOR_HEX, FORMALITY_LABELS, PATTERN_HINTS, STATUSES, STATUS_LABELS, cap, type Status } from '../lib/vocab'

const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export function ItemDetail() {
  const { id = '' } = useParams()
  const { getItem, updateItem, loading } = useItems()
  const navigate = useNavigate()
  const item = getItem(id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!item) return <p className="pad muted">{loading ? 'Loading…' : 'Item not found.'}</p>

  const patch = async (p: Parameters<typeof updateItem>[1]) => {
    setBusy(true)
    setError(null)
    try {
      await updateItem(item.id, p)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const rows: [string, React.ReactNode][] = [
    ['Category', `${CATEGORY_LABELS[item.category]}${item.subcategory ? ` · ${item.subcategory}` : ''}`],
    [
      'Color',
      <span key="colors" className="colors">
        <span className="swatch" style={{ background: COLOR_HEX[item.color_primary] }} />
        {item.color_primary}
        {item.color_secondary && (
          <>
            {' + '}
            <span className="swatch" style={{ background: COLOR_HEX[item.color_secondary] }} />
            {item.color_secondary}
          </>
        )}
      </span>,
    ],
    ['Pattern', PATTERN_HINTS[item.pattern]],
    ['Formality', `${item.formality} · ${FORMALITY_LABELS[item.formality]}`],
    ['Warmth', cap(item.warmth)],
  ]
  if (item.brand) rows.push(['Brand', item.brand])
  if (item.fit_notes) rows.push(['Fit', item.fit_notes])
  if (item.condition_notes) rows.push(['Condition', item.condition_notes])

  return (
    <main className="detail">
      <header className="topbar">
        <button className="btn btn--small" onClick={() => navigate(-1)} aria-label="Back">
          ←
        </button>
        <h1 className="topbar__title">{item.name}</h1>
        <Link className="btn btn--small" to={`/item/${item.id}/edit`}>
          Edit
        </Link>
      </header>

      <Photo item={item} className="photo--large" />

      <section className="pad stack">
        <p className="muted">
          {item.wear_count ? `Worn ${item.wear_count}×` : 'Never logged as worn'}
          {item.last_worn_at && ` · last ${fmtDate(item.last_worn_at)}`}
        </p>

        <div className="segmented" role="radiogroup" aria-label="Status">
          {STATUSES.map((s: Status) => (
            <button
              key={s}
              role="radio"
              aria-checked={item.status === s}
              className={item.status === s ? `seg seg--on badge--${s}` : 'seg'}
              disabled={busy}
              onClick={() => void patch({ status: s })}
            >
              {STATUS_LABELS[s]}
            </button>
          ))}
        </div>

        <label className="toggle">
          <input type="checkbox" checked={item.in_laundry} disabled={busy} onChange={(e) => void patch({ in_laundry: e.target.checked })} />
          <span>In laundry (left out of suggestions)</span>
        </label>

        {error && <p className="error">{error}</p>}

        <dl className="props">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  )
}
