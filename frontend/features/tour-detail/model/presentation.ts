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
    return { label: new Intl.NumberFormat('ru-RU', { style: 'currency', currency: code, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount), full }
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

export function guestLabel(adults: unknown, children: unknown, style: 'short' | 'long' = 'short'): string {
  if (typeof adults !== 'number' || !Number.isInteger(adults) || adults < 1) return ''
  const knownChildren = typeof children === 'number' && Number.isInteger(children) && children >= 0
  if (style === 'long') {
    const rules = new Intl.PluralRules('ru')
    const label = adults + (rules.select(adults) === 'one' ? ' взрослый' : ' взрослых')
    if (!knownChildren || !children) return label
    const form = rules.select(children)
    return label + ', ' + children + (form === 'one' ? ' ребёнок' : form === 'few' ? ' ребёнка' : ' детей')
  }
  return adults + ' взр.' + (knownChildren && children > 0 ? ', ' + children + ' дет.' : '')
}

// Sletat appends its own occupancy string, even when the room name is missing.
export function roomTitle(room: unknown, provider: string) {
  if (typeof room !== 'string') return ''
  return (provider === 'sletat' ? room.replace(/,\s*\d+\s*взр\.(?:\s*\+\s*\d+\s*дет\.)?\s*$/iu, '') : room).trim()
}

export function nightsLabel(n: unknown) {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) return ''
  const form = new Intl.PluralRules('ru').select(n)
  return n + ' ' + (form === 'one' ? 'ночь' : form === 'few' ? 'ночи' : 'ночей')
}

export function distinctLabels(input: unknown, excluded: string[] = []) {
  const seen = new Set(excluded.map(value => value.trim().toLowerCase()))
  const result: string[] = []
  if (Array.isArray(input)) for (const value of input) {
    const name = typeof value === 'string' ? value.trim() : ''
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    result.push(name)
  }
  return result
}

// Inventory flags distinguish surface transport from flight-only information.
export function showFlight(item?: {
  inventory?: string; departure?: string; destination?: string; tourFlags?: string[]
  flight?: { direct?: boolean; departureAirport?: string; arrivalAirport?: string }
} | null, transportIncluded?: boolean) {
  if (!item || item.inventory === 'hotel' || transportIncluded === false) return false
  if (!(item.departure || item.destination)) return false
  const flags = item.tourFlags ?? []
  const air = item.flight?.direct || item.flight?.departureAirport || item.flight?.arrivalAirport
    || flags.some(flag => ['Регулярный рейс', 'Чартер', 'Прямой перелёт'].includes(flag))
  return !!air || !flags.some(flag => ['Автобус', 'Ж/д'].includes(flag))
}

export function mapLinks(lat: unknown, lon: unknown) {
  if (!coordinatesValid(lat, lon) || (lat === 0 && lon === 0)) return null
  const latitude = Number(lat)
  const longitude = Number(lon)
  const bbox = [
    Math.max(-180, longitude - .013), Math.max(-90, latitude - .008),
    Math.min(180, longitude + .013), Math.min(90, latitude + .008),
  ].map(value => value.toFixed(6)).join(',')
  const params = new URLSearchParams({ bbox, layer: 'mapnik', marker: latitude + ',' + longitude })
  return {
    embed: 'https://www.openstreetmap.org/export/embed.html?' + params,
    external: 'https://maps.google.com/?q=' + latitude + ',' + longitude,
  }
}
