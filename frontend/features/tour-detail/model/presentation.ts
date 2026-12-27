/** Presentation helpers for the offer detail page only. */
export function webUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const url = new URL(value.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.href
      : ''
  } catch {
    return ''
  }
}

export function tourPhotos(images: unknown, image: unknown): string[] {
  return [...new Set([...(Array.isArray(images) ? images : []), image].map(webUrl).filter(Boolean))]
}

export function offerPrice(fullPrice: unknown, price: unknown, currency: unknown) {
  const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
  const full = valid(fullPrice)
  const amount = full ? fullPrice : valid(price) ? price : null
  if (amount === null) return { label: 'Цена уточняется', full: false }
  const code = typeof currency === 'string' ? currency.trim().toUpperCase() : ''
  const display = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(amount)
  if (!/^[A-Z]{3}$/.test(code)) return { label: display + (code ? ' ' + code : ''), full }
  try {
    return { label: new Intl.NumberFormat('ru-RU', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(amount), full }
  } catch {
    return { label: display + ' ' + code, full }
  }
}

const meals: Record<string, string> = {
  AI: 'Всё включено', UAI: 'Ультра всё включено', BB: 'Завтраки',
  HB: 'Полупансион', FB: 'Полный пансион', RO: 'Без питания',
  'all-inclusive': 'Всё включено', breakfast: 'Завтраки',
  'half-board': 'Полупансион', 'full-board': 'Полный пансион',
  'room-only': 'Без питания',
}

export function mealName(meal: unknown): string {
  if (typeof meal !== 'string' || !meal.trim()) return ''
  const value = meal.trim()
  return Object.hasOwn(meals, value) ? meals[value] : value
}

export function priceDate(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function coordinatesValid(lat: unknown, lon: unknown): boolean {
  return typeof lat === 'number' && typeof lon === 'number'
    && Number.isFinite(lat) && Number.isFinite(lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

// Keep navigation stable when images are removed after a failed request.
export function galleryIndex(index: number, delta: number, count: number): number {
  return count > 0 ? ((index + delta) % count + count) % count : 0
}

export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0
  return dx < 0 ? 1 : -1
}

export function checkedQuote(details: { status?: string; checkedAt?: string; quote?: { amount: number; currency: string } } | null) {
  const quote = details?.quote
  if (details?.status !== 'observed' || !quote || !Number.isFinite(quote.amount) || quote.amount <= 0 || !/^[A-Z]{3}$/.test(quote.currency)) return null
  return { label: offerPrice(undefined, quote.amount, quote.currency).label, checkedAt: priceDate(details.checkedAt) }
}

export function guestLabel(adults: unknown, children: unknown): string {
  if (typeof adults !== 'number' || !Number.isInteger(adults) || adults < 1) return ''
  const knownChildren = typeof children === 'number' && Number.isInteger(children) && children >= 0
  return adults + ' взр.' + (knownChildren && children > 0 ? ', ' + children + ' дет.' : '')
}
