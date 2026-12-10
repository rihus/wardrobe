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
    const plan = planItemsImport([{ id: 'x', name: 'blue OXFORD', photo_path: null }], [shirt, { ...shirt, name: 'Tee' }, { ...shirt, name: 'tee' }, { ...shirt, name: 'Hat', category: 'hat' }], [])
    expect(plan.skipped).toEqual(['Blue oxford', 'tee'])
    expect(plan.toAdd.map((x) => x.input.name)).toEqual(['Tee'])
    expect(plan.invalid.map((x) => x.name)).toEqual(['Hat'])
  })

  it('accepts {"items": [...]} and rejects anything else', () => {
    expect(planItemsImport([], { items: [shirt] }, []).toAdd).toHaveLength(1)
    expect(planItemsImport([], { foo: 1 }, []).invalid).toHaveLength(1)
  })

  it('attaches the photo to an existing item that has none, ignoring the other fields', () => {
    const existing = [
      { id: 'a', name: 'Blue oxford', photo_path: null },
      { id: 'b', name: 'Grey chinos', photo_path: 'u/b.webp' },
    ]
    const plan = planItemsImport(
      existing,
      [
        { name: 'blue oxford', photo: 'IMG_3.jpg' },
        { name: 'Grey chinos', photo: 'IMG_4.jpg' },
        { name: 'Blue Oxford', photo: 'IMG_5.jpg' },
      ],
      ['IMG_3.jpg', 'IMG_4.jpg', 'IMG_5.jpg'],
    )
    expect(plan.photoOnly).toEqual([{ id: 'a', name: 'Blue oxford', photo: 'IMG_3.jpg' }])
    expect(plan.skipped).toEqual(['Grey chinos', 'Blue Oxford'])
    expect(plan.toAdd).toEqual([])
    expect(plan.invalid).toEqual([])
  })

  it('skips an existing item without a photo when its photo was not chosen, and reports it missing', () => {
    const plan = planItemsImport([{ id: 'a', name: 'Blue oxford', photo_path: null }], [{ name: 'Blue oxford', photo: 'IMG_9.jpg' }], [])
    expect(plan.photoOnly).toEqual([])
    expect(plan.skipped).toEqual(['Blue oxford'])
    expect(plan.missingPhotos).toEqual(['IMG_9.jpg'])
  })
})
