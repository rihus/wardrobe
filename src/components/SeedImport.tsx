import { useState } from 'react'
import { planSeedImport, SEED_COUNT } from '../lib/seed'
import { useItems } from '../lib/items-context'

/** One-tap import of seed_items.json; skips names already in the closet, so it is safe to press again. */
export function SeedImport() {
  const { items, insertMany } = useItems()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const plan = planSeedImport(items)

  const run = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const added = await insertMany(plan.toAdd)
      const parts = [`Added ${added.length}`]
      if (plan.skipped.length) parts.push(`skipped ${plan.skipped.length} already in closet`)
      if (plan.invalid.length) parts.push(`${plan.invalid.length} invalid: ${plan.invalid.map((i) => i.name).join(', ')}`)
      setMsg(parts.join('; ') + '.')
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <button className="btn btn--primary" onClick={() => void run()} disabled={busy || !plan.toAdd.length}>
        {busy
          ? 'Importing…'
          : plan.toAdd.length
            ? `Import starter items (${plan.toAdd.length} of ${SEED_COUNT})`
            : 'Starter items already imported'}
      </button>
      {msg && <p className="muted">{msg}</p>}
    </div>
  )
}
