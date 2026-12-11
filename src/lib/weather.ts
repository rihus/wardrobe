// Trip weather from Open-Meteo (free, no key, CORS allowed). Only the city name
// and the trip dates are sent. Forecasts reach about 16 days ahead; later days
// use the same dates last year as a rough guide.

import type { TripDay } from './trips'

const GEO = 'https://geocoding-api.open-meteo.com/v1/search'
const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive'
const FORECAST_DAYS = 15

export interface Place {
  name: string
  country?: string
  latitude: number
  longitude: number
}

export async function findPlace(city: string): Promise<Place | null> {
  const url = `${GEO}?${new URLSearchParams({ name: city, count: '1', language: 'en', format: 'json' })}`
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Place lookup failed (${r.status})`)
  const j = (await r.json()) as { results?: Place[] }
  return j.results?.[0] ?? null
}

interface Daily {
  time: string[]
  temperature_2m_max: (number | null)[]
  temperature_2m_min: (number | null)[]
  precipitation_sum?: (number | null)[]
  precipitation_probability_max?: (number | null)[]
}

export interface DayWeather {
  temp_high_f: number
  temp_low_f: number
  rain: boolean
}

/** Rain: a forecast chance of 50% or more, or 2 mm or more of rain on the day. */
export function readDaily(d: Daily): Map<string, DayWeather> {
  const out = new Map<string, DayWeather>()
  d.time.forEach((t, n) => {
    const hi = d.temperature_2m_max[n]
    const lo = d.temperature_2m_min[n]
    if (hi == null || lo == null) return
    const chance = d.precipitation_probability_max?.[n] ?? null
    const mm = d.precipitation_sum?.[n] ?? null
    out.set(t, { temp_high_f: Math.round(hi), temp_low_f: Math.round(lo), rain: (chance !== null && chance >= 50) || (mm !== null && mm >= 2) })
  })
  return out
}

/** The same date a year earlier (Feb 29 → Feb 28). */
export function yearBefore(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const day = m === 2 && d === 29 ? 28 : d
  return `${y - 1}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

async function daily(base: string, place: Place, start: string, end: string, forecast: boolean): Promise<Map<string, DayWeather>> {
  const q = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    start_date: start,
    end_date: end,
    daily: forecast ? 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' : 'temperature_2m_max,temperature_2m_min,precipitation_sum',
    temperature_unit: 'fahrenheit',
    timezone: 'auto',
  })
  const r = await fetch(`${base}?${q}`)
  if (!r.ok) throw new Error(`Weather lookup failed (${r.status})`)
  const j = (await r.json()) as { daily?: Daily }
  return j.daily ? readDaily(j.daily) : new Map()
}

/** Fills each day's temperatures and rain; returns the days and the place found. */
export async function fillWeather(days: readonly TripDay[], city: string, today: string): Promise<{ days: TripDay[]; place: Place }> {
  const place = await findPlace(city)
  if (!place) throw new Error(`Couldn't find “${city}”. Try the city name only, like “Chicago”.`)
  const horizon = new Date(`${today}T00:00:00Z`)
  horizon.setUTCDate(horizon.getUTCDate() + FORECAST_DAYS)
  const last = horizon.toISOString().slice(0, 10)
  const soon = days.filter((d) => d.date >= today && d.date <= last).map((d) => d.date)
  const later = days.filter((d) => d.date < today || d.date > last).map((d) => d.date)

  const got = new Map<string, DayWeather & { source: 'forecast' | 'last year' }>()
  if (soon.length) for (const [k, v] of await daily(FORECAST, place, soon[0], soon.at(-1)!, true)) got.set(k, { ...v, source: 'forecast' })
  if (later.length) {
    const back = new Map(later.map((d) => [yearBefore(d), d]))
    const keys = [...back.keys()].sort()
    for (const [k, v] of await daily(ARCHIVE, place, keys[0], keys.at(-1)!, false)) {
      const d = back.get(k)
      if (d) got.set(d, { ...v, source: 'last year' })
    }
  }
  const label = place.country ? `${place.name}, ${place.country}` : place.name
  return {
    place,
    days: days.map((d) => {
      const w = got.get(d.date)
      return w ? { ...d, temp_high_f: w.temp_high_f, temp_low_f: w.temp_low_f, rain: w.rain, weather_source: w.source, place: label } : { ...d, place: label }
    }),
  }
}
