import { describe, expect, it } from 'vitest'
import { planSeedImport, SEED_COUNT } from './seed'
import { parseItemInput } from './types'

describe('seed_items.json', () => {
  it('every item fits the vocabularies', () => {
    const plan = planSeedImport([])
    expect(plan.invalid).toEqual([])
    expect(plan.toAdd).toHaveLength(SEED_COUNT)
  })

  it('skips names already in the closet (case-insensitive), so re-importing adds nothing twice', () => {
    const first = planSeedImport([])
    const again = planSeedImport(first.toAdd.map((i) => ({ name: i.name.toUpperCase() })))
    expect(again.toAdd).toEqual([])
    expect(again.skipped).toHaveLength(SEED_COUNT)
  })

  it('keeps seed statuses and defaults missing ones to undecided', () => {
    const plan = planSeedImport([], [
      { name: 'A', category: 'shirt', color_primary: 'white', pattern: 'solid', formality: 3, warmth: 'light', status: 'wishlist' },
      { name: 'B', category: 'shirt', color_primary: 'white', pattern: 'solid', formality: 3, warmth: 'light' },
    ])
    expect(plan.toAdd.map((i) => i.status)).toEqual(['wishlist', 'undecided'])
  })
})

describe('parseItemInput', () => {
  it('rejects values outside the vocabularies', () => {
    const r = parseItemInput({ name: 'X', category: 'hat', color_primary: 'purple', pattern: 'solid', formality: 5, warmth: 'mid' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors).toHaveLength(3)
  })

  it('trims text and turns blanks into null', () => {
    const r = parseItemInput({ name: ' Tee ', category: 'shirt', color_primary: 'white', pattern: 'solid', formality: 1, warmth: 'light', brand: '  ' })
    expect(r.ok && r.value).toMatchObject({ name: 'Tee', brand: null, subcategory: null, in_laundry: false })
  })
})
