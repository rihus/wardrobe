import { describe, expect, it } from 'vitest'
import { guessColors, nearestColor, typeInfo, TYPE_INFO } from './guess'
import { CATEGORIES, COLOR_HEX, COLORS, SUBCATEGORY_PRESETS } from './vocab'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** RGBA pixels: n of each color. */
const pixels = (...runs: [[number, number, number], number][]) => {
  const out: number[] = []
  for (const [[r, g, b], n] of runs) for (let i = 0; i < n; i++) out.push(r, g, b, 255)
  return new Uint8ClampedArray(out)
}

describe('nearestColor', () => {
  it('maps every swatch to itself', () => {
    for (const c of COLORS) expect(nearestColor(...rgb(COLOR_HEX[c]))).toBe(c)
  })

  it('maps real-world shades to sensible names', () => {
    expect(nearestColor(20, 30, 60)).toBe('navy') // dark blue
    expect(nearestColor(245, 245, 240)).toBe('white')
    expect(nearestColor(120, 60, 30)).toBe('brown')
  })
})

describe('guessColors', () => {
  it('picks the main color', () => {
    expect(guessColors(pixels([rgb(COLOR_HEX.navy), 100]))).toEqual({ primary: 'navy', secondary: null })
  })

  it('offers a clearly different second color with a good share', () => {
    expect(guessColors(pixels([rgb(COLOR_HEX.navy), 60], [rgb(COLOR_HEX.orange), 40]))).toEqual({ primary: 'navy', secondary: 'orange' })
  })

  it('ignores a small fleck and a shadowed shade of the main color', () => {
    expect(guessColors(pixels([rgb(COLOR_HEX.navy), 90], [rgb(COLOR_HEX.orange), 10]))?.secondary).toBeNull()
    expect(guessColors(pixels([rgb(COLOR_HEX.navy), 60], [rgb(COLOR_HEX['denim dark']), 40]))?.secondary).toBeNull()
  })

  it('returns null for an empty or fully transparent image', () => {
    expect(guessColors(new Uint8ClampedArray([0, 0, 0, 0]))).toBeNull()
  })
})

describe('type suggestions', () => {
  it('cover every preset type', () => {
    for (const c of CATEGORIES) for (const sub of SUBCATEGORY_PRESETS[c]) expect(typeInfo(c, sub), `${c}/${sub}`).not.toBeNull()
  })

  it('tells oxford shoes from oxford shirts', () => {
    expect(typeInfo('shoes', 'oxford')?.formality).toBe(4)
    expect(typeInfo('shirt', 'oxford')?.formality).toBe(3)
  })

  it('returns null for unknown or empty types', () => {
    expect(typeInfo('shirt', null)).toBeNull()
    expect(typeInfo('shirt', 'kimono')).toBeNull()
    expect(Object.keys(TYPE_INFO).length).toBeGreaterThan(40)
  })
})
