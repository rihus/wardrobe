import { describe, expect, it } from 'vitest'
import { checkBackup } from './backup'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const item = { id: id(1), name: 'Blue oxford', category: 'shirt', color_primary: 'light blue', pattern: 'solid', formality: 3, warmth: 'light', status: 'keep' }
const good = {
  app: 'wardrobe',
  version: 1,
  exported_at: '2026-12-10T00:00:00Z',
  items: [item],
  outfits: [{ id: id(2), name: 'Office' }],
  outfit_items: [{ outfit_id: id(2), item_id: id(1) }],
  wear_log: [{ id: id(3), worn_on: '2026-12-10', item_ids: [id(1)] }],
  trips: [{ id: id(4), name: 'Boston', start_date: '2026-12-01', end_date: '2026-12-02', days: [] }],
}

describe('checkBackup', () => {
  it('accepts an export and counts its rows', () => {
    const c = checkBackup(good)
    expect(c.ok).toBe(true)
    expect(c.counts).toEqual({ items: 1, outfits: 1, outfit_items: 1, wear_log: 1, trips: 1 })
  })

  it('rejects other files, bad ids and items outside the vocabularies', () => {
    expect(checkBackup([item]).errors).toEqual(['Not a Wardrobe export file.'])
    const bad = checkBackup({ ...good, items: [{ ...item, id: 'x', category: 'hat' }], trips: undefined })
    expect(bad.ok).toBe(false)
    expect(bad.backup).toBeNull()
    expect(bad.errors.join(' ')).toMatch(/items #1: bad id.*category "hat".*trips: missing/)
  })
})
