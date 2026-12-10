// Help for adding an item when you're not sure how to tag it: a color guess from
// the photo, and per-type suggestions (formality, warmth) with a one-line
// explanation. Guesses only pre-fill the form; the person can change everything.

import { COLOR_HEX, COLORS, type Category, type Color, type Formality, type Warmth } from './vocab'

// ---------------------------------------------------------------------------
// Color
// ---------------------------------------------------------------------------

type Lab = [number, number, number]

const hexToRgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** sRGB (0–255) → CIE Lab (D65). */
export function rgbToLab(r: number, g: number, b: number): Lab {
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

const dist = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const PALETTE: [Color, Lab][] = COLORS.map((c) => [c, rgbToLab(...hexToRgb(COLOR_HEX[c]))])
const labOf = (c: Color) => PALETTE.find(([k]) => k === c)![1]

/** The closest color in the app's list. */
export function nearestColor(r: number, g: number, b: number): Color {
  const lab = rgbToLab(r, g, b)
  let best = PALETTE[0]
  for (const p of PALETTE) if (dist(lab, p[1]) < dist(lab, best[1])) best = p
  return best[0]
}

/**
 * Guesses main and second color from RGBA pixels (already cropped to the middle
 * of the photo, where the garment usually is). Each pixel votes for its closest
 * color; a second color is offered only if it covers a good share and is clearly
 * different (not just the shadowed side of the main color).
 */
export function guessColors(rgba: Uint8ClampedArray): { primary: Color; secondary: Color | null } | null {
  const votes = new Map<Color, number>()
  let total = 0
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    const c = nearestColor(rgba[i], rgba[i + 1], rgba[i + 2])
    votes.set(c, (votes.get(c) ?? 0) + 1)
    total++
  }
  if (!total) return null
  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1])
  const primary = ranked[0][0]
  const second = ranked.slice(1).find(([c, n]) => n / total >= 0.25 && dist(labOf(c), labOf(primary)) > 30)
  return { primary, secondary: second ? second[0] : null }
}

/** Reads the middle of a photo and guesses its colors (browser only). */
export async function guessPhotoColors(blob: Blob): Promise<{ primary: Color; secondary: Color | null } | null> {
  const bmp = await createImageBitmap(blob)
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  // Middle half of the width and height.
  ctx.drawImage(bmp, bmp.width / 4, bmp.height / 4, bmp.width / 2, bmp.height / 2, 0, 0, size, size)
  bmp.close()
  return guessColors(ctx.getImageData(0, 0, size, size).data)
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export const CATEGORY_HINTS: Record<Category, string> = {
  jacket: 'Tailored jackets worn indoors: blazer, sport coat, overshirt.',
  shirt: 'Anything with sleeves worn next to the skin: button shirts, polos, tees.',
  knit: 'Sweaters, sweater vests, cardigans.',
  layer: 'Casual zip-up layers: fleece, hoodie, gilet.',
  bottom: 'Jeans, chinos, trousers, shorts.',
  shoes: 'Any footwear.',
  belt: 'Belts.',
  outerwear: 'Coats you take off when you arrive: puffer, overcoat, raincoat.',
}

export interface TypeInfo {
  hint: string
  formality: Formality
  warmth: Warmth
}

/** Suggestions per type (subcategory), keyed by the preset names in vocab.ts. */
export const TYPE_INFO: Record<string, TypeInfo> = {
  // jacket
  blazer: { hint: 'Tailored jacket with lapels, worn over a shirt.', formality: 3, warmth: 'mid' },
  'sport coat': { hint: 'A blazer in a textured or patterned fabric (tweed, check).', formality: 3, warmth: 'mid' },
  'suit jacket': { hint: 'The jacket of a suit; smooth fabric, sharp shoulders.', formality: 4, warmth: 'mid' },
  overshirt: { hint: 'Thick shirt worn open like a light jacket.', formality: 2, warmth: 'mid' },
  'denim jacket': { hint: 'Jean jacket.', formality: 1, warmth: 'mid' },
  bomber: { hint: 'Short zip jacket with ribbed cuffs and hem.', formality: 1, warmth: 'mid' },
  // shirt
  'dress shirt': { hint: 'Smooth, crisp shirt with a stiff collar; made to tuck in.', formality: 3, warmth: 'light' },
  oxford: { hint: 'Slightly textured cotton shirt, often with a button-down collar.', formality: 3, warmth: 'light' },
  'casual shirt': { hint: 'Button shirt meant to be worn untucked (checks, prints, softer collar).', formality: 2, warmth: 'light' },
  flannel: { hint: 'Soft, brushed, usually checked shirt.', formality: 1, warmth: 'mid' },
  polo: { hint: 'Knit shirt with a collar and 2–3 buttons.', formality: 2, warmth: 'light' },
  't-shirt': { hint: 'Tee.', formality: 1, warmth: 'light' },
  henley: { hint: 'Collarless tee with a short button placket.', formality: 1, warmth: 'light' },
  // knit
  sweater: { hint: 'Pullover knit (crew or V-neck).', formality: 2, warmth: 'mid' },
  'sweater vest': { hint: 'Sleeveless knit worn over a shirt.', formality: 3, warmth: 'mid' },
  cardigan: { hint: 'Knit that buttons or zips down the front.', formality: 2, warmth: 'mid' },
  'quarter-zip': { hint: 'Pullover knit with a short zip at the neck.', formality: 2, warmth: 'mid' },
  turtleneck: { hint: 'Knit with a tall folded neck.', formality: 3, warmth: 'mid' },
  // layer
  fleece: { hint: 'Fuzzy zip-up, outdoorsy.', formality: 1, warmth: 'mid' },
  hoodie: { hint: 'Sweatshirt with a hood.', formality: 1, warmth: 'mid' },
  gilet: { hint: 'Sleeveless padded or fleece vest.', formality: 1, warmth: 'mid' },
  // bottom
  jeans: { hint: 'Dark, clean, no rips reads smart casual; faded or ripped is casual.', formality: 2, warmth: 'mid' },
  chinos: { hint: 'Cotton trousers with slanted front pockets.', formality: 2, warmth: 'mid' },
  'five-pocket chinos': { hint: 'Cut like jeans (five pockets) in chino fabric.', formality: 2, warmth: 'mid' },
  trousers: { hint: 'Dress pants: wool or smooth fabric, usually a crease.', formality: 3, warmth: 'mid' },
  shorts: { hint: 'Shorts.', formality: 1, warmth: 'light' },
  joggers: { hint: 'Soft pants with cuffed ankles.', formality: 1, warmth: 'mid' },
  // shoes
  derby: { hint: 'Lace-up leather shoe with open lacing (flaps sewn on top).', formality: 3, warmth: 'mid' },
  loafer: { hint: 'Leather slip-on with a low cut and a moc toe or strap.', formality: 3, warmth: 'mid' },
  'slip-on': { hint: 'Laceless casual shoe.', formality: 2, warmth: 'mid' },
  chukka: { hint: 'Ankle boot with 2–3 eyelets.', formality: 2, warmth: 'mid' },
  boot: { hint: 'Leather boot above the ankle.', formality: 2, warmth: 'warm' },
  sneaker: { hint: 'Trainers. Clean white leather ones work with smart casual.', formality: 1, warmth: 'mid' },
  'suede derby': { hint: 'Derby in suede (fuzzy leather); keep out of the rain.', formality: 3, warmth: 'mid' },
  'nubuck derby': { hint: 'Derby in nubuck (sanded, velvety leather); keep out of the rain.', formality: 2, warmth: 'mid' },
  // belt
  'dress belt': { hint: 'Thin, smooth leather, small shiny buckle.', formality: 3, warmth: 'mid' },
  'casual belt': { hint: 'Wider, braided, canvas or rugged leather.', formality: 2, warmth: 'mid' },
  // outerwear
  puffer: { hint: 'Quilted padded coat.', formality: 1, warmth: 'warm' },
  overcoat: { hint: 'Long wool coat that covers a blazer.', formality: 3, warmth: 'warm' },
  raincoat: { hint: 'Waterproof coat.', formality: 2, warmth: 'mid' },
  parka: { hint: 'Long, warm, hooded coat.', formality: 1, warmth: 'warm' },
  trench: { hint: 'Belted, double-breasted light coat.', formality: 3, warmth: 'mid' },
  shell: { hint: 'Thin waterproof hiking jacket.', formality: 1, warmth: 'light' },
}

/** "oxford" is both a shirt and a shoe. */
export function typeInfo(category: Category | null, subcategory: string | null): TypeInfo | null {
  if (!subcategory) return null
  if (category === 'shoes' && subcategory === 'oxford')
    return { hint: 'Lace-up with closed lacing (laces sit in a neat V); the dressiest shoe.', formality: 4, warmth: 'mid' }
  return TYPE_INFO[subcategory.toLowerCase()] ?? null
}
