import type { Item, ItemInput } from './types'

// Classic pieces the Gaps screen tests against the closet ("what would this
// add?"), so buying advice comes from the same rules as the outfits. A style
// call made for the user (they asked Claude to choose): versatile, plain,
// mostly neutral pieces that pair with a lot, plus one or two easy colors.
// Ideas the closet or wishlist already has are hidden.

const idea = (p: Omit<ItemInput, 'status' | 'fit_notes' | 'condition_notes' | 'brand' | 'in_laundry' | 'color_secondary' | 'pattern'> & Partial<ItemInput>): ItemInput => ({
  status: 'wishlist',
  fit_notes: null,
  condition_notes: null,
  brand: null,
  in_laundry: false,
  color_secondary: null,
  pattern: 'solid',
  ...p,
})

export const IDEAS: ItemInput[] = [
  idea({ name: 'Navy blazer', category: 'jacket', subcategory: 'blazer', color_primary: 'navy', formality: 3, warmth: 'mid' }),
  idea({ name: 'Mid-grey wool trousers', category: 'bottom', subcategory: 'trousers', color_primary: 'grey', formality: 3, warmth: 'mid' }),
  idea({ name: 'Navy chinos', category: 'bottom', subcategory: 'chinos', color_primary: 'navy', formality: 2, warmth: 'mid' }),
  idea({ name: 'Olive chinos', category: 'bottom', subcategory: 'chinos', color_primary: 'olive', formality: 2, warmth: 'mid' }),
  idea({ name: 'Dark denim jeans', category: 'bottom', subcategory: 'jeans', color_primary: 'denim dark', formality: 2, warmth: 'mid' }),
  idea({ name: 'Light blue oxford shirt', category: 'shirt', subcategory: 'oxford', color_primary: 'light blue', formality: 3, warmth: 'light' }),
  idea({ name: 'White oxford shirt', category: 'shirt', subcategory: 'oxford', color_primary: 'white', formality: 3, warmth: 'light' }),
  idea({ name: 'Navy merino crewneck', category: 'knit', subcategory: 'sweater', color_primary: 'navy', formality: 2, warmth: 'mid' }),
  idea({ name: 'Grey merino crewneck', category: 'knit', subcategory: 'sweater', color_primary: 'grey', formality: 2, warmth: 'mid' }),
  idea({ name: 'Burgundy crewneck', category: 'knit', subcategory: 'sweater', color_primary: 'burgundy', formality: 2, warmth: 'mid' }),
  idea({ name: 'Navy quarter-zip', category: 'knit', subcategory: 'quarter-zip', color_primary: 'navy', formality: 2, warmth: 'mid' }),
  idea({ name: 'Dark brown leather chukkas', category: 'shoes', subcategory: 'chukka', color_primary: 'brown', formality: 3, warmth: 'mid' }),
  idea({ name: 'Dark brown leather loafers', category: 'shoes', subcategory: 'loafer', color_primary: 'brown', formality: 3, warmth: 'light' }),
  idea({ name: 'White leather sneakers', category: 'shoes', subcategory: 'sneaker', color_primary: 'white', formality: 1, warmth: 'light' }),
  idea({ name: 'Brown leather dress belt', category: 'belt', subcategory: 'dress belt', color_primary: 'brown', formality: 3, warmth: 'light' }),
  idea({ name: 'Charcoal wool overcoat', category: 'outerwear', subcategory: 'overcoat', color_primary: 'charcoal', formality: 4, warmth: 'warm' }),
]

/** True when the closet or wishlist already has this kind of piece (same type and color; no subtype counts as the same). */
export function alreadyHave(idea: ItemInput, items: readonly Pick<Item, 'category' | 'subcategory' | 'color_primary' | 'status'>[]): boolean {
  const sub = (x: string | null) => (x ?? '').toLowerCase()
  return items.some(
    (i) =>
      i.status !== 'donate' &&
      i.category === idea.category &&
      i.color_primary === idea.color_primary &&
      (!i.subcategory || !idea.subcategory || sub(i.subcategory) === sub(idea.subcategory)),
  )
}
