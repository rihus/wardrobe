import { describe, expect, it } from 'vitest'
import seedFile from '../../seed_items.json'
import {
  blockedLocks,
  candidatesBySlot,
  emptyRequiredSlots,
  pickDistinct,
  rankOutfits,
  suggest,
  validOutfits,
  type Context,
  type EngineItem,
  type Outfit,
} from './engine'
import { parseItemInput } from './types'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

let n = 0
const mk = (p: Partial<EngineItem> & Pick<EngineItem, 'category'>): EngineItem => ({
  id: p.name ?? `item-${++n}`,
  name: p.name ?? `item-${n}`,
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

const shirt = mk({ name: 'white shirt', category: 'shirt', color_primary: 'white', warmth: 'light' })
const pants = mk({ name: 'grey pants', category: 'bottom', color_primary: 'grey' })
const brownShoes = mk({ name: 'brown derby', category: 'shoes', color_primary: 'brown' })
const brownBelt = mk({ name: 'brown belt', category: 'belt', color_primary: 'brown' })
/** A minimal valid conference outfit at 60°F, no rain. */
const BASE = [shirt, pants, brownShoes, brownBelt]

const ctx = (p: Partial<Context> = {}): Context => ({ occasion: 'conference', tempHighF: 60, rain: false, today: '2026-12-10', ...p })
const names = (o: Outfit) => o.items.map((i) => i.name).sort()
const allNames = (os: Outfit[]) => new Set(os.flatMap((o) => o.items.map((i) => i.name)))

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

describe('outfit shape', () => {
  it('builds top + bottom + shoes (+ belt when required)', () => {
    const os = validOutfits(BASE, ctx())
    expect(os.map(names)).toEqual([['brown belt', 'brown derby', 'grey pants', 'white shirt']])
  })

  it('needs every required slot', () => {
    expect(validOutfits([shirt, pants, brownBelt], ctx())).toEqual([])
    expect(emptyRequiredSlots([shirt, pants, brownBelt], ctx())).toEqual(['shoes'])
  })

  it('requires a belt for formality-3 occasions, optional otherwise', () => {
    expect(validOutfits([shirt, pants, brownShoes], ctx())).toEqual([])
    const office = validOutfits(BASE, ctx({ occasion: 'office' }))
    expect(office.map((o) => o.items.length).sort()).toEqual([3, 4])
  })

  it('uses only keep/undecided items that are not in the laundry', () => {
    const others = [
      mk({ name: 'tailor shirt', category: 'shirt', status: 'tailor' }),
      mk({ name: 'donate shirt', category: 'shirt', status: 'donate' }),
      mk({ name: 'wishlist shirt', category: 'shirt', status: 'wishlist' }),
      mk({ name: 'dirty shirt', category: 'shirt', in_laundry: true }),
      mk({ name: 'maybe shirt', category: 'shirt', color_primary: 'light grey', status: 'undecided' }),
    ]
    const used = allNames(validOutfits([...BASE, ...others], ctx()))
    expect(used.has('maybe shirt')).toBe(true)
    for (const x of ['tailor shirt', 'donate shirt', 'wishlist shirt', 'dirty shirt']) expect(used.has(x)).toBe(false)
  })

  it('uses wishlist items in what-if mode', () => {
    const wish = mk({ name: 'wishlist shirt', category: 'shirt', color_primary: 'light blue', status: 'wishlist' })
    expect(allNames(validOutfits([...BASE, wish], ctx({ includeWishlist: true }))).has('wishlist shirt')).toBe(true)
  })

  it('a sweater can be the top alone or a layer over a shirt; a vest only over a shirt', () => {
    const sweater = mk({ name: 'sweater', category: 'knit', subcategory: 'sweater', color_primary: 'charcoal' })
    const vest = mk({ name: 'vest', category: 'knit', subcategory: 'sweater vest', color_primary: 'navy' })
    const os = validOutfits([...BASE, sweater, vest], ctx())
    expect(os.some((o) => o.slots.top?.name === 'sweater' && !o.slots.mid)).toBe(true)
    expect(os.some((o) => o.slots.top?.name === 'white shirt' && o.slots.mid?.name === 'sweater')).toBe(true)
    expect(os.some((o) => o.slots.top?.name === 'vest')).toBe(false)
    // nothing goes over a sweater top
    expect(os.some((o) => o.slots.top?.name === 'sweater' && o.slots.mid)).toBe(false)
  })

  it('fleeces are mid layers, allowed at the office but not at a conference or on a date', () => {
    const fleece = mk({ name: 'fleece', category: 'layer', color_primary: 'black', formality: 1 })
    expect(allNames(validOutfits([...BASE, fleece], ctx({ occasion: 'office' }))).has('fleece')).toBe(true)
    expect(allNames(validOutfits([...BASE, fleece], ctx())).has('fleece')).toBe(false)
    expect(allNames(validOutfits([...BASE, fleece], ctx({ occasion: 'date' }))).has('fleece')).toBe(false)
  })

  it('a date leaves out casual pieces, apart from the coat and shoes', () => {
    const tee = mk({ name: 'tee', category: 'shirt', color_primary: 'white', formality: 1 })
    const puffer = mk({ name: 'puffer', category: 'outerwear', color_primary: 'olive', formality: 1 })
    const sneaker = mk({ name: 'sneaker', category: 'shoes', color_primary: 'white', formality: 1 })
    const used = allNames(validOutfits([...BASE, tee, puffer, sneaker], ctx({ occasion: 'date', tempHighF: 40 })))
    expect(used.has('tee')).toBe(false)
    expect(used.has('puffer')).toBe(true)
    expect(used.has('sneaker')).toBe(true)
  })

  it('a blazer brings a belt when there is one', () => {
    const blazer = mk({ name: 'blazer', category: 'jacket', color_primary: 'navy' })
    const os = validOutfits([...BASE, blazer], ctx({ occasion: 'office' }))
    expect(os.filter((o) => o.slots.jacket).every((o) => o.slots.belt)).toBe(true)
    expect(validOutfits([shirt, pants, brownShoes, blazer], ctx({ occasion: 'office' })).some((o) => o.slots.jacket)).toBe(true)
  })

  it('every outfit includes the locked items', () => {
    const blue = mk({ name: 'blue shirt', category: 'shirt', color_primary: 'light blue' })
    const os = validOutfits([...BASE, blue], ctx({ locked: ['blue shirt'] }))
    expect(os.length).toBeGreaterThan(0)
    expect(os.every((o) => o.slots.top?.name === 'blue shirt')).toBe(true)
  })

  it('leaves blazers out for casual unless locked', () => {
    const blazer = mk({ name: 'blazer', category: 'jacket', color_primary: 'navy', formality: 3 })
    const jeans = mk({ name: 'jeans', category: 'bottom', color_primary: 'denim dark', formality: 2 })
    const items = [shirt, jeans, brownShoes, blazer]
    expect(allNames(validOutfits(items, ctx({ occasion: 'casual' }))).has('blazer')).toBe(false)
    expect(validOutfits(items, ctx({ occasion: 'casual', locked: ['blazer'] })).length).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// Hard rules
// ---------------------------------------------------------------------------

describe('rule 1: formality within ±1 of the occasion', () => {
  it('drops items too casual or too formal', () => {
    const tee = mk({ name: 'tee', category: 'shirt', formality: 1 })
    expect(allNames(validOutfits([...BASE, tee], ctx())).has('tee')).toBe(false)
    const tux = mk({ name: 'tux shirt', category: 'shirt', formality: 4 })
    expect(allNames(validOutfits([...BASE, tux], ctx({ occasion: 'casual' }))).has('tux shirt')).toBe(false)
  })

  it('uses the whole range for ranged occasions (dinner 3–4 allows 2–4)', () => {
    const smart = mk({ name: 'smart shirt', category: 'shirt', formality: 2, color_primary: 'light grey' })
    expect(allNames(validOutfits([...BASE, smart], ctx({ occasion: 'dinner' }))).has('smart shirt')).toBe(true)
  })

  it('exempts outerwear (it comes off on arrival)', () => {
    const puffer = mk({ name: 'puffer', category: 'outerwear', color_primary: 'olive', formality: 1, warmth: 'warm' })
    const os = validOutfits([...BASE, puffer], ctx({ tempHighF: 40 }))
    expect(os.length).toBeGreaterThan(0)
    // and the puffer doesn't drag down the formality average
    expect(os[0].parts.some((p) => p.label === 'Right level of dressiness')).toBe(true)
  })
})

describe('rule 2: at most one bold pattern', () => {
  it('rejects check + stripe, allows micro and texture alongside', () => {
    const check = mk({ name: 'check shirt', category: 'shirt', pattern: 'check', color_primary: 'white' })
    const stripe = mk({ name: 'stripe sweater', category: 'knit', subcategory: 'sweater vest', pattern: 'stripe', color_primary: 'navy' })
    const os = validOutfits([check, pants, brownShoes, brownBelt, stripe], ctx())
    expect(os.some((o) => o.slots.mid)).toBe(false)

    const micro = mk({ name: 'micro shirt', category: 'shirt', pattern: 'micro', color_primary: 'white' })
    const texture = mk({ name: 'texture vest', category: 'knit', subcategory: 'sweater vest', pattern: 'texture', color_primary: 'navy' })
    const ok = validOutfits([micro, pants, brownShoes, brownBelt, texture, stripe], ctx())
    expect(ok.some((o) => o.slots.mid?.name === 'texture vest')).toBe(true)
    expect(ok.some((o) => o.slots.mid?.name === 'stripe sweater')).toBe(true)
  })
})

describe('rule 3: at most one accent color', () => {
  it('counts secondary colors (navy vest with orange trim + pink shirt is rejected)', () => {
    const pink = mk({ name: 'pink shirt', category: 'shirt', color_primary: 'pink', color_secondary: 'white' })
    const vest = mk({ name: 'vest', category: 'knit', subcategory: 'sweater vest', color_primary: 'navy', color_secondary: 'orange' })
    const os = validOutfits([pink, pants, brownShoes, brownBelt, vest], ctx())
    expect(os.length).toBe(1)
    expect(os[0].slots.mid).toBeUndefined()
  })

  it('the same accent twice counts once', () => {
    const a = mk({ name: 'orange-trim vest', category: 'knit', subcategory: 'sweater vest', color_primary: 'navy', color_secondary: 'orange' })
    const b = mk({ name: 'orange shirt', category: 'shirt', color_primary: 'orange' })
    expect(validOutfits([b, pants, brownShoes, brownBelt, a], ctx()).some((o) => o.slots.mid)).toBe(true)
  })
})

describe('rule 4: belt matches shoe leather', () => {
  const blackBelt = mk({ name: 'black belt', category: 'belt', color_primary: 'black' })
  const cognac = mk({ name: 'cognac derby', category: 'shoes', color_primary: 'cognac' })
  const blackShoes = mk({ name: 'black oxford', category: 'shoes', color_primary: 'black', formality: 4 })

  it('brown family with brown belt, black with black', () => {
    const os = validOutfits([shirt, pants, cognac, blackShoes, brownBelt, blackBelt], ctx())
    const pairs = os.map((o) => `${o.slots.shoes?.name}/${o.slots.belt?.name}`).sort()
    expect(pairs).toEqual(['black oxford/black belt', 'cognac derby/brown belt'])
  })

  it('shoes outside both families take any belt, or none', () => {
    const sneaker = mk({ name: 'white sneaker', category: 'shoes', color_primary: 'white', formality: 2 })
    const os = validOutfits([shirt, pants, sneaker, brownBelt, blackBelt], ctx({ occasion: 'office' }))
    expect(os.map((o) => o.slots.belt?.name ?? 'none').sort()).toEqual(['black belt', 'brown belt', 'none'])
  })
})

describe('rule 5: black shoes', () => {
  const blackShoes = mk({ name: 'black oxford', category: 'shoes', color_primary: 'black', formality: 4 })
  const blackBelt = mk({ name: 'black belt', category: 'belt', color_primary: 'black' })

  it('only with charcoal, grey, navy or black bottoms', () => {
    const cream = mk({ name: 'cream chinos', category: 'bottom', color_primary: 'cream' })
    const os = validOutfits([shirt, pants, cream, blackShoes, blackBelt], ctx())
    expect(os.map((o) => o.slots.bottom?.name)).toEqual(['grey pants'])
  })

  it('only for formality-3 occasions', () => {
    expect(validOutfits([shirt, pants, blackShoes, blackBelt], ctx({ occasion: 'office' }))).toEqual([])
    expect(validOutfits([shirt, pants, blackShoes, blackBelt], ctx({ occasion: 'dinner' })).length).toBe(1)
  })
})

describe('rule 6: no denim on denim', () => {
  it('rejects a denim jacket with jeans', () => {
    const dj = mk({ name: 'denim jacket', category: 'jacket', subcategory: 'denim jacket', color_primary: 'denim mid', formality: 2 })
    const jeans = mk({ name: 'jeans', category: 'bottom', color_primary: 'denim dark', formality: 2 })
    const os = validOutfits([shirt, jeans, pants, brownShoes, dj], ctx({ occasion: 'office' }))
    expect(os.some((o) => o.slots.jacket && o.slots.bottom?.name === 'jeans')).toBe(false)
    expect(os.some((o) => o.slots.jacket && o.slots.bottom?.name === 'grey pants')).toBe(true)
  })
})

describe('rule 7: weather', () => {
  const puffer = mk({ name: 'puffer', category: 'outerwear', color_primary: 'olive', formality: 1, warmth: 'warm' })

  it('below 50°F an outerwear item is required', () => {
    expect(validOutfits(BASE, ctx({ tempHighF: 45 }))).toEqual([])
    expect(validOutfits([...BASE, puffer], ctx({ tempHighF: 45 })).every((o) => o.slots.outerwear)).toBe(true)
  })

  it('on a mild dry day no coat is suggested', () => {
    expect(validOutfits([...BASE, puffer], ctx({ tempHighF: 60 })).some((o) => o.slots.outerwear)).toBe(false)
  })

  it('a cold morning (low below 50°F) makes a coat optional', () => {
    const os = validOutfits([...BASE, puffer], ctx({ tempHighF: 60, tempLowF: 42 }))
    expect(os.some((o) => o.slots.outerwear)).toBe(true)
    expect(os.some((o) => !o.slots.outerwear)).toBe(true)
  })

  it('above 70°F only light knits and layers', () => {
    const merino = mk({ name: 'merino sweater', category: 'knit', subcategory: 'sweater', warmth: 'mid', color_primary: 'charcoal' })
    const linen = mk({ name: 'linen knit', category: 'knit', subcategory: 'sweater', warmth: 'light', color_primary: 'cream' })
    const used = allNames(validOutfits([...BASE, merino, linen], ctx({ tempHighF: 75 })))
    expect(used.has('merino sweater')).toBe(false)
    expect(used.has('linen knit')).toBe(true)
  })

  it('above 70°F warm knits are out', () => {
    const chunky = mk({ name: 'chunky sweater', category: 'knit', subcategory: 'sweater', warmth: 'warm', color_primary: 'charcoal' })
    expect(allNames(validOutfits([...BASE, chunky], ctx({ tempHighF: 75 }))).has('chunky sweater')).toBe(false)
    expect(allNames(validOutfits([...BASE, chunky], ctx({ tempHighF: 65 }))).has('chunky sweater')).toBe(true)
  })
})

describe('rule 8: rain', () => {
  it('drops suede and nubuck shoes', () => {
    const nubuck = mk({ name: 'nubuck', category: 'shoes', subcategory: 'nubuck derby', color_primary: 'grey' })
    expect(allNames(validOutfits([...BASE, nubuck], ctx({ rain: true }))).has('nubuck')).toBe(false)
    expect(allNames(validOutfits([...BASE, nubuck], ctx())).has('nubuck')).toBe(true)
    expect(blockedLocks([...BASE, nubuck], ctx({ rain: true, locked: ['nubuck'] })).map((i) => i.name)).toEqual(['nubuck'])
  })

  it('prefers a coat', () => {
    const shell = mk({ name: 'raincoat', category: 'outerwear', color_primary: 'navy', formality: 2 })
    const [best] = rankOutfits([...BASE, shell], ctx({ rain: true }))
    expect(best.slots.outerwear?.name).toBe('raincoat')
  })
})

describe('rule 9: no mid layer under a tight jacket', () => {
  it('rejects the combination only when the jacket is tight', () => {
    const vest = mk({ name: 'vest', category: 'knit', subcategory: 'sweater vest', color_primary: 'navy' })
    const tight = mk({ name: 'tight blazer', category: 'jacket', color_primary: 'charcoal', fit_notes: 'Tight across back' })
    const fine = mk({ name: 'easy blazer', category: 'jacket', color_primary: 'charcoal', fit_notes: 'Fits well' })
    const os = validOutfits([...BASE, vest, tight, fine], ctx())
    expect(os.some((o) => o.slots.mid && o.slots.jacket?.name === 'tight blazer')).toBe(false)
    expect(os.some((o) => o.slots.mid && o.slots.jacket?.name === 'easy blazer')).toBe(true)
    expect(os.some((o) => !o.slots.mid && o.slots.jacket?.name === 'tight blazer')).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// Scoring and picking
// ---------------------------------------------------------------------------

describe('scoring', () => {
  const pts = (o: Outfit, label: string) => o.parts.find((p) => p.label.includes(label))?.points ?? 0

  it('one accent beats all neutrals', () => {
    const pink = mk({ name: 'pink shirt', category: 'shirt', color_primary: 'pink' })
    const [best] = rankOutfits([...BASE, pink], ctx())
    expect(best.slots.top?.name).toBe('pink shirt')
    expect(pts(best, 'accent')).toBe(2)
  })

  it('blazer bonus: dinner always, conference only on the first day, date never (optional)', () => {
    const blazer = mk({ name: 'blazer', category: 'jacket', color_primary: 'navy' })
    const top = (c: Context) => rankOutfits([...BASE, blazer], c)[0]
    expect(top(ctx({ occasion: 'dinner' })).slots.jacket).toBeDefined()
    expect(top(ctx({ occasion: 'date' })).slots.jacket).toBeUndefined()
    expect(validOutfits([...BASE, blazer], ctx({ occasion: 'date' })).some((o) => o.slots.jacket)).toBe(true)
    expect(top(ctx({ firstDay: true })).slots.jacket).toBeDefined()
    expect(top(ctx({ firstDay: false })).slots.jacket).toBeUndefined()
  })

  it('a recently worn top costs points', () => {
    const worn = mk({ name: 'worn shirt', category: 'shirt', color_primary: 'light grey', last_worn_at: '2026-12-09' })
    const four = mk({ name: 'four-days shirt', category: 'shirt', color_primary: 'light grey', last_worn_at: '2026-12-06' })
    const old = mk({ name: 'old shirt', category: 'shirt', color_primary: 'light grey', last_worn_at: '2026-11-20' })
    const os = rankOutfits([...BASE, worn, four, old], ctx())
    const by = (name: string) => os.find((o) => o.slots.top?.name === name)!
    expect(by('white shirt').score - by('worn shirt').score).toBe(2)
    expect(by('white shirt').score - by('four-days shirt').score).toBe(1)
    expect(by('white shirt').score - by('old shirt').score).toBe(0) // no 60-day cycle
  })

  it('pants, shoes and belts can be re-worn without losing points; a layer only the next day or two', () => {
    const yesterday = '2026-12-09'
    const items = [shirt, { ...pants, last_worn_at: yesterday }, { ...brownShoes, last_worn_at: yesterday }, { ...brownBelt, last_worn_at: yesterday }]
    const [o] = rankOutfits(items, ctx())
    expect(o.parts.some((p) => p.points < 0)).toBe(false)
    const vest = mk({ name: 'vest', category: 'knit', subcategory: 'sweater vest', color_primary: 'grey', last_worn_at: yesterday })
    const withVest = rankOutfits([...BASE, vest], ctx({ locked: ['vest'] }))[0]
    expect(withVest.parts.find((p) => p.label.startsWith('Layer worn'))?.points).toBe(-1)
  })

  it('does not reward extra items for their own sake', () => {
    const vest = mk({ name: 'vest', category: 'knit', subcategory: 'sweater vest', color_primary: 'grey' })
    const [best] = rankOutfits([...BASE, vest], ctx())
    expect(best.slots.mid).toBeUndefined()
  })

  it('light/dark contrast between the upper half and the bottom earns a point', () => {
    const navy = mk({ name: 'navy pants', category: 'bottom', color_primary: 'navy' })
    const os = rankOutfits([shirt, navy, pants, brownShoes, brownBelt], ctx())
    expect(os[0].slots.bottom?.name).toBe('navy pants')
    expect(pts(os[0], 'contrast')).toBe(1)
  })

  it('a smart coat earns a point over a conference or dinner outfit, a puffer does not', () => {
    const puffer = mk({ name: 'puffer', category: 'outerwear', formality: 1, warmth: 'warm' })
    const overcoat = mk({ name: 'overcoat', category: 'outerwear', color_primary: 'charcoal', formality: 4, warmth: 'warm' })
    const best = (occasion: Context['occasion']) => rankOutfits([...BASE, puffer, overcoat], ctx({ occasion, tempHighF: 40 }))[0]
    expect(best('conference').slots.outerwear?.name).toBe('overcoat')
    expect(best('conference').parts.map((p) => p.label)).toContain('Smart coat for the occasion')
    expect(best('office').parts.map((p) => p.label)).not.toContain('Smart coat for the occasion')
  })

  it('worn-looking items cost a point when impressions matter', () => {
    const scuffed = mk({ name: 'scuffed derby', category: 'shoes', color_primary: 'brown', condition_notes: 'Scuffed toes' })
    const date = rankOutfits([...BASE, scuffed], ctx({ occasion: 'date' }))
    expect(date[0].slots.shoes?.name).toBe('brown derby')
    const office = rankOutfits([...BASE, scuffed], ctx({ occasion: 'office' }))
    expect(office.find((o) => o.slots.shoes?.name === 'scuffed derby')!.parts.some((p) => p.label.includes('worn'))).toBe(false)
  })
})

describe('pickDistinct', () => {
  it('keeps outfits sharing at most 2 items with each other, and honors skip', () => {
    const extra = ['light blue', 'pink', 'cream'].map((c) => mk({ name: `${c} shirt`, category: 'shirt', color_primary: c as EngineItem['color_primary'] }))
    const navy = mk({ name: 'navy pants', category: 'bottom', color_primary: 'navy' })
    const cognac = mk({ name: 'cognac derby', category: 'shoes', color_primary: 'cognac' })
    const ranked = rankOutfits([...BASE, ...extra, navy, cognac], ctx())
    const three = pickDistinct(ranked, 3)
    expect(three).toHaveLength(3)
    for (const a of three)
      for (const b of three) if (a !== b) expect(a.items.filter((i) => b.items.includes(i)).length).toBeLessThanOrEqual(2)
    for (const a of three) for (const b of three) if (a !== b) expect(a.slots.top !== b.slots.top || a.slots.bottom !== b.slots.bottom).toBe(true)
    const next = pickDistinct(ranked, 3, new Set(three.map((o) => o.key)))
    expect(next.some((o) => three.some((t) => t.key === o.key))).toBe(false)
  })

  it('with the pants locked, gives the same pants with different shirts', () => {
    const extra = ['light blue', 'pink', 'cream'].map((c) => mk({ name: `${c} shirt`, category: 'shirt', color_primary: c as EngineItem['color_primary'] }))
    const os = suggest([...BASE, ...extra], ctx({ locked: ['grey pants'] }))
    expect(os).toHaveLength(3)
    expect(new Set(os.map((o) => o.slots.top?.name)).size).toBe(3)
    expect(os.every((o) => o.slots.bottom?.name === 'grey pants')).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// The real closet (seed_items.json)
// ---------------------------------------------------------------------------

describe('with the seed closet', () => {
  const seed: EngineItem[] = (seedFile as unknown[]).map((r) => {
    const p = parseItemInput(r)
    if (!p.ok) throw new Error(p.errors.join())
    return { ...p.value, id: p.value.name, last_worn_at: null }
  })

  it('suggests 3 outfits for every occasion on a mild day', () => {
    for (const occasion of ['conference', 'date', 'dinner', 'office', 'casual', 'travel'] as const) {
      const os = suggest(seed, ctx({ occasion, firstDay: true }))
      expect(os.length, occasion).toBeGreaterThan(0)
    }
  })

  it('a cold conference day works, with the puffer over the top', () => {
    const os = suggest(seed, ctx({ tempHighF: 40, firstDay: true }))
    expect(os.length).toBeGreaterThan(0)
    expect(os.every((o) => o.slots.outerwear?.name === 'Olive hooded puffer')).toBe(true)
  })

  it('never uses tailor, donate or wishlist items', () => {
    const used = allNames(['conference', 'date', 'dinner', 'office', 'casual', 'travel'].flatMap((occasion) => validOutfits(seed, ctx({ occasion: occasion as Context['occasion'] }))))
    expect(used.has('Charcoal textured peak-lapel jacket')).toBe(false) // tailor
    expect(used.has('White dress shirt')).toBe(false) // donate
    expect(used.has('Navy blazer (to buy)')).toBe(false) // wishlist
  })

  it('ranking (best few per top + bottom pair) finds the same best outfits as trying every outfit', () => {
    for (const occasion of ['conference', 'date', 'dinner', 'office', 'casual', 'travel'] as const)
      for (const [tempHighF, tempLowF, rain] of [
        [62, 55, false],
        [40, 30, false],
        [55, 45, true],
      ] as const) {
        const c = ctx({ occasion, tempHighF, tempLowF, rain, firstDay: true })
        const all = validOutfits(seed, c)
        const ranked = rankOutfits(seed, c)
        const label = `${occasion} ${tempHighF} ${rain}`
        const keys = new Set(all.map((o) => o.key))
        expect(ranked.every((o) => keys.has(o.key)), label).toBe(true)
        expect(ranked[0]?.score, label).toBe(Math.max(...all.map((o) => o.score)))
        // Every top + bottom pair that makes an outfit is represented, with its best score.
        const bestByPair = new Map<string, number>()
        for (const o of all) {
          const k = `${o.slots.top!.id}|${o.slots.bottom!.id}`
          bestByPair.set(k, Math.max(bestByPair.get(k) ?? -99, o.score))
        }
        const rankedBest = new Map<string, number>()
        for (const o of ranked) {
          const k = `${o.slots.top!.id}|${o.slots.bottom!.id}`
          rankedBest.set(k, Math.max(rankedBest.get(k) ?? -99, o.score))
        }
        expect(rankedBest, label).toEqual(bestByPair)
      }
  })

  it('stays fast on a closet three times the size', () => {
    const big = [0, 1, 2].flatMap((k) => seed.map((i) => ({ ...i, id: `${i.id}#${k}`, status: i.status === 'undecided' ? 'keep' : i.status })))
    const t = performance.now()
    for (const occasion of ['conference', 'date', 'dinner', 'office', 'casual', 'travel'] as const)
      for (const tempHighF of [62, 40]) expect(rankOutfits(big, ctx({ occasion, tempHighF, tempLowF: tempHighF - 10, firstDay: true })).length).toBeGreaterThan(0)
    expect(performance.now() - t).toBeLessThan(3000)
  })

  it('candidate lists are small enough to enumerate', () => {
    const { bySlot } = candidatesBySlot(seed, ctx({ occasion: 'office', tempHighF: 40, rain: true }))
    const combos = Object.values(bySlot).reduce((n, xs) => n * (xs.length + 1), 1)
    expect(combos).toBeLessThan(1_000_000)
  })
})
