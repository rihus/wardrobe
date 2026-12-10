// Import of items from a file plus photos: Claude tags photos from the inbox
// folder into items.json; the person picks items.json and the photos together in
// Settings, and each item is added with its photo (resized like any other).
//
// items.json: an array of items in the seed format, each with an optional
// "photo": "<file name>" (matched to the chosen files, case-insensitively).

import { parseItemInput, type Item, type ItemInput } from './types'

export interface ImportPlan {
  toAdd: { input: ItemInput; photo: string | null }[]
  skipped: string[] // names already in the closet
  invalid: { name: string; errors: string[] }[]
  missingPhotos: string[] // photo names listed but not among the chosen files
}

const baseName = (path: string) => path.split(/[\\/]/).pop()!.toLowerCase()

export function planItemsImport(existing: Pick<Item, 'name'>[], raw: unknown, fileNames: string[]): ImportPlan {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : null
  if (!list) return { toAdd: [], skipped: [], invalid: [{ name: '(file)', errors: ['expected a list of items'] }], missingPhotos: [] }

  const files = new Map(fileNames.map((f) => [baseName(f), f]))
  const have = new Set(existing.map((i) => i.name.trim().toLowerCase()))
  const plan: ImportPlan = { toAdd: [], skipped: [], invalid: [], missingPhotos: [] }

  for (const r of list) {
    const name = String((r as { name?: unknown })?.name ?? '(no name)')
    const parsed = parseItemInput(r)
    if (!parsed.ok) {
      plan.invalid.push({ name, errors: parsed.errors })
      continue
    }
    const key = parsed.value.name.toLowerCase()
    if (have.has(key)) {
      plan.skipped.push(parsed.value.name)
      continue
    }
    have.add(key)
    const wanted = (r as { photo?: unknown }).photo
    let photo: string | null = null
    if (typeof wanted === 'string' && wanted.trim()) {
      photo = files.get(baseName(wanted.trim())) ?? null
      if (!photo) plan.missingPhotos.push(wanted.trim())
    }
    plan.toAdd.push({ input: parsed.value, photo })
  }
  return plan
}
