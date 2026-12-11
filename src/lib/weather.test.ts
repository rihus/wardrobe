import { describe, expect, it } from 'vitest'
import { readDaily, yearBefore } from './weather'

describe('weather', () => {
  it('reads daily highs, lows and rain (50% chance or 2 mm)', () => {
    const m = readDaily({
      time: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'],
      temperature_2m_max: [54.4, 50, 48.6, null],
      temperature_2m_min: [34.5, 30, 29, 20],
      precipitation_probability_max: [10, 60, null, 0],
      precipitation_sum: [0, 0.5, 3.2, 0],
    })
    expect(Object.fromEntries(m)).toEqual({
      '2026-12-01': { temp_high_f: 54, temp_low_f: 35, rain: false },
      '2026-12-02': { temp_high_f: 50, temp_low_f: 30, rain: true },
      '2026-12-03': { temp_high_f: 49, temp_low_f: 29, rain: true },
    })
  })

  it('goes back a year, Feb 29 to Feb 28', () => {
    expect(yearBefore('2027-03-05')).toBe('2026-03-05')
    expect(yearBefore('2028-02-29')).toBe('2027-02-28')
  })
})
