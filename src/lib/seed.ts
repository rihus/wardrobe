import seedFile from '../../seed_items.json'
import { parseItemInput, type Item, type ItemInput } from './types'

export const SEED_COUNT = (seedFile as unknown[]).length

export interface SeedPlan {
  toAdd: ItemInput[]
  skipped: string[] // names already in the closet
  invalid: { name: string; errors: string[] }[]
}

/** Works out which seed items to insert; items whose name is already in the closet are skipped, so it can be re-run. */
export function planSeedImport(existing: Pick<Item, 'name'>[], raw: unknown[] = seedFile as unknown[]): SeedPlan {
  const have = new Set(existing.map((i) => i.name.trim().toLowerCase()))
  const plan: SeedPlan = { toAdd: [], skipped: [], invalid: [] }
  for (const r of raw) {
    const parsed = parseItemInput(r)
    const name = String((r as { name?: unknown })?.name ?? '(no name)')
    if (!parsed.ok) plan.invalid.push({ name, errors: parsed.errors })
    else if (have.has(parsed.value.name.toLowerCase())) plan.skipped.push(parsed.value.name)
    else {
      have.add(parsed.value.name.toLowerCase())
      plan.toAdd.push(parsed.value)
    }
  }
  return plan
}
