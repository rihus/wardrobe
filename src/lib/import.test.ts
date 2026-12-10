import { describe, expect, it } from 'vitest'
import { planItemsImport } from './import'

const shirt = { name: 'Blue oxford', category: 'shirt', color_primary: 'light blue', pattern: 'solid', formality: 3, warmth: 'light', status: 'keep' }

describe('planItemsImport', () => {
  it('matches photos by file name, ignoring case and folders', () => {
    const plan = planItemsImport([], [{ ...shirt, photo: 'inbox/IMG_1.JPG' }], ['img_1.jpg'])
    expect(plan.toAdd).toEqual([{ input: expect.objectContaining({ name: 'Blue oxford', status: 'keep' }), photo: 'img_1.jpg' }])
    expect(plan.missingPhotos).toEqual([])
  })

  it('reports photos that were not chosen, but still adds the item', () => {
    const plan = planItemsImport([], [{ ...shirt, photo: 'IMG_2.jpg' }], [])
    expect(plan.toAdd[0].photo).toBeNull()
    expect(plan.missingPhotos).toEqual(['IMG_2.jpg'])
  })

  it('skips names already in the closet or repeated in the file, and reports invalid items', () => {
    const plan = planItemsImport([{ name: 'blue OXFORD' }], [shirt, { ...shirt, name: 'Tee' }, { ...shirt, name: 'tee' }, { ...shirt, name: 'Hat', category: 'hat' }], [])
    expect(plan.skipped).toEqual(['Blue oxford', 'tee'])
    expect(plan.toAdd.map((x) => x.input.name)).toEqual(['Tee'])
    expect(plan.invalid.map((x) => x.name)).toEqual(['Hat'])
  })

  it('accepts {"items": [...]} and rejects anything else', () => {
    expect(planItemsImport([], { items: [shirt] }, []).toAdd).toHaveLength(1)
    expect(planItemsImport([], { foo: 1 }, []).invalid).toHaveLength(1)
  })
})
