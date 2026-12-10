import { describe, expect, it } from 'vitest'
import { cullQueue } from './cull'

const it_ = (name: string, status: string, wear_count = 0, last_worn_at: string | null = null) =>
  ({ id: name, name, status, wear_count, last_worn_at }) as Parameters<typeof cullQueue>[0][number]

describe('cullQueue', () => {
  const items = [
    it_('keep worn a lot', 'keep', 9, '2026-12-01'),
    it_('undecided worn', 'undecided', 2, '2026-11-01'),
    it_('donate', 'donate'),
    it_('wishlist', 'wishlist'),
    it_('keep never worn', 'keep'),
    it_('tailor worn once long ago', 'tailor', 1, '2026-01-01'),
    it_('keep worn once lately', 'keep', 1, '2026-12-05'),
    it_('undecided never worn', 'undecided'),
  ]

  it('puts undecided first, then keep and tailor, least worn first; skips donate and wishlist', () => {
    expect(cullQueue(items).map((i) => i.name)).toEqual([
      'undecided never worn',
      'undecided worn',
      'keep never worn',
      'tailor worn once long ago',
      'keep worn once lately',
      'keep worn a lot',
    ])
  })

  it('can list undecided items only', () => {
    expect(cullQueue(items, 'undecided').map((i) => i.name)).toEqual(['undecided never worn', 'undecided worn'])
  })
})
