import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Chips, type ChipOption } from '../components/Chips'
import { Photo } from '../components/Photo'
import { SeedImport } from '../components/SeedImport'
import { SubNav } from '../components/SubNav'
import { useItems } from '../lib/items-context'
import type { Item } from '../lib/types'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  COLOR_HEX,
  COLORS,
  FORMALITIES,
  FORMALITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  type Category,
  type Status,
} from '../lib/vocab'

type StatusFilter = Status | 'closet' | 'all'

const STATUS_OPTIONS: ChipOption<StatusFilter>[] = [
  { value: 'closet', label: 'In closet' },
  ...STATUSES.map((s) => ({ value: s as StatusFilter, label: STATUS_LABELS[s] })),
  { value: 'all', label: 'All' },
]

const matchesStatus = (i: Item, f: StatusFilter) => (f === 'all' ? true : f === 'closet' ? i.status !== 'wishlist' : i.status === f)

const byCategoryThenName = (a: Item, b: Item) =>
  CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name)

export function Closet() {
  const { items, loading, error, reload } = useItems()
  const [params, setParams] = useSearchParams()
  const [showMore, setShowMore] = useState(false)

  const status = (params.get('status') as StatusFilter | null) ?? 'closet'
  const category = params.get('cat') as Category | null
  const formality = params.get('f') ? Number(params.get('f')) : null
  const color = params.get('color')

  const set = (key: string, v: string | number | null) => {
    const next = new URLSearchParams(params)
    if (v === null || v === '') next.delete(key)
    else next.set(key, String(v))
    setParams(next, { replace: true })
  }

  const inStatus = useMemo(() => items.filter((i) => matchesStatus(i, status)), [items, status])

  const shown = useMemo(
    () =>
      inStatus
        .filter(
          (i) =>
            (!category || i.category === category) &&
            (!formality || i.formality === formality) &&
            (!color || i.color_primary === color || i.color_secondary === color),
        )
        .sort(byCategoryThenName),
    [inStatus, category, formality, color],
  )

  const categoryOptions: ChipOption<Category>[] = CATEGORIES.map((c) => ({
    value: c,
    label: `${CATEGORY_LABELS[c]} ${inStatus.filter((i) => i.category === c).length}`,
  }))
  const usedColors = COLORS.filter((c) => items.some((i) => i.color_primary === c || i.color_secondary === c))
  const extraFilters = (status !== 'closet' ? 1 : 0) + (formality ? 1 : 0) + (color ? 1 : 0)

  if (loading && !items.length) return <p className="pad muted">Loading…</p>

  return (
    <main>
      <header className="topbar">
        <h1>Closet</h1>
        <span className="muted">{shown.length} items</span>
        <button className="btn btn--small" onClick={() => setShowMore((s) => !s)} aria-expanded={showMore}>
          Filters{extraFilters ? ` (${extraFilters})` : ''}
        </button>
      </header>
      <SubNav group="closet" />

      {error && (
        <p className="error pad">
          {error}{' '}
          <button className="btn btn--small" onClick={() => void reload()}>
            Retry
          </button>
        </p>
      )}

      <div className="filters">
        <Chips label="Category" scroll options={categoryOptions} value={category} allowClear onChange={(v) => set('cat', v)} />
        {showMore && (
          <>
            <Chips label="Status" scroll options={STATUS_OPTIONS} value={status} onChange={(v) => set('status', v === 'closet' ? null : v)} />
            <Chips
              label="Formality"
              scroll
              options={FORMALITIES.map((f) => ({ value: f, label: `${f} · ${FORMALITY_LABELS[f]}` }))}
              value={formality as (typeof FORMALITIES)[number] | null}
              allowClear
              onChange={(v) => set('f', v)}
            />
            <Chips
              label="Color"
              scroll
              options={usedColors.map((c) => ({ value: c as string, label: c, swatch: COLOR_HEX[c] }))}
              value={color}
              allowClear
              onChange={(v) => set('color', v)}
            />
            {(extraFilters > 0 || category) && (
              <button className="btn btn--small" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Clear all filters
              </button>
            )}
          </>
        )}
      </div>

      {!items.length && !loading ? (
        <section className="empty pad stack">
          <p>Your closet is empty.</p>
          <SeedImport />
          <Link className="btn" to="/add">
            Add an item
          </Link>
        </section>
      ) : !shown.length ? (
        <p className="pad muted">Nothing matches these filters.</p>
      ) : (
        <ul className="grid">
          {shown.map((i) => (
            <li key={i.id}>
              <Link to={`/item/${i.id}`} className="card">
                <Photo item={i} />
                <span className="card__name">{i.name}</span>
                <span className="card__meta">
                  {i.status !== 'keep' && <span className={`badge badge--${i.status}`}>{STATUS_LABELS[i.status]}</span>}
                  {i.in_laundry && <span className="badge">Laundry</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
