// Outfit engine: plain rules from SPEC.md ("Outfit engine"), no AI, no I/O.
//
// suggest(items, context) → up to 3 outfits. Everything here is a pure function
// of its arguments (today's date is passed in), so it is easy to test and can be
// reused by the Gaps screen (outfit reach, wishlist what-if) and Trips.
//
// Decisions made with the user where the spec was unclear (2026-12-10):
// - Outerwear is worn there and taken off: it skips the formality rule and is
//   left out of the formality average. It still counts for pattern and color.
// - A sweater (not a vest) may be the top on its own, or a mid layer over a
//   shirt. Sweater vests and `layer` items (fleeces) are mid layers over a shirt.
// - Accent colors: primary and secondary colors of every item count; the same
//   accent twice counts once.
// - Occasion ranges: items may be 1 below the low end up to 1 above the high
//   end; the +3 bonus applies when the rounded average falls inside the range.
// - "Formality ≥ 3" (belt required, black shoes allowed) means the occasion:
//   conference and dinner.
// - Shoes outside the brown and black leather families (white sneakers, grey
//   nubuck) take any belt, or none.
// - Conference prefers a blazer on the first day only (`firstDay` switch).
//
// Other choices made here:
// - Outerwear is only offered when it is needed (high < 50°F) or may be wanted
//   (rain, or a low below 50°F), unless locked; otherwise every mild-day outfit
//   could carry the puffer.
// - Recently worn (changed with the user: pants, shoes etc. get re-worn, and there
//   aren't enough clothes or laundry days for a 60-day cycle): only the top gets
//   the spec's −2 (worn in the last 2 days) / −1 (3–5 days ago); a mid layer, worn
//   over a shirt, gets −1 for the last 2 days; bottoms, shoes, belts, jackets and
//   coats are re-worn freely. The spec's "+1 per item not worn in 60 days" is dropped.
// - "No two outfits share more than 2 items" doesn't count locked items, so
//   locking today's pants gives three different shirts with them.
// - A blazer for "casual" (blazer: no) is left out unless locked.
//
// Style touches added after the user asked the app to carry the taste (look good,
// dates included) rather than ask them style questions:
// - A "date" occasion: smart casual to business casual (2–3). A date may be a
//   drink or a walk, so a blazer is optional (no bonus); a dressy dinner date is
//   the "dinner" occasion. Nothing casual (level 1) except the coat and shoes
//   (clean white sneakers with dark jeans are a casual-date classic), so no
//   fleeces or varsity sweaters.
// - Above 70°F only light-warmth knits and layers (the spec only drops warm ones).
// - A blazer brings a belt (the spec's original wording: "belt required if … a
//   jacket … is used"), when there is a belt to wear.
// - The 3 suggestions also differ in top or bottom, so small outfits (top,
//   bottom, shoes) don't come back as one outfit with three pairs of shoes.
// - +1 when the upper half and the bottom contrast in lightness (light over dark
//   or dark over light), which reads sharper than one flat tone.
// - −1 per item whose condition notes say it looks worn (scuffed, stained,
//   creased…) on the occasions where first impressions count.
// - +1 for a smart coat (an overcoat or trench, formality 3+) over a
//   conference or dinner outfit: a puffer over a blazer reads casual.
// - Trips: +1 per item already packed for an earlier day (not the top), so a
//   trip needs fewer clothes.

import type { Item } from './types'
import { NEUTRALS, type Color } from './vocab'

export const OCCASIONS = ['conference', 'date', 'dinner', 'office', 'casual', 'travel'] as const
export type Occasion = (typeof OCCASIONS)[number]

type BlazerPref = 'preferred' | 'first-day' | 'optional' | 'no'

export const OCCASION_INFO: Record<Occasion, { label: string; min: number; max: number; blazer: BlazerPref }> = {
  conference: { label: 'Conference / meeting', min: 3, max: 3, blazer: 'first-day' },
  date: { label: 'Date', min: 2, max: 3, blazer: 'optional' },
  dinner: { label: 'Dinner (nice)', min: 3, max: 4, blazer: 'preferred' },
  office: { label: 'Office', min: 2, max: 3, blazer: 'optional' },
  casual: { label: 'Casual / weekend', min: 1, max: 2, blazer: 'no' },
  travel: { label: 'Travel', min: 1, max: 2, blazer: 'optional' },
}

export const SLOTS = ['outerwear', 'jacket', 'mid', 'top', 'belt', 'bottom', 'shoes'] as const
export type Slot = (typeof SLOTS)[number]

export const SLOT_LABELS: Record<Slot, string> = {
  outerwear: 'Coat',
  jacket: 'Jacket',
  mid: 'Layer',
  top: 'Top',
  belt: 'Belt',
  bottom: 'Bottom',
  shoes: 'Shoes',
}

/** The fields the engine reads; tests can build items with just these. */
export type EngineItem = Pick<
  Item,
  | 'id'
  | 'name'
  | 'category'
  | 'subcategory'
  | 'color_primary'
  | 'color_secondary'
  | 'pattern'
  | 'formality'
  | 'warmth'
  | 'status'
  | 'fit_notes'
  | 'condition_notes'
  | 'in_laundry'
  | 'last_worn_at'
>

export interface Context {
  occasion: Occasion
  tempHighF: number
  /** Optional: a low below 50°F makes a coat an option even on a milder day. */
  tempLowF?: number
  rain: boolean
  /** Conference only: the first day, when a blazer is preferred. */
  firstDay?: boolean
  /** Item ids every outfit must include. */
  locked?: readonly string[]
  /** YYYY-MM-DD, for the recently-worn scoring. */
  today: string
  /** What-if mode (Gaps screen): also use wishlist items. */
  includeWishlist?: boolean
  /** Trips: items already packed for earlier days; each one reused (apart from the top) earns +1. */
  packed?: ReadonlySet<string>
}

export interface ScorePart {
  label: string
  points: number
}

export interface Outfit<T extends EngineItem = EngineItem> {
  slots: Partial<Record<Slot, T>>
  /** In SLOTS order (top of the body first). */
  items: T[]
  /** Sorted item ids joined; identifies the outfit. */
  key: string
  score: number
  parts: ScorePart[]
}

// ---------------------------------------------------------------------------
// Item helpers
// ---------------------------------------------------------------------------

const sub = (i: EngineItem) => (i.subcategory ?? '').toLowerCase()
const isVest = (i: EngineItem) => i.category === 'knit' && sub(i).includes('vest')
const isDenim = (c: string | null) => !!c && c.startsWith('denim')
/** Occasions where looking worn costs points. */
const SHARP_OCCASIONS: ReadonlySet<Occasion> = new Set(['conference', 'date', 'dinner'])
const LOOKS_WORN = /scuff|stain|crease|worn|faded|pill|frayed|hole/i

/** Rough lightness of each color: 0 dark, 1 middle, 2 light (for the contrast bonus). */
const TONE: Record<Color, 0 | 1 | 2> = {
  navy: 0,
  charcoal: 0,
  black: 0,
  brown: 0,
  burgundy: 0,
  olive: 0,
  teal: 0,
  'denim dark': 0,
  grey: 1,
  cognac: 1,
  blue: 1,
  'denim mid': 1,
  orange: 1,
  mustard: 1,
  green: 2,
  'light grey': 2,
  white: 2,
  cream: 2,
  tan: 2,
  pink: 2,
  'light blue': 2,
  'denim light': 2,
}
export const toneOf = (c: string) => TONE[c as Color] ?? 1

const DRESSY_BOTTOM_COLORS: ReadonlySet<string> = new Set(['charcoal', 'grey', 'navy', 'black'])

/** Belt/shoe leather family: brown/cognac/tan, black, or none (white, grey…). */
export function leatherFamily(color: string): 'brown' | 'black' | null {
  if (color === 'brown' || color === 'cognac' || color === 'tan') return 'brown'
  if (color === 'black') return 'black'
  return null
}

export const colorsOf = (i: EngineItem): string[] => (i.color_secondary ? [i.color_primary, i.color_secondary] : [i.color_primary])
const accentsOf = (i: EngineItem) => colorsOf(i).filter((c) => !NEUTRALS.has(c as Color))
const isBold = (i: EngineItem) => i.pattern === 'check' || i.pattern === 'stripe' || i.pattern === 'print'

/** Which slots an item can fill. */
export function slotsFor(i: EngineItem): Slot[] {
  switch (i.category) {
    case 'shirt':
      return ['top']
    case 'knit':
      return isVest(i) ? ['mid'] : ['top', 'mid']
    case 'layer':
      return ['mid']
    case 'jacket':
      return ['jacket']
    case 'outerwear':
      return ['outerwear']
    case 'bottom':
      return ['bottom']
    case 'shoes':
      return ['shoes']
    case 'belt':
      return ['belt']
  }
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

/** Today's date in the device's time zone, as YYYY-MM-DD. */
export function localToday(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// ---------------------------------------------------------------------------
// Candidate pool and per-slot candidates
// ---------------------------------------------------------------------------

/** Items the engine may use: keep or undecided (plus wishlist in what-if mode), not in the laundry. */
export function candidatePool<T extends EngineItem>(items: readonly T[], ctx: Pick<Context, 'includeWishlist'>): T[] {
  return items.filter(
    (i) => !i.in_laundry && (i.status === 'keep' || i.status === 'undecided' || (ctx.includeWishlist === true && i.status === 'wishlist')),
  )
}

const wantsBlazer = (ctx: Context) => {
  const b = OCCASION_INFO[ctx.occasion].blazer
  return b === 'preferred' || (b === 'first-day' && ctx.firstDay === true)
}

/** Rules that depend on one item only (1, 5's occasion half, 7's heat half, 8's shoe half). */
function itemAllowed(i: EngineItem, slot: Slot, ctx: Context): boolean {
  const occ = OCCASION_INFO[ctx.occasion]
  // Rule 1 (outerwear exempt: it comes off on arrival).
  if (slot !== 'outerwear' && (i.formality < occ.min - 1 || i.formality > occ.max + 1)) return false
  // Rule 5, occasion half: black shoes only for formality-3 occasions.
  if (slot === 'shoes' && i.color_primary === 'black' && occ.min < 3) return false
  // Rule 7: no warm knits above 70°F (style: no mid-warmth knits or layers either).
  if (ctx.tempHighF > 70 && (i.category === 'knit' || i.category === 'layer') && i.warmth !== 'light') return false
  // Style: nothing casual on a date, apart from the coat and shoes.
  if (ctx.occasion === 'date' && slot !== 'outerwear' && slot !== 'shoes' && i.formality < 2) return false
  // Rule 8: no suede/nubuck shoes in rain.
  if (ctx.rain && slot === 'shoes' && /nubuck|suede/.test(sub(i))) return false
  return true
}

export interface Candidates<T extends EngineItem> {
  bySlot: Record<Slot, T[]>
  /** Slots that may be left empty. */
  optional: Record<Slot, boolean>
}

export function candidatesBySlot<T extends EngineItem>(items: readonly T[], ctx: Context): Candidates<T> {
  const locked = new Set(ctx.locked ?? [])
  const occ = OCCASION_INFO[ctx.occasion]
  const cold = ctx.tempHighF < 50
  const bySlot = Object.fromEntries(SLOTS.map((s) => [s, [] as T[]])) as Record<Slot, T[]>
  for (const i of candidatePool(items, ctx)) {
    for (const s of slotsFor(i)) {
      const isLocked = locked.has(i.id)
      if (s === 'jacket' && occ.blazer === 'no' && !isLocked) continue
      const chilly = ctx.tempLowF !== undefined && ctx.tempLowF < 50
      if (s === 'outerwear' && !cold && !ctx.rain && !chilly && !isLocked) continue
      if (itemAllowed(i, s, ctx)) bySlot[s].push(i)
    }
  }
  return {
    bySlot,
    optional: {
      top: false,
      bottom: false,
      shoes: false,
      mid: true,
      jacket: true,
      outerwear: !cold, // rule 7
      belt: occ.min < 3, // belt required for formality-3 occasions
    },
  }
}

// ---------------------------------------------------------------------------
// Combination rules
// ---------------------------------------------------------------------------

export type Partial7<T> = Partial<Record<Slot, T>>

/**
 * Rules over the whole combination (2, 3, 4, 5, 6, 9). Checked as slots are
 * filled, so it must only reject on what is already there: counts only grow,
 * and pair rules wait until both items are present.
 */
function comboAllowed(o: Partial7<EngineItem>): boolean {
  const items = Object.values(o) as EngineItem[]
  // Rule 2: at most one bold pattern.
  if (items.filter(isBold).length > 1) return false
  // Rule 3: at most one accent color.
  if (new Set(items.flatMap(accentsOf)).size > 1) return false
  // Rule 4: belt and shoe leather in the same family (when both have one).
  if (o.belt && o.shoes) {
    const b = leatherFamily(o.belt.color_primary)
    const s = leatherFamily(o.shoes.color_primary)
    if (b && s && b !== s) return false
  }
  // Rule 5: black shoes only with charcoal, grey, navy or black bottoms.
  if (o.shoes && o.bottom && o.shoes.color_primary === 'black' && !DRESSY_BOTTOM_COLORS.has(o.bottom.color_primary)) return false
  // Rule 6: no denim jacket with denim bottom.
  if (o.jacket && o.bottom && (isDenim(o.jacket.color_primary) || sub(o.jacket).includes('denim')) && isDenim(o.bottom.color_primary))
    return false
  // A mid layer goes over a shirt.
  if (o.mid && o.top && o.top.category !== 'shirt') return false
  // Rule 9: a mid under a jacket only if the jacket isn't tight.
  if (o.mid && o.jacket && (o.jacket.fit_notes ?? '').toLowerCase().includes('tight')) return false
  return true
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export function scoreOutfit(o: Partial7<EngineItem>, ctx: Context): ScorePart[] {
  const occ = OCCASION_INFO[ctx.occasion]
  const items = Object.values(o) as EngineItem[]
  const parts: ScorePart[] = []

  const counted = items.filter((i) => i !== o.outerwear)
  const avg = counted.reduce((n, i) => n + i.formality, 0) / counted.length
  const r = Math.round(avg)
  if (r >= occ.min && r <= occ.max) parts.push({ label: 'Right level of dressiness', points: 3 })

  const accents = new Set(items.flatMap(accentsOf)).size
  if (accents === 1) parts.push({ label: 'One accent color', points: 2 })
  else if (accents === 0) parts.push({ label: 'All neutrals', points: 1 })

  if (o.jacket && wantsBlazer(ctx)) parts.push({ label: 'Blazer for the occasion', points: 2 })

  // Style: the outermost upper piece (worn indoors) against the bottom.
  const upper = o.jacket ?? o.mid ?? o.top
  if (upper && o.bottom && Math.abs(toneOf(upper.color_primary) - toneOf(o.bottom.color_primary)) === 2)
    parts.push({ label: 'Light/dark contrast', points: 1 })

  if (SHARP_OCCASIONS.has(ctx.occasion)) {
    const worn = items.filter((i) => LOOKS_WORN.test(i.condition_notes ?? '')).length
    if (worn) parts.push({ label: `${worn} looks worn (see condition notes)`, points: -worn })
  }

  // Rule 8: outerwear preferred in rain.
  if (ctx.rain && o.outerwear) parts.push({ label: 'Coat for the rain', points: 1 })
  if (o.outerwear && o.outerwear.formality >= 3 && occ.min >= 3) parts.push({ label: 'Smart coat for the occasion', points: 1 })

  // Recently worn: only what touches skin (the top) and the layer over it count.
  const ago = (i: EngineItem | undefined) => {
    if (!i?.last_worn_at) return null
    const d = daysBetween(i.last_worn_at, ctx.today)
    return d < 0 ? null : d
  }
  const top = ago(o.top)
  if (top !== null && top <= 2) parts.push({ label: 'Top worn in the last 2 days', points: -2 })
  else if (top !== null && top <= 5) parts.push({ label: 'Top worn 3–5 days ago', points: -1 })
  const mid = ago(o.mid)
  if (mid !== null && mid <= 2) parts.push({ label: 'Layer worn in the last 2 days', points: -1 })

  // Trips: reuse what is already in the bag (a fresh top each day is fine).
  if (ctx.packed?.size) {
    const n = items.filter((i) => i !== o.top && ctx.packed!.has(i.id)).length
    if (n) parts.push({ label: `${n} already packed`, points: n })
  }

  return parts
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

// Fill order for the full enumeration: required slots first, then the ones most
// likely to be pruned.
const FILL_ORDER: Slot[] = ['top', 'bottom', 'shoes', 'belt', 'mid', 'jacket', 'outerwear']
/** Fill order once top and bottom are chosen: the slots that decide the score go first. */
export const REST_SLOTS: Slot[] = ['jacket', 'mid', 'shoes', 'belt', 'outerwear']

/**
 * A locked item that fits only one slot is the only candidate for that slot
 * (and the slot is no longer optional), which keeps searches with locks small.
 * A sweater (top or mid) is left to the final check.
 */
export function applyLocks<T extends EngineItem>(c: Candidates<T>, locked: readonly string[] = []): Candidates<T> {
  if (!locked.length) return c
  const bySlot = { ...c.bySlot }
  const optional = { ...c.optional }
  for (const id of locked) {
    const slots = SLOTS.filter((s) => c.bySlot[s].some((i) => i.id === id))
    if (slots.length !== 1) continue
    const s = slots[0]
    bySlot[s] = c.bySlot[s].filter((i) => i.id === id)
    optional[s] = false
  }
  return { bySlot, optional }
}

/**
 * Depth-first search over `order`, starting from the slots already in `cur`
 * (their ids in `used`), checking the combination rules as slots are filled.
 * `visit` gets each complete outfit and returns true to stop the search;
 * `prune(cur, k)` may skip everything below depth k. Returns true if stopped.
 */
export function searchOutfits<T extends EngineItem>(
  c: Candidates<T>,
  order: readonly Slot[],
  cur: Partial7<T>,
  used: Set<string>,
  locked: readonly string[],
  visit: (slots: Partial7<T>) => boolean | void,
  prune?: (cur: Partial7<T>, k: number) => boolean,
): boolean {
  const go = (k: number): boolean => {
    if (prune?.(cur, k)) return false
    if (k === order.length) {
      if (locked.some((id) => !used.has(id))) return false
      // Style: a blazer brings a belt.
      if (cur.jacket && !cur.belt && c.bySlot.belt.length) return false
      return visit({ ...cur }) === true
    }
    const slot = order[k]
    if (c.optional[slot] && go(k + 1)) return true
    for (const i of c.bySlot[slot]) {
      if (used.has(i.id)) continue // a sweater can't be both top and mid
      cur[slot] = i
      used.add(i.id)
      const stop = comboAllowed(cur) && go(k + 1)
      used.delete(i.id)
      delete cur[slot]
      if (stop) return true
    }
    return false
  }
  return go(0)
}

/** Top + bottom pairs that pass the combination rules (an outfit may still be impossible). */
export function basePairs<T extends EngineItem>(c: Candidates<T>): { top: T; bottom: T }[] {
  const out: { top: T; bottom: T }[] = []
  for (const top of c.bySlot.top)
    for (const bottom of c.bySlot.bottom) if (top.id !== bottom.id && comboAllowed({ top, bottom })) out.push({ top, bottom })
  return out
}

export { comboAllowed }

function toOutfit<T extends EngineItem>(slots: Partial7<T>, ctx: Context): Outfit<T> {
  const its = SLOTS.flatMap((s) => (slots[s] ? [slots[s]] : []))
  const parts = scoreOutfit(slots, ctx)
  return {
    slots,
    items: its,
    key: its
      .map((i) => i.id)
      .sort()
      .join('+'),
    score: parts.reduce((n, p) => n + p.points, 0),
    parts,
  }
}

/** Every outfit that passes the hard rules (and includes all locked items), unsorted. Grows fast with the closet: for tests and small sets. */
export function validOutfits<T extends EngineItem>(items: readonly T[], ctx: Context): Outfit<T>[] {
  const locked = ctx.locked ?? []
  const c = applyLocks(candidatesBySlot(items, ctx), locked)
  const out: Outfit<T>[] = []
  searchOutfits(c, FILL_ORDER, {}, new Set(), locked, (slots) => {
    out.push(toOutfit(slots, ctx))
  })
  return out
}

const byRank = (a: Outfit, b: Outfit) => b.score - a.score || a.items.length - b.items.length || a.key.localeCompare(b.key)

/**
 * The most a partial outfit can still score, while slots `order[k..]` are open:
 * the bonuses not yet settled at their maximum, the penalties already earned
 * (more items can only add penalties).
 */
function upperBound(cur: Partial7<EngineItem>, order: readonly Slot[], k: number, c: Candidates<EngineItem>, ctx: Context): number {
  const done = (s: Slot) => {
    const at = order.indexOf(s)
    return at < 0 || at < k
  }
  let b = 3 + 2 // dressiness, accent color
  if (wantsBlazer(ctx)) b += done('jacket') ? (cur.jacket ? 2 : 0) : c.bySlot.jacket.length ? 2 : 0
  if (done('jacket') && (cur.jacket || done('mid'))) {
    const upper = cur.jacket ?? cur.mid ?? cur.top
    if (upper && cur.bottom && Math.abs(toneOf(upper.color_primary) - toneOf(cur.bottom.color_primary)) === 2) b += 1
  } else b += 1
  if (ctx.rain) b += done('outerwear') ? (cur.outerwear ? 1 : 0) : c.bySlot.outerwear.length ? 1 : 0
  if (OCCASION_INFO[ctx.occasion].min >= 3)
    b += done('outerwear') ? (cur.outerwear && cur.outerwear.formality >= 3 ? 1 : 0) : c.bySlot.outerwear.some((i) => i.formality >= 3) ? 1 : 0
  for (const p of scoreOutfit(cur, ctx)) if (p.points < 0 || p.label.endsWith('already packed')) b += p.points
  // Trips: each open slot may still add a packed item.
  if (ctx.packed?.size) for (const s of order.slice(k)) if (c.bySlot[s].some((i) => ctx.packed!.has(i.id))) b += 1
  return b
}

/**
 * The best `keep` outfits that build on `cur` (top and bottom, maybe more),
 * filling the open REST_SLOTS; branch and bound, best first.
 */
export function bestCompletions<T extends EngineItem>(c: Candidates<T>, ctx: Context, cur: Partial7<T>, keep = 1): Outfit<T>[] {
  const order = REST_SLOTS.filter((s) => !cur[s])
  const best: Outfit<T>[] = []
  const used = new Set(Object.values(cur).map((i) => i!.id))
  searchOutfits(
    c,
    order,
    { ...cur },
    used,
    ctx.locked ?? [],
    (slots) => {
      const o = toOutfit(slots, ctx)
      const at = best.findIndex((b) => byRank(o, b) < 0)
      best.splice(at < 0 ? best.length : at, 0, o)
      if (best.length > keep) best.pop()
    },
    (p, k) => best.length >= keep && upperBound(p, order, k, c as Candidates<EngineItem>, ctx) <= best[best.length - 1].score,
  )
  return best
}

/**
 * Valid outfits, best first; ties go to the simpler outfit (fewer items), then a
 * stable order. Works one top + bottom pair at a time and keeps only the best
 * few outfits per pair (branch and bound), so it stays fast on a big closet:
 * the three suggestions differ in top or bottom anyway, and shuffle moves on to
 * other pairs. With one pair (top and bottom locked) it keeps more per pair.
 */
export function rankOutfits<T extends EngineItem>(items: readonly T[], ctx: Context, perPair?: number): Outfit<T>[] {
  const locked = ctx.locked ?? []
  const c = applyLocks(candidatesBySlot(items, ctx), locked)
  const pairs = basePairs(c)
  const keep = perPair ?? Math.max(3, Math.ceil(60 / Math.max(1, pairs.length)))
  const out: Outfit<T>[] = []
  for (const { top, bottom } of pairs) out.push(...bestCompletions(c, ctx, { top, bottom }, keep))
  return out.sort(byRank)
}

/**
 * Walks a ranked list and keeps outfits that share at most 2 items with each one
 * already kept, and differ from each in top or bottom. Locked items don't count
 * as shared (every outfit has them), and a locked top or bottom isn't compared.
 */
export function pickDistinct<T extends EngineItem>(
  ranked: readonly Outfit<T>[],
  n = 3,
  skip: ReadonlySet<string> = new Set(),
  locked: readonly string[] = [],
): Outfit<T>[] {
  const lock = new Set(locked)
  const shared = (a: Outfit<T>, b: Outfit<T>) => {
    const ids = new Set(a.items.map((i) => i.id))
    return b.items.filter((i) => ids.has(i.id) && !lock.has(i.id)).length
  }
  const free = (['top', 'bottom'] as const).filter((s) => {
    const i = ranked[0]?.slots[s]
    return !(i && lock.has(i.id))
  })
  const sameBase = (a: Outfit<T>, b: Outfit<T>) => free.length > 0 && free.every((s) => a.slots[s] === b.slots[s])

  const picked: Outfit<T>[] = []
  for (const o of ranked) {
    if (picked.length >= n) break
    if (skip.has(o.key)) continue
    if (picked.every((p) => shared(p, o) <= 2 && !sameBase(p, o))) picked.push(o)
  }
  return picked
}

/** The spec's entry point: the top 3 distinct outfits for this context. */
export function suggest<T extends EngineItem>(items: readonly T[], ctx: Context): Outfit<T>[] {
  return pickDistinct(rankOutfits(items, ctx), 3, new Set(), ctx.locked)
}

/** When there are no outfits: which required slots have nothing left after the per-item rules. */
export function emptyRequiredSlots(items: readonly EngineItem[], ctx: Context): Slot[] {
  const { bySlot, optional } = candidatesBySlot(items, ctx)
  return SLOTS.filter((s) => !optional[s] && bySlot[s].length === 0)
}

/** Locked items that these settings rule out on their own (wrong level, laundry, suede in rain…). */
export function blockedLocks<T extends EngineItem>(items: readonly T[], ctx: Context): T[] {
  const { bySlot } = candidatesBySlot(items, ctx)
  const usable = new Set(Object.values(bySlot).flatMap((xs) => xs.map((i) => i.id)))
  return (ctx.locked ?? []).flatMap((id) => {
    const i = items.find((x) => x.id === id)
    return i && !usable.has(id) ? [i] : []
  })
}
