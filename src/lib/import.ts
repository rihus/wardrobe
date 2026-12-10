// Import of items from a file plus photos: Claude tags photos from the inbox
// folder into items.json; the person picks items.json and the photos together in
// Settings, and each item is added with its photo (resized like any other).
//
// items.json: an array of items in the seed format, each with an optional
// "photo": "<file name>" (matched to the chosen files, case-insensitively).
//
// An entry whose name is already in the closet is not added again. If that item
// has no photo yet and the entry brings one, the photo is attached to it (the
// other fields of the entry are ignored, so `{ "name", "photo" }` is enough).

import { parseItemInput, type Item, type ItemInput } from './types'

export interface ImportPlan {
  toAdd: { input: ItemInput; photo: string | null }[]
  /** Existing items without a photo that get the entry's photo. */
  photoOnly: { id: string; name: string; photo: string }[]
  skipped: string[] // names already in the closet (and nothing to attach)
  invalid: { name: string; errors: string[] }[]
  missingPhotos: string[] // photo names listed but not among the chosen files
}

const baseName = (path: string) => path.split(/[\\/]/).pop()!.toLowerCase()

export function planItemsImport(existing: Pick<Item, 'id' | 'name' | 'photo_path'>[], raw: unknown, fileNames: string[]): ImportPlan {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : null
  const plan: ImportPlan = { toAdd: [], photoOnly: [], skipped: [], invalid: [], missingPhotos: [] }
  if (!list) return { ...plan, invalid: [{ name: '(file)', errors: ['expected a list of items'] }] }

  const files = new Map(fileNames.map((f) => [baseName(f), f]))
  const byName = new Map(existing.map((i) => [i.name.trim().toLowerCase(), i]))
  const seen = new Set<string>() // names handled earlier in this file

  const photoFor = (r: unknown) => {
    const wanted = (r as { photo?: unknown } | null)?.photo
    if (typeof wanted !== 'string' || !wanted.trim()) return null
    const found = files.get(baseName(wanted.trim()))
    if (!found) plan.missingPhotos.push(wanted.trim())
    return found ?? null
  }

  for (const r of list) {
    const rawName = (r as { name?: unknown } | null)?.name
    const name = typeof rawName === 'string' ? rawName.trim() : ''
    const key = name.toLowerCase()

    const have = key ? byName.get(key) : undefined
    if (have || (key && seen.has(key))) {
      seen.add(key)
      const photo = have && !have.photo_path ? photoFor(r) : null
      if (have && photo && !plan.photoOnly.some((p) => p.id === have.id)) plan.photoOnly.push({ id: have.id, name: have.name, photo })
      else plan.skipped.push(name)
      continue
    }

    const parsed = parseItemInput(r)
    if (!parsed.ok) {
      plan.invalid.push({ name: name || '(no name)', errors: parsed.errors })
      continue
    }
    seen.add(key)
    plan.toAdd.push({ input: parsed.value, photo: photoFor(r) })
  }
  return plan
}
