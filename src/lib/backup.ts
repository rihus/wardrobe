// Settings → export all data as one JSON file, and import it back.
//
// The file holds items, saved outfits (and their items), the wear log and trips,
// with their ids, so importing into the same account restores or updates rows in
// place (upsert by id) and never deletes anything. Photos are not in the file:
// items keep their photo path, which works for the same account.

import { supabase } from './supabase'
import { parseItemInput } from './types'

const TABLES = {
  items: 'wardrobe_items',
  outfits: 'wardrobe_outfits',
  outfit_items: 'wardrobe_outfit_items',
  wear_log: 'wardrobe_wear_log',
  trips: 'wardrobe_trips',
} as const
type Key = keyof typeof TABLES
const KEYS = Object.keys(TABLES) as Key[]

type Row = Record<string, unknown>
export type Backup = { app: 'wardrobe'; version: 1; exported_at: string } & Record<Key, Row[]>

/** Reads every table (own rows only, by RLS), without user ids. */
export async function exportAll(): Promise<Backup> {
  const out = { app: 'wardrobe', version: 1, exported_at: new Date().toISOString() } as Backup
  for (const k of KEYS) {
    const { data, error } = await supabase.from(TABLES[k]).select('*')
    if (error) throw new Error(`${k}: ${error.message}`)
    out[k] = (data as Row[]).map(({ user_id: _u, ...r }) => r)
  }
  return out
}

export function downloadJson(data: unknown, fileName: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export interface ImportCheck {
  ok: boolean
  counts: Record<Key, number>
  errors: string[]
  backup: Backup | null
}

const isId = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

/** Checks a file before importing: its shape, ids, and every item against the vocabularies. */
export function checkBackup(raw: unknown): ImportCheck {
  const counts = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>
  const errors: string[] = []
  const r = raw as Partial<Backup> | null
  if (!r || typeof r !== 'object' || r.app !== 'wardrobe' || r.version !== 1) return { ok: false, counts, errors: ['Not a Wardrobe export file.'], backup: null }
  for (const k of KEYS) {
    const rows = r[k]
    if (!Array.isArray(rows)) {
      errors.push(`${k}: missing`)
      continue
    }
    counts[k] = rows.length
    rows.forEach((row, n) => {
      const where = `${k} #${n + 1}`
      if (k === 'outfit_items') {
        if (!isId(row.outfit_id) || !isId(row.item_id)) errors.push(`${where}: bad ids`)
        return
      }
      if (!isId(row.id)) errors.push(`${where}: bad id`)
      if (k === 'items') {
        const p = parseItemInput(row)
        if (!p.ok) errors.push(`${where} (${String(row.name)}): ${p.errors.join('; ')}`)
      }
      if (k === 'wear_log' && (typeof row.worn_on !== 'string' || !Array.isArray(row.item_ids))) errors.push(`${where}: needs worn_on and item_ids`)
      if (k === 'trips' && (typeof row.name !== 'string' || !Array.isArray(row.days))) errors.push(`${where}: needs name and days`)
      if (k === 'outfits' && typeof row.name !== 'string') errors.push(`${where}: needs a name`)
    })
  }
  return { ok: !errors.length, counts, errors: errors.slice(0, 10), backup: errors.length ? null : (r as Backup) }
}

/** Upserts everything, parents first. */
export async function importAll(b: Backup, progress?: (label: string) => void): Promise<void> {
  for (const k of KEYS) {
    const rows = b[k].map(({ user_id: _u, ...row }) => row)
    if (!rows.length) continue
    progress?.(`Importing ${k.replace('_', ' ')} (${rows.length})…`)
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200)
      const { error } = await supabase.from(TABLES[k]).upsert(chunk, k === 'outfit_items' ? { onConflict: 'outfit_id,item_id' } : undefined)
      if (error) throw new Error(`${k}: ${error.message}`)
    }
  }
}
