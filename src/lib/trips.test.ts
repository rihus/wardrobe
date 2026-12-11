import { describe, expect, it } from 'vitest'
import seedFile from '../../seed_items.json'
import type { EngineItem } from './engine'
import { datesBetween, isFirstDay, makeDays, packingList, planTrip, slotsOf, type TripDay } from './trips'
import { parseItemInput } from './types'

const seed: EngineItem[] = (seedFile as unknown[]).map((r) => {
  const p = parseItemInput(r)
  if (!p.ok) throw new Error(p.errors.join())
  return { ...p.value, id: p.value.name, last_worn_at: '2026-12-09' }
})

const day = (date: string, occasion: TripDay['occasion'], hi = 55, lo = 40, rain = false): TripDay => ({ date, occasion, temp_high_f: hi, temp_low_f: lo, rain })

describe('days', () => {
  it('lists every date, across month ends', () => {
    expect(datesBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  it('makes travel days at the ends, keeps days already set when the range changes', () => {
    const d = makeDays('2026-12-01', '2026-12-04')
    expect(d.map((x) => x.occasion)).toEqual(['travel', 'casual', 'casual', 'travel'])
    const edited = d.map((x, n) => (n === 1 ? { ...x, occasion: 'conference' as const, temp_high_f: 30 } : x))
    const longer = makeDays('2026-12-02', '2026-12-06', edited)
    expect(longer[0]).toMatchObject({ date: '2026-12-02', occasion: 'conference', temp_high_f: 30 })
    expect(longer.at(-1)).toMatchObject({ date: '2026-12-06', occasion: 'travel' })
  })

  it('a multi-day conference prefers the blazer on its first day only', () => {
    const d = [day('2026-12-01', 'travel'), day('2026-12-02', 'conference'), day('2026-12-03', 'conference'), day('2026-12-04', 'dinner'), day('2026-12-05', 'conference')]
    expect(d.map((_, n) => isFirstDay(d, n))).toEqual([true, true, false, true, true])
  })
})

describe('planTrip', () => {
  const trip = [
    day('2026-12-01', 'travel'),
    day('2026-12-02', 'conference'),
    day('2026-12-03', 'conference'),
    day('2026-12-04', 'conference'),
    day('2026-12-05', 'travel'),
  ]

  it('plans every day and reuses packed bottoms and shoes', () => {
    const plan = planTrip(seed, trip)
    expect(plan.every((p) => p && p.items.length >= 3)).toBe(true)
    const distinct = new Set(plan.flatMap((p) => p!.items.map((i) => i.id)))
    const total = plan.reduce((n, p) => n + p!.items.length, 0)
    expect(distinct.size).toBeLessThan(total * 0.75)
    // A fresh top on consecutive days.
    for (let n = 1; n < plan.length; n++) expect(plan[n]!.slots.top!.id).not.toBe(plan[n - 1]!.slots.top!.id)
  })

  it('ignores wear from before the trip, and honors "other option"', () => {
    const plan = planTrip(seed, trip)
    const again = planTrip(seed, trip, [undefined, new Set([plan[1]!.items.map((i) => i.id).sort().join('+')])])
    expect(again[1]!.items.map((i) => i.id).sort()).not.toEqual(plan[1]!.items.map((i) => i.id).sort())
    expect(again[0]).toEqual(plan[0])
  })

  it('returns null for a day nothing fits', () => {
    expect(planTrip(seed.filter((i) => i.category !== 'shoes'), [day('2026-12-01', 'casual')])).toEqual([null])
  })
})

describe('packingList', () => {
  const pick = (name: string) => seed.find((i) => i.name === name)!
  it('wears the bulky things on the way and packs the rest once', () => {
    const plan = planTrip(seed, [day('2026-12-01', 'travel', 40, 30), day('2026-12-02', 'conference', 40, 30), day('2026-12-03', 'casual', 40, 30)])
    const ids = plan.map((p) => p!.items.map((i) => i.id))
    const { wear, bag } = packingList(seed, ids)
    const all = new Set(ids.flat())
    expect(new Set([...wear, ...bag].map((i) => i.id))).toEqual(all)
    expect(wear.some((i) => i.category === 'outerwear')).toBe(true)
    expect(bag.some((i) => i.category === 'outerwear')).toBe(false)
  })

  it('swaps in heavier shoes for the trip when they go with the outfit', () => {
    const outfit = ['White/navy micro-print shirt', 'Grey five-pocket pants', 'White leather sneakers'].map((n) => pick(n).id)
    const later = ['Pink micro-check shirt', 'Grey five-pocket pants', 'Cognac pebble-grain derbies'].map((n) => pick(n).id)
    const { wear, bag } = packingList(seed, [outfit, later])
    expect(wear.find((i) => i.category === 'shoes')?.name).toBe('Cognac pebble-grain derbies')
    expect(bag.map((i) => i.name)).toContain('White leather sneakers')
  })

  it('rebuilds slots from ids, a sweater over a shirt as the layer', () => {
    const s = slotsOf(seed, ['Navy V-neck sweater vest', 'White/navy micro-print shirt'].map((n) => pick(n).id))
    expect(s.top?.name).toBe('White/navy micro-print shirt')
    expect(s.mid?.name).toBe('Navy V-neck sweater vest')
  })
})
