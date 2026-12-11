import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Photo } from '../components/Photo'
import { SubNav } from '../components/SubNav'
import { OCCASIONS, SLOT_LABELS, emptyRequiredSlots, type Context } from '../lib/engine'
import { IDEAS, alreadyHave } from '../lib/ideas'
import { useItems } from '../lib/items-context'
import { OCCASION_SHORT, plural } from '../lib/labels'
import { GAP_WEATHER, closetReach, gapContexts, whatIf, type ClosetReach, type WhatIf } from '../lib/reach'
import type { Item, ItemInput } from '../lib/types'
import { CATEGORIES, CATEGORY_LABELS, FORMALITIES, FORMALITY_LABELS, type Category } from '../lib/vocab'

interface Buy {
  key: string
  name: string
  item?: Item // a wishlist item
  idea?: ItemInput // a suggested piece not in the wishlist yet
  w: WhatIf
}

interface Results {
  reach: ClosetReach
  buys: Buy[]
  closet: Item[]
}

/** Gaps: what the closet covers, which purchases would add the most, and each item's outfit reach. */
export function Gaps() {
  const { items, createItem, updateItem, loading } = useItems()
  const [res, setRes] = useState<Results | null>(null)
  const [cat, setCat] = useState<Category | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // The counting takes a moment on a big closet, so it runs after the first paint.
  useEffect(() => {
    const t = setTimeout(() => {
      // Laundry doesn't change what the closet can do.
      const closet = items.filter((i) => i.status !== 'wishlist').map((i) => (i.in_laundry ? { ...i, in_laundry: false } : i))
      const reach = closetReach(closet, gapContexts())
      const wish = items.filter((i) => i.status === 'wishlist')
      const ideas = IDEAS.filter((x) => !alreadyHave(x, items))
      const buys: Buy[] = [
        ...wish.map((i) => ({ key: i.id, name: i.name, item: i, w: whatIf(closet, i, reach) })),
        ...ideas.map((x) => {
          const fake = { ...x, id: `idea:${x.name}`, user_id: '', photo_path: null, wear_count: 0, last_worn_at: null, created_at: '' } as Item
          return { key: fake.id, name: x.name, idea: x, w: whatIf(closet, fake, reach) }
        }),
      ].sort((a, b) => b.w.total - a.w.total || b.w.better + b.w.added - a.w.better - a.w.added || a.name.localeCompare(b.name))
      setRes({ reach, buys, closet })
    }, 30)
    return () => clearTimeout(t)
  }, [items])

  const run = async (label: string, f: () => Promise<unknown>) => {
    setBusy(label)
    setError(null)
    try {
      await f()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const maxBuy = res ? Math.max(1, ...res.buys.map((b) => b.w.total)) : 1

  const reachList = useMemo(() => {
    if (!res) return []
    return res.closet
      .filter((i) => (i.status === 'keep' || i.status === 'undecided') && (!cat || i.category === cat))
      .map((i) => ({ item: i, total: res.reach.total.get(i.id) ?? 0, dressy: res.reach.dressy.get(i.id) ?? 0, everyday: res.reach.everyday.get(i.id) ?? 0 }))
      .sort((a, b) => b.total - a.total || a.item.name.localeCompare(b.item.name))
  }, [res, cat])
  const maxReach = Math.max(1, ...reachList.map((r) => r.total))

  const keepItems = items.filter((i) => i.status === 'keep')
  const matrix = CATEGORIES.map((c) => ({ c, counts: FORMALITIES.map((f) => keepItems.filter((i) => i.category === c && i.formality === f).length) }))

  if (loading && !items.length) return <p className="pad muted">Loading…</p>

  const cell = (ctx: Context) => {
    const r = res?.reach.contexts.find((x) => x.ctx.occasion === ctx.occasion && x.ctx.tempHighF === ctx.tempHighF)
    if (!r) return <td key={ctx.tempHighF}>…</td>
    if (r.pairs) return <td key={ctx.tempHighF}>{r.pairs}</td>
    const missing = emptyRequiredSlots(res!.closet, ctx)
    return (
      <td key={ctx.tempHighF} className="gap-none">
        none{missing.length ? <span className="small"> (no {missing.map((s) => SLOT_LABELS[s].toLowerCase()).join(', ')})</span> : null}
      </td>
    )
  }

  return (
    <main>
      <header className="topbar">
        <h1>Gaps</h1>
      </header>
      <SubNav group="closet" />
      {error && <p className="error pad">{error}</p>}

      <section className="pad stack">
        <h2>What you can dress for</h2>
        <p className="muted small">
          Top + bottom combinations that make a complete outfit, per occasion, on a mild day ({GAP_WEATHER[0].tempHighF}°F) and a cold one (
          {GAP_WEATHER[1].tempHighF}°F).
        </p>
        <table className="table">
          <thead>
            <tr>
              <th />
              {GAP_WEATHER.map((w) => (
                <th key={w.label}>{w.label === 'mild' ? 'Mild' : 'Cold'}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {OCCASIONS.map((occasion) => (
              <tr key={occasion}>
                <th>{OCCASION_SHORT[occasion]}</th>
                {gapContexts().filter((c) => c.occasion === occasion).map(cell)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="pad stack">
        <div className="row spread">
          <h2>Best buys</h2>
          <Link className="btn btn--small" to="/add?status=wishlist">
            + Wishlist item
          </Link>
        </div>
        <p className="muted small">
          What each piece would add to what you own (your wishlist, and classic pieces you don't have yet): how many more good outfits you'd have,
          new ones or existing ones made better. Counted over every occasion, mild and cold. “Good” means as good as your best outfits today, or nearly.
        </p>
        {!res ? (
          <p className="muted">Counting…</p>
        ) : (
          <ol className="ranklist">
            {res.buys.map((b, n) => (
              <li key={b.key} className="rank">
                <div className="rank__head">
                  <span className="rank__n">{n + 1}</span>
                  {b.item ? (
                    <Link to={`/item/${b.item.id}`} className="rank__name">
                      {b.name}
                    </Link>
                  ) : (
                    <span className="rank__name">{b.name}</span>
                  )}
                  <span className={`badge ${b.item ? 'badge--wishlist' : ''}`}>{b.item ? 'wishlist' : 'idea'}</span>
                </div>
                <div className="bar">
                  <span style={{ width: `${(100 * b.w.total) / maxBuy}%` }} />
                </div>
                <p className="small muted">
                  {b.w.total ? (
                    <>
                      <b className="rank__count">+{plural(b.w.total, 'good outfit')}</b> · dressy {b.w.dressy} · everyday {b.w.everyday}
                    </>
                  ) : b.w.added + b.w.better ? (
                    `More variety (${b.w.added + b.w.better} combinations), but none better than what you have.`
                  ) : (
                    'Adds little: you have something that does the same job.'
                  )}
                </p>
                <div className="row">
                  {b.idea ? (
                    <button className="btn btn--small" disabled={!!busy} onClick={() => void run(b.key, () => createItem(b.idea!))}>
                      {busy === b.key ? 'Adding…' : 'Add to wishlist'}
                    </button>
                  ) : (
                    <button className="btn btn--small" disabled={!!busy} onClick={() => void run(b.key, () => updateItem(b.item!.id, { status: 'keep' }))}>
                      {busy === b.key ? 'Saving…' : 'Bought it → closet'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="pad stack">
        <h2>Outfit reach</h2>
        <p className="muted small">
          In how many combinations each piece can be worn (all occasions, mild and cold). High: core pieces. Near zero: rarely fits in, a candidate to cut,
          or a sign something to wear it with is missing. Tailor and donate items aren't counted.
        </p>
        <Chips
          label="Category"
          scroll
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
          value={cat}
          allowClear
          onChange={(v) => setCat(v)}
        />
        {!res ? (
          <p className="muted">Counting…</p>
        ) : (
          <ul className="reachlist">
            {reachList.map(({ item, total, dressy, everyday }) => (
              <li key={item.id}>
                <Link to={`/item/${item.id}`} className="reach">
                  <Photo item={item} />
                  <span className="reach__body">
                    <span className="reach__name">{item.name}</span>
                    <span className="bar">
                      <span style={{ width: `${(100 * total) / maxReach}%` }} />
                    </span>
                    <span className="small muted">
                      {total} · dressy {dressy} · everyday {everyday} · worn {item.wear_count}×
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="pad stack">
        <h2>Closet at a glance</h2>
        <p className="muted small">Items marked keep, by type and dressiness.</p>
        <table className="table table--matrix">
          <thead>
            <tr>
              <th />
              {FORMALITIES.map((f) => (
                <th key={f} title={FORMALITY_LABELS[f]}>
                  {f}
                  <span className="small muted"> {FORMALITY_LABELS[f].split(' ')[0].toLowerCase()}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map(({ c, counts }) => (
              <tr key={c}>
                <th>{CATEGORY_LABELS[c]}</th>
                {counts.map((n, f) => (
                  <td key={f} className={n ? undefined : 'muted'}>
                    {n || '·'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  )
}
