// Gaps screen math: outfit reach per item, and what a wishlist item would add.
//
// What a purchase adds (whatIf) is counted in "good outfits": combinations whose
// best outfit scores within 1 point of the best the closet manages today for that
// occasion and weather. A piece adds good outfits by making new ones (a new top or
// bottom makes new pairs) or by lifting existing ones (a navy blazer where a
// blazer is wanted, a light/dark contrast, one accent color). Plain counts of new
// combinations would favor any extra shirt, however dull; a second brown belt
// adds nothing either way, so duplicates sink to the bottom.
//
// Counting every valid outfit doesn't scale (a 90-item closet has millions, most
// of them the same top and bottom with another belt), so "an outfit" here is a
// top + bottom pair for one occasion and weather that makes at least one valid
// outfit. An item's reach is the number of those it can be worn in: for a top,
// the bottoms it works with; for a belt or blazer, the top + bottom pairs it can
// join. Summed over the six occasions on a mild and on a cold day.

import {
  OCCASIONS,
  REST_SLOTS,
  basePairs,
  bestCompletions,
  candidatesBySlot,
  comboAllowed,
  localToday,
  searchOutfits,
  type Context,
  type EngineItem,
  type Occasion,
  type Partial7,
} from './engine'

export interface Weather {
  label: string
  tempHighF: number
  tempLowF: number
}

export const GAP_WEATHER: Weather[] = [
  { label: 'mild', tempHighF: 62, tempLowF: 55 },
  { label: 'cold', tempHighF: 40, tempLowF: 30 },
]

/** Dressy occasions, where a blazer, belt and leather shoes matter. */
export const DRESSY: ReadonlySet<Occasion> = new Set(['conference', 'dinner', 'date'])

export function gapContexts(today = localToday()): Context[] {
  return OCCASIONS.flatMap((occasion) => GAP_WEATHER.map((w) => ({ occasion, tempHighF: w.tempHighF, tempLowF: w.tempLowF, rain: false, firstDay: true, today })))
}

export interface ContextReach {
  ctx: Context
  /** Top + bottom pairs that make at least one outfit. */
  pairs: number
  /** Item id → pairs it can be worn in. */
  byItem: Map<string, number>
}

const pairKey = (top: { id: string }, bottom: { id: string }) => `${top.id}|${bottom.id}`

/** For one occasion and weather: which pairs work, and which items each can take. */
export function reachIn<T extends EngineItem>(items: readonly T[], ctx: Context): ContextReach {
  const c = candidatesBySlot(items, ctx)
  const byItem = new Map<string, number>()
  let pairs = 0
  for (const base of basePairs(c)) {
    const marked = new Set<string>()
    const mark = (slots: Partial7<T>) => {
      for (const i of Object.values(slots)) if (i) marked.add(i.id)
      return true // one outfit is enough
    }
    if (!searchOutfits(c, REST_SLOTS, { ...base }, new Set([base.top.id, base.bottom.id]), [], mark)) continue
    pairs++
    // Every other candidate: is there an outfit on this pair with it? Its slot is tried first.
    for (const s of REST_SLOTS)
      for (const x of c.bySlot[s]) {
        if (marked.has(x.id) || x.id === base.top.id || x.id === base.bottom.id) continue
        const cur: Partial7<T> = { ...base, [s]: x }
        if (!comboAllowed(cur)) continue
        searchOutfits(
          c,
          REST_SLOTS.filter((r) => r !== s),
          cur,
          new Set([base.top.id, base.bottom.id, x.id]),
          [],
          mark,
        )
      }
    for (const id of marked) byItem.set(id, (byItem.get(id) ?? 0) + 1)
  }
  return { ctx, pairs, byItem }
}

export interface ClosetReach {
  contexts: (ContextReach & {
    /** Pair key → best outfit score on that pair. */
    best: Map<string, number>
    /** A "good outfit" scores at least this (the best score today minus 1). */
    bar: number
  })[]
  /** Item id → total reach over all contexts. */
  total: Map<string, number>
  /** Item id → reach on dressy occasions / everyday ones. */
  dressy: Map<string, number>
  everyday: Map<string, number>
}

const add = (m: Map<string, number>, id: string, n: number) => m.set(id, (m.get(id) ?? 0) + n)

export function closetReach<T extends EngineItem>(items: readonly T[], contexts = gapContexts()): ClosetReach {
  const out: ClosetReach = { contexts: [], total: new Map(), dressy: new Map(), everyday: new Map() }
  for (const ctx of contexts) {
    const r = reachIn(items, ctx)
    const c = candidatesBySlot(items, ctx)
    const best = new Map<string, number>()
    for (const base of basePairs(c)) {
      const [o] = bestCompletions(c, ctx, { ...base })
      if (o) best.set(pairKey(base.top, base.bottom), o.score)
    }
    out.contexts.push({ ...r, best, bar: best.size ? Math.max(...best.values()) - 1 : -Infinity })
    for (const [id, n] of r.byItem) {
      add(out.total, id, n)
      add(DRESSY.has(ctx.occasion) ? out.dressy : out.everyday, id, n)
    }
  }
  return out
}

export interface WhatIf {
  /** Good outfits gained (see the top of this file), in all and by occasion type. */
  total: number
  dressy: number
  everyday: number
  /** Combinations that had no outfit and now have one (new pairs, or pairs it makes work). */
  added: number
  /** Combinations whose best outfit scores higher with it. */
  better: number
}

/**
 * What one item (a wishlist piece or an idea) would add to the closet.
 * `closet` = the items that aren't wishlist; `baseline` = closetReach(closet).
 */
export function whatIf<T extends EngineItem>(closet: readonly T[], wish: T, baseline: ClosetReach): WhatIf {
  const w = { ...wish, status: 'keep' as const }
  const items = [...closet, w]
  const out: WhatIf = { added: 0, better: 0, total: 0, dressy: 0, everyday: 0 }
  for (const before of baseline.contexts) {
    const { ctx } = before
    const c = candidatesBySlot(items, ctx)
    const slots = REST_SLOTS.filter((s) => c.bySlot[s].some((i) => i.id === w.id))
    let good = 0
    for (const base of basePairs(c)) {
      const key = pairKey(base.top, base.bottom)
      const had = before.best.get(key)
      let score: number | undefined
      if (base.top.id === w.id || base.bottom.id === w.id) score = bestCompletions(c, ctx, { ...base })[0]?.score
      else
        for (const s of slots) {
          const cur: Partial7<T> = { ...base, [s]: w }
          if (!comboAllowed(cur)) continue
          const o = bestCompletions(c, ctx, cur)[0]
          if (o && (score === undefined || o.score > score)) score = o.score
        }
      if (score === undefined) continue
      if (had === undefined) out.added++
      else if (score > had) out.better++
      if (score >= before.bar && (had === undefined || had < before.bar)) good++
    }
    out.total += good
    if (DRESSY.has(ctx.occasion)) out.dressy += good
    else out.everyday += good
  }
  return out
}
