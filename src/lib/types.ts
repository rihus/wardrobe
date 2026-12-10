import {
  CATEGORIES,
  COLORS,
  FORMALITIES,
  PATTERNS,
  STATUSES,
  WARMTHS,
  type Category,
  type Color,
  type Formality,
  type Pattern,
  type Status,
  type Warmth,
} from './vocab'

/** A row of wardrobe_items. */
export interface Item {
  id: string
  user_id: string
  name: string
  category: Category
  subcategory: string | null
  color_primary: Color
  color_secondary: Color | null
  pattern: Pattern
  formality: Formality
  warmth: Warmth
  status: Status
  fit_notes: string | null
  condition_notes: string | null
  brand: string | null
  photo_path: string | null
  in_laundry: boolean
  wear_count: number
  last_worn_at: string | null
  created_at: string
}

/** The fields a person edits (the rest are set by the database or the wear log). */
export type ItemInput = Pick<
  Item,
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
  | 'brand'
  | 'in_laundry'
>

const oneOf = <T>(list: readonly T[], v: unknown): v is T => list.includes(v as T)
const optText = (v: unknown) => v === undefined || v === null || typeof v === 'string'

/**
 * Checks an untrusted object (seed file, JSON import) against the vocabularies.
 * Returns a normalized ItemInput, or the list of problems.
 */
export function parseItemInput(raw: unknown): { ok: true; value: ItemInput } | { ok: false; errors: string[] } {
  const errors: string[] = []
  if (typeof raw !== 'object' || raw === null) return { ok: false, errors: ['not an object'] }
  const r = raw as Record<string, unknown>

  if (typeof r.name !== 'string' || !r.name.trim()) errors.push('name is required')
  if (!oneOf(CATEGORIES, r.category)) errors.push(`category "${String(r.category)}" is not allowed`)
  if (!oneOf(COLORS, r.color_primary)) errors.push(`color_primary "${String(r.color_primary)}" is not allowed`)
  if (r.color_secondary != null && !oneOf(COLORS, r.color_secondary))
    errors.push(`color_secondary "${String(r.color_secondary)}" is not allowed`)
  if (!oneOf(PATTERNS, r.pattern)) errors.push(`pattern "${String(r.pattern)}" is not allowed`)
  if (!oneOf(FORMALITIES, r.formality)) errors.push(`formality "${String(r.formality)}" must be 1–4`)
  if (!oneOf(WARMTHS, r.warmth)) errors.push(`warmth "${String(r.warmth)}" is not allowed`)
  if (r.status !== undefined && !oneOf(STATUSES, r.status)) errors.push(`status "${String(r.status)}" is not allowed`)
  for (const k of ['subcategory', 'fit_notes', 'condition_notes', 'brand'] as const)
    if (!optText(r[k])) errors.push(`${k} must be text`)
  if (errors.length) return { ok: false, errors }

  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  return {
    ok: true,
    value: {
      name: (r.name as string).trim(),
      category: r.category as Category,
      subcategory: text(r.subcategory),
      color_primary: r.color_primary as Color,
      color_secondary: (r.color_secondary as Color | null | undefined) ?? null,
      pattern: r.pattern as Pattern,
      formality: r.formality as Formality,
      warmth: r.warmth as Warmth,
      status: (r.status as Status | undefined) ?? 'undecided',
      fit_notes: text(r.fit_notes),
      condition_notes: text(r.condition_notes),
      brand: text(r.brand),
      in_laundry: r.in_laundry === true,
    },
  }
}
