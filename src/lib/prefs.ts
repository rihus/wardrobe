import { OCCASIONS, type Occasion } from './engine'

// The builder's last occasion and weather, kept on this device so Today (and
// anything else that suggests outfits) starts from the same settings.

const KEY = 'wardrobe.builder'

export interface WeatherPrefs {
  occasion: Occasion
  tempHighF: number
  tempLowF: number
  rain: boolean
}

export const DEFAULT_PREFS: WeatherPrefs = { occasion: 'office', tempHighF: 60, tempLowF: 45, rain: false }

export function readPrefs(): WeatherPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<WeatherPrefs>
    return {
      occasion: OCCASIONS.includes(p.occasion as Occasion) ? (p.occasion as Occasion) : DEFAULT_PREFS.occasion,
      tempHighF: Number.isFinite(p.tempHighF) ? Number(p.tempHighF) : DEFAULT_PREFS.tempHighF,
      tempLowF: Number.isFinite(p.tempLowF) ? Number(p.tempLowF) : DEFAULT_PREFS.tempLowF,
      rain: p.rain === true,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function writePrefs(p: WeatherPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Private mode or full storage: nothing to keep.
  }
}
