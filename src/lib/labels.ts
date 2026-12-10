import type { Occasion } from './engine'

export const OCCASION_SHORT: Record<Occasion, string> = {
  conference: 'Conference',
  date: 'Date',
  dinner: 'Dinner',
  office: 'Office',
  casual: 'Casual',
  travel: 'Travel',
}

export const occasionLabel = (o: string | null | undefined) => (o && o in OCCASION_SHORT ? OCCASION_SHORT[o as Occasion] : (o ?? ''))

/** "Office: Navy blazer + Grey chinos": the outermost indoor piece and the bottom. */
export function outfitName(slots: { jacket?: { name: string }; mid?: { name: string }; top?: { name: string }; bottom?: { name: string } }, occasion: Occasion) {
  const main = slots.jacket ?? slots.mid ?? slots.top
  return `${OCCASION_SHORT[occasion]}: ${[main, slots.bottom].map((i) => i?.name).join(' + ')}`
}

/** "Wed, Dec 9" (or "Today" / "Yesterday" when `today` is given). */
export function dayLabel(d: string, today?: string) {
  if (today) {
    if (d === today) return 'Today'
    const y = new Date(`${today}T12:00:00`)
    y.setDate(y.getDate() - 1)
    const p = (n: number) => String(n).padStart(2, '0')
    if (d === `${y.getFullYear()}-${p(y.getMonth() + 1)}-${p(y.getDate())}`) return 'Yesterday'
  }
  return new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Screens under each tab (the tab stays lit on them; see SubNav). */
export const CLOSET_PATHS = ['/', '/cull', '/gaps']
export const OUTFIT_PATHS = ['/outfits', '/today', '/trips']
