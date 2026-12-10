import type { Item } from './types'

// Cull review order: undecided items first, then the rest of the closet (keep
// and tailor), least worn first within each group; never-worn before worn,
// longest-ago before recent. Donate and wishlist items are already decided.

export type CullMode = 'all' | 'undecided'

type CullItem = Pick<Item, 'id' | 'name' | 'status' | 'wear_count' | 'last_worn_at'>

const byLeastWorn = (a: CullItem, b: CullItem) =>
  a.wear_count - b.wear_count ||
  (a.last_worn_at ?? '').localeCompare(b.last_worn_at ?? '') ||
  a.name.localeCompare(b.name)

export function cullQueue<T extends CullItem>(items: readonly T[], mode: CullMode = 'all'): T[] {
  const undecided = items.filter((i) => i.status === 'undecided').sort(byLeastWorn)
  if (mode === 'undecided') return undecided
  const rest = items.filter((i) => i.status === 'keep' || i.status === 'tailor').sort(byLeastWorn)
  return [...undecided, ...rest]
}
