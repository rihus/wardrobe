// Fixed vocabularies from SPEC.md. The database enforces the enums; colors are
// enforced here only, so a new color needs no migration.

export const CATEGORIES = [
  'jacket',
  'shirt',
  'knit',
  'layer',
  'bottom',
  'shoes',
  'belt',
  'outerwear',
] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABELS: Record<Category, string> = {
  jacket: 'Jacket',
  shirt: 'Shirt',
  knit: 'Knit',
  layer: 'Layer',
  bottom: 'Bottom',
  shoes: 'Shoes',
  belt: 'Belt',
  outerwear: 'Outerwear',
}

/** Starting chips per category; values already used in the closet are added to these. */
export const SUBCATEGORY_PRESETS: Record<Category, string[]> = {
  jacket: ['blazer', 'sport coat', 'suit jacket', 'overshirt', 'denim jacket', 'bomber'],
  shirt: ['dress shirt', 'oxford', 'casual shirt', 'flannel', 'polo', 't-shirt', 'henley'],
  knit: ['sweater', 'sweater vest', 'cardigan', 'quarter-zip', 'turtleneck'],
  layer: ['fleece', 'hoodie', 'gilet', 'overshirt'],
  bottom: ['jeans', 'chinos', 'five-pocket chinos', 'trousers', 'shorts', 'joggers'],
  shoes: ['derby', 'oxford', 'loafer', 'slip-on', 'chukka', 'boot', 'sneaker', 'suede derby', 'nubuck derby'],
  belt: ['dress belt', 'casual belt'],
  outerwear: ['puffer', 'overcoat', 'raincoat', 'parka', 'trench', 'shell'],
}

export const COLORS = [
  'navy',
  'charcoal',
  'grey',
  'light grey',
  'black',
  'white',
  'cream',
  'tan',
  'brown',
  'cognac',
  'olive',
  'burgundy',
  'pink',
  'light blue',
  'blue',
  'teal',
  'denim dark',
  'denim mid',
  'denim light',
  'green',
  'orange',
  'mustard',
] as const
export type Color = (typeof COLORS)[number]

/** Swatch colors for the UI only. */
export const COLOR_HEX: Record<Color, string> = {
  navy: '#1f2a44',
  charcoal: '#36454f',
  grey: '#8a8d91',
  'light grey': '#c9ccd1',
  black: '#111111',
  white: '#fafafa',
  cream: '#efe6d2',
  tan: '#c8a57a',
  brown: '#6b4428',
  cognac: '#9a4a1f',
  olive: '#6b6b3a',
  burgundy: '#6d1f2e',
  pink: '#efb7c3',
  'light blue': '#a9c8ea',
  blue: '#2f5fb3',
  teal: '#1f7a7a',
  'denim dark': '#24324f',
  'denim mid': '#4c6a92',
  'denim light': '#8aa6c8',
  green: '#8fbf7a',
  orange: '#e07b2c',
  mustard: '#c99a2e',
}

export const NEUTRALS: ReadonlySet<Color> = new Set<Color>([
  'navy',
  'charcoal',
  'grey',
  'light grey',
  'black',
  'white',
  'cream',
  'tan',
  'brown',
  'cognac',
  'olive',
  'denim dark',
  'denim mid',
])

export const isAccent = (c: string) => !NEUTRALS.has(c as Color)

export const PATTERNS = ['solid', 'micro', 'check', 'stripe', 'print', 'texture'] as const
export type Pattern = (typeof PATTERNS)[number]

export const PATTERN_HINTS: Record<Pattern, string> = {
  solid: 'Solid',
  micro: 'Micro (reads solid)',
  check: 'Check',
  stripe: 'Stripe',
  print: 'Print',
  texture: 'Texture',
}

export const FORMALITIES = [1, 2, 3, 4] as const
export type Formality = (typeof FORMALITIES)[number]

export const FORMALITY_LABELS: Record<Formality, string> = {
  1: 'Casual',
  2: 'Smart casual',
  3: 'Business casual',
  4: 'Formal',
}

export const WARMTHS = ['light', 'mid', 'warm'] as const
export type Warmth = (typeof WARMTHS)[number]

export const STATUSES = ['keep', 'tailor', 'donate', 'undecided', 'wishlist'] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  keep: 'Keep',
  tailor: 'Tailor',
  donate: 'Donate',
  undecided: 'Undecided',
  wishlist: 'Wishlist',
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
