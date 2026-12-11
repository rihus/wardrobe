// Trips: days with occasion and weather → one outfit per day, reusing what is
// already packed, then a packing list split into "wear on the way" and "bag".
//
// Decisions (style calls Claude was asked to make):
// - A multi-day conference prefers a blazer on its first day only: a day is a
//   "first day" when it is a conference day and the day before wasn't.
// - Reuse: every item already packed for an earlier day, apart from the top,
//   earns +1 (engine `packed`), so bottoms, shoes, belts and jackets repeat and
//   each day still gets a fresh top when there are enough. Recently-worn rules
//   still apply within the trip (a top worn 2 days ago costs points).
// - New days default to "travel" for the first and last day and "casual" in
//   between; "Set the days in between" changes them all at once.
// - Wear on the way: the first day's outfit, with the heaviest packed shoes, the
//   bulkiest packed jacket and the warmest packed coat swapped in when they still
//   pass the outfit rules (the spec: bulky things are worn, not packed).

import {
  OCCASIONS,
  SLOTS,
  candidatesBySlot,
  comboAllowed,
  pickDistinct,
  rankOutfits,
  slotsFor,
  type EngineItem,
  type Occasion,
  type Partial7,
  type Slot,
} from './engine'
import { supabase } from './supabase'

export interface TripDay {
  date: string // YYYY-MM-DD
  occasion: Occasion
  temp_low_f: number
  temp_high_f: number
  rain: boolean
  /** City the weather was looked up for. */
  place?: string | null
  /** Where the temperatures came from, when looked up. */
  weather_source?: 'forecast' | 'last year' | null
  /** The planned outfit. */
  item_ids?: string[]
}

export interface Trip {
  id: string
  name: string
  start_date: string
  end_date: string
  days: TripDay[]
  notes: string | null
  created_at?: string
}

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

const p2 = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`

/** Every date from start to end (inclusive), at most 60. */
export function datesBetween(start: string, end: string): string[] {
  const out: string[] = []
  const d = new Date(`${start}T00:00:00Z`)
  const last = Date.parse(`${end}T00:00:00Z`)
  while (d.getTime() <= last && out.length < 60) {
    out.push(iso(d))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

/** Days for the new date range, keeping what was set for dates that remain. */
export function makeDays(start: string, end: string, prev: readonly TripDay[] = [], weather = { temp_high_f: 60, temp_low_f: 45 }): TripDay[] {
  const dates = datesBetween(start, end)
  const old = new Map(prev.map((d) => [d.date, d]))
  const place = prev.find((d) => d.place)?.place ?? null
  return dates.map((date, n) => {
    const kept = old.get(date)
    if (kept) return kept
    const edge = n === 0 || n === dates.length - 1
    return { date, occasion: edge ? 'travel' : 'casual', ...weather, rain: false, place }
  })
}

/** A conference day whose day before wasn't one (so the blazer is preferred). */
export const isFirstDay = (days: readonly TripDay[], n: number) => days[n].occasion !== 'conference' || n === 0 || days[n - 1].occasion !== 'conference'

export const isOccasion = (v: unknown): v is Occasion => OCCASIONS.includes(v as Occasion)

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

export interface DayPlan<T extends EngineItem> {
  items: T[]
  slots: Partial7<T>
  score: number
}

/**
 * One outfit per day, in date order, preferring items already packed.
 * `skip[n]` holds outfit keys not wanted on day n ("other option").
 * Returns null for a day nothing fits.
 */
export function planTrip<T extends EngineItem>(items: readonly T[], days: readonly TripDay[], skip: readonly (ReadonlySet<string> | undefined)[] = []): (DayPlan<T> | null)[] {
  const packed = new Set<string>()
  const lastWorn = new Map<string, string>()
  return days.map((day, n) => {
    // Past wear doesn't matter on a trip; wear within the trip does.
    const sim = items.map((i) => ({ ...i, last_worn_at: lastWorn.get(i.id) ?? null }))
    const ctx = {
      occasion: day.occasion,
      tempHighF: day.temp_high_f,
      tempLowF: day.temp_low_f,
      rain: day.rain,
      firstDay: isFirstDay(days, n),
      today: day.date,
      packed,
    }
    const [o] = pickDistinct(rankOutfits(sim, ctx), 1, skip[n] ?? new Set())
    if (!o) return null
    const byId = new Map(items.map((i) => [i.id, i]))
    const real = o.items.map((i) => byId.get(i.id)!)
    const slots = Object.fromEntries(Object.entries(o.slots).map(([s, i]) => [s, byId.get(i!.id)!])) as Partial7<T>
    for (const i of real) {
      packed.add(i.id)
      lastWorn.set(i.id, day.date)
    }
    return { items: real, slots, score: o.score }
  })
}

/** Rebuilds the slots of a saved outfit (item ids) for the packing list. */
export function slotsOf<T extends EngineItem>(items: readonly T[], ids: readonly string[]): Partial7<T> {
  const slots: Partial7<T> = {}
  const chosen = ids.map((id) => items.find((i) => i.id === id)).filter((i): i is T => !!i)
  // Shirts first, so a sweater with a shirt goes to the mid slot.
  for (const i of [...chosen].sort((a, b) => Number(b.category === 'shirt') - Number(a.category === 'shirt'))) {
    const s = slotsFor(i).find((x) => !slots[x])
    if (s) slots[s] = i
  }
  return slots
}

// ---------------------------------------------------------------------------
// Packing list
// ---------------------------------------------------------------------------

const WARMTH_RANK = { light: 0, mid: 1, warm: 2 } as const
const SHOE_WEIGHT: [RegExp, number][] = [
  [/boot/, 5],
  [/chukka/, 4],
  [/derby|oxford|brogue|wingtip|cap-toe/, 3],
  [/loafer|monk/, 2],
  [/sneaker|slip-on|trainer/, 1],
]
const shoeWeight = (i: EngineItem) => {
  const s = `${i.subcategory ?? ''} ${i.name}`.toLowerCase()
  return SHOE_WEIGHT.find(([re]) => re.test(s))?.[1] ?? 2
}
/** Heavier/bulkier first. */
const bulk: Partial<Record<Slot, (a: EngineItem, b: EngineItem) => number>> = {
  shoes: (a, b) => shoeWeight(b) - shoeWeight(a),
  jacket: (a, b) => WARMTH_RANK[b.warmth] - WARMTH_RANK[a.warmth] || b.formality - a.formality,
  outerwear: (a, b) => WARMTH_RANK[b.warmth] - WARMTH_RANK[a.warmth],
}

export interface PackingList<T extends EngineItem> {
  wear: T[]
  bag: T[]
}

export function packingList<T extends EngineItem>(items: readonly T[], plans: readonly (readonly string[] | undefined)[]): PackingList<T> {
  const byId = new Map(items.map((i) => [i.id, i]))
  const all = [...new Set(plans.flatMap((p) => p ?? []))].map((id) => byId.get(id)).filter((i): i is T => !!i)
  const first = plans.find((p) => p?.length)
  const wearSlots: Partial7<T> = first ? slotsOf(all, first) : {}
  // Bulky things are worn: heaviest shoes, bulkiest jacket, warmest coat, if they still go with the outfit.
  for (const s of ['shoes', 'jacket', 'outerwear'] as const) {
    const options = all.filter((i) => slotsFor(i).includes(s)).sort(bulk[s])
    for (const i of options) {
      if (wearSlots[s] === i) break
      const trial = { ...wearSlots, [s]: i }
      if (Object.values(trial).filter((x) => x === i).length === 1 && comboAllowed(trial)) {
        wearSlots[s] = i
        break
      }
    }
  }
  const wear = SLOTS.flatMap((s) => (wearSlots[s] ? [wearSlots[s]] : []))
  const worn = new Set(wear.map((i) => i.id))
  const order = (i: EngineItem) => SLOTS.indexOf(slotsFor(i)[0])
  return { wear, bag: all.filter((i) => !worn.has(i.id)).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)) }
}

/** Items that could fill a slot on that day at all (for "nothing fits" hints). */
export function emptySlotsOn(items: readonly EngineItem[], day: TripDay): Slot[] {
  const c = candidatesBySlot(items, { occasion: day.occasion, tempHighF: day.temp_high_f, tempLowF: day.temp_low_f, rain: day.rain, today: day.date })
  return SLOTS.filter((s) => !c.optional[s] && !c.bySlot[s].length)
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

const COLS = 'id, name, start_date, end_date, days, notes, created_at'

export async function loadTrips(): Promise<Trip[]> {
  const { data, error } = await supabase.from('wardrobe_trips').select(COLS).order('start_date', { ascending: false })
  if (error) throw new Error(error.message)
  return data as Trip[]
}

export async function saveTrip(t: Omit<Trip, 'id' | 'created_at'> & { id?: string }): Promise<Trip> {
  const row = { name: t.name, start_date: t.start_date, end_date: t.end_date, days: t.days, notes: t.notes }
  const q = t.id ? supabase.from('wardrobe_trips').update(row).eq('id', t.id) : supabase.from('wardrobe_trips').insert(row)
  const { data, error } = await q.select(COLS).single()
  if (error) throw new Error(error.message)
  return data as Trip
}

export async function deleteTrip(id: string): Promise<void> {
  const { error } = await supabase.from('wardrobe_trips').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
