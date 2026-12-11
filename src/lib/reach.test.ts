import { describe, expect, it } from 'vitest'
import seedFile from '../../seed_items.json'
import { validOutfits, type Context, type EngineItem } from './engine'
import { closetReach, gapContexts, reachIn, whatIf } from './reach'
import { parseItemInput } from './types'

const mk = (p: Partial<EngineItem> & Pick<EngineItem, 'name' | 'category'>): EngineItem => ({
  id: p.name,
  subcategory: null,
  color_primary: 'navy',
  color_secondary: null,
  pattern: 'solid',
  formality: 3,
  warmth: 'mid',
  status: 'keep',
  fit_notes: null,
  condition_notes: null,
  in_laundry: false,
  last_worn_at: null,
  ...p,
})

const white = mk({ name: 'white shirt', category: 'shirt', color_primary: 'white' })
const blue = mk({ name: 'blue shirt', category: 'shirt', color_primary: 'light blue' })
const pants = mk({ name: 'grey pants', category: 'bottom', color_primary: 'grey' })
const brownShoes = mk({ name: 'brown derby', category: 'shoes', color_primary: 'brown' })
const brownBelt = mk({ name: 'brown belt', category: 'belt', color_primary: 'brown' })
const blackBelt = mk({ name: 'black belt', category: 'belt', color_primary: 'black' })
const conf: Context = { occasion: 'conference', tempHighF: 62, tempLowF: 55, rain: false, firstDay: true, today: '2026-12-10' }

describe('reachIn', () => {
  it('counts top + bottom pairs that make an outfit, and the pairs each item can join', () => {
    const r = reachIn([white, blue, pants, brownShoes, brownBelt, blackBelt], conf)
    expect(r.pairs).toBe(2)
    expect(Object.fromEntries(r.byItem)).toEqual({ 'white shirt': 1, 'blue shirt': 1, 'grey pants': 2, 'brown derby': 2, 'brown belt': 2 })
    // The black belt doesn't go with the only (brown) shoes.
  })

  it('agrees with the full enumeration on the seed closet', () => {
    const seed: EngineItem[] = (seedFile as unknown[]).map((raw) => {
      const p = parseItemInput(raw)
      if (!p.ok) throw new Error(p.errors.join())
      return { ...p.value, id: p.value.name, last_worn_at: null }
    })
    for (const ctx of gapContexts('2026-12-10')) {
      const r = reachIn(seed, ctx)
      const pairsOf = new Map<string, Set<string>>()
      for (const o of validOutfits(seed, ctx))
        for (const i of o.items) pairsOf.set(i.id, (pairsOf.get(i.id) ?? new Set()).add(`${o.slots.top!.id}|${o.slots.bottom!.id}`))
      expect(Object.fromEntries(r.byItem), `${ctx.occasion} ${ctx.tempHighF}`).toEqual(Object.fromEntries([...pairsOf].map(([id, s]) => [id, s.size])))
    }
  })
})

describe('whatIf', () => {
  const contexts = [conf, { ...conf, occasion: 'office' as const }]

  it('counts combinations it makes work, and new pairs', () => {
    const closet = [white, blue, pants, brownShoes]
    const base = closetReach(closet, contexts)
    // Conference needs a belt: no outfit without one.
    expect(base.contexts[0].pairs).toBe(0)
    expect(whatIf(closet, { ...brownBelt, status: 'wishlist' }, base)).toMatchObject({ added: 2, better: 0, total: 2, dressy: 2, everyday: 0 })
    const chinos = mk({ name: 'navy chinos', category: 'bottom', formality: 2, status: 'wishlist' })
    // Office: two new pairs (white and blue shirt with the chinos); conference still has no belt.
    expect(whatIf(closet, chinos, base)).toMatchObject({ added: 2, better: 0, everyday: 2 })
    // A plain shirt adds new pairs; only the ones as good as the best today count as good outfits.
  })

  it('counts outfits that score higher, and a duplicate adds nothing', () => {
    const closet = [white, pants, brownShoes, brownBelt]
    const base = closetReach(closet, [conf])
    const blazer = mk({ name: 'navy blazer', category: 'jacket', status: 'wishlist' })
    expect(whatIf(closet, blazer, base)).toMatchObject({ added: 0, better: 1, total: 0 }) // the only pair was already the best
    const withBlue = [...closet, blue]
    const base2 = closetReach(withBlue, [conf])
    expect(whatIf(withBlue, blazer, base2).better).toBe(2)
    expect(whatIf(closet, { ...brownBelt, id: 'belt 2', status: 'wishlist' }, base).total).toBe(0)
  })
})
