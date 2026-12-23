import type { Tour } from '../../../types/tours'

export const COMPARE_MAX = 3
export const OFFER_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
export const SHARE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface ComparisonOffer {
  id: string
  hotel: string
  city?: string
  destination?: string
  image?: string
  provider?: string
  kind: 'package' | 'hotel' | 'unknown'
  amount?: number
  currency?: 'RUB' | 'EUR' | 'USD'
  priceKind: 'full' | 'offer' | 'unknown'
  priceUpdatedAt?: string
  duration?: number
  departureDate?: string
  departure?: string
  adults?: number
  children?: number
  meal?: string
  room?: string
  stars?: number
  rating?: number
  reviews?: number
  direct?: boolean
}

export interface ComparisonShare {
  id: string
  items: ComparisonOffer[]
  createdAt: string
  expiresAt: string
}

const shortText = (value: unknown, max = 220) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined
const positive = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
const count = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : undefined
const validCurrency = (v: unknown): ComparisonOffer['currency'] => v === 'RUB' || v === 'EUR' || v === 'USD' ? v : undefined
function safePhoto(value: unknown) {
  if (typeof value !== 'string' || value.length > 1500) return undefined
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined
  } catch { return undefined }
}
function hotelStars(tags: unknown) {
  for (const tag of Array.isArray(tags) ? tags : []) {
    if (typeof tag !== 'string') continue
    const raw = tag.trim()
    const match = raw.match(/^([1-5])\s*(?:\*|★|зв[её]зд(?:а|ы)?|stars?)?$/i)
    if (match) return Number(match[1])
    if (/^★{1,5}$/.test(raw)) return raw.length
  }
  return undefined
}

/** Public offer attributes needed by the local comparison. */
export function toComparisonOffer(tour: Tour): ComparisonOffer {
  const provider = shortText(tour.provider)
  const kind = provider?.toLowerCase() === 'sletat' ? 'package' : provider?.toLowerCase() === 'booking.com' || tour.departure === 'Отель' ? 'hotel' : 'unknown'
  const currency = validCurrency(tour.currency)
  const full = positive(tour.fullPrice)
  const amount = currency ? full ?? positive(tour.price) : undefined
  const updated = typeof tour.priceUpdatedAt === 'string' && Number.isFinite(Date.parse(tour.priceUpdatedAt)) ? new Date(tour.priceUpdatedAt).toISOString() : undefined
  return {
    id: tour.id,
    hotel: shortText(tour.hotel) || shortText(tour.title) || 'Тур',
    city: shortText(tour.city), destination: shortText(tour.destination),
    image: [...(Array.isArray(tour.images) ? tour.images : []), tour.image].map(safePhoto).find(Boolean),
    provider, kind,
    amount, currency, priceKind: amount === undefined ? 'unknown' : full !== undefined ? 'full' : 'offer',
    priceUpdatedAt: updated,
    duration: count(tour.duration, 1, 365),
    departureDate: shortText(tour.departureDate, 80), departure: shortText(tour.departure),
    adults: count(tour.adults, 1, 99), children: count(tour.children, 0, 99),
    meal: shortText(tour.meal), room: shortText(tour.room, 300),
    stars: hotelStars(tour.tags), rating: positive(tour.rating), reviews: count(tour.reviews, 0, Number.MAX_SAFE_INTEGER),
    direct: kind === 'package' && typeof tour.flight?.direct === 'boolean' ? tour.flight.direct : undefined,
  }
}


/** Validate historic local storage and public share responses before rendering. */
export function restoreSelection(value: unknown): ComparisonOffer[] {
  if (!Array.isArray(value)) return []
  const result: ComparisonOffer[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !OFFER_ID.test(raw.id) || result.some(item => item.id === raw.id)) continue
    if (!shortText(raw.hotel)) continue
    const currency = validCurrency(raw.currency)
    const amount = currency ? positive(raw.amount) : undefined
    const priceKind = amount === undefined ? 'unknown' : raw.priceKind === 'full' ? 'full' : 'offer'
    result.push({
      id: raw.id, hotel: shortText(raw.hotel)!,
      city: shortText(raw.city), destination: shortText(raw.destination), image: safePhoto(raw.image),
      provider: shortText(raw.provider), kind: raw.kind === 'package' || raw.kind === 'hotel' ? raw.kind : 'unknown',
      amount, currency, priceKind,
      priceUpdatedAt: typeof raw.priceUpdatedAt === 'string' && Number.isFinite(Date.parse(raw.priceUpdatedAt)) ? new Date(raw.priceUpdatedAt).toISOString() : undefined,
      duration: count(raw.duration, 1, 365), departureDate: shortText(raw.departureDate, 80), departure: shortText(raw.departure),
      adults: count(raw.adults, 1, 99), children: count(raw.children, 0, 99),
      meal: shortText(raw.meal), room: shortText(raw.room, 300),
      stars: count(raw.stars, 1, 5), rating: positive(raw.rating), reviews: count(raw.reviews, 0, Number.MAX_SAFE_INTEGER),
      direct: raw.kind === 'package' && typeof raw.direct === 'boolean' ? raw.direct : undefined,
    })
    if (result.length === COMPARE_MAX) break
  }
  return result
}

export function changeSelection(items: ComparisonOffer[], offer: ComparisonOffer) {
  if (items.some(item => item.id === offer.id)) return { items: items.filter(item => item.id !== offer.id), action: 'removed' as const }
  if (items.length >= COMPARE_MAX) return { items, action: 'full' as const }
  return { items: [...items, offer], action: 'added' as const }
}

export function canComparePrice(items: ComparisonOffer[]) {
  if (items.length < 2) return false
  const first = items[0]!
  // No FX assumptions, accommodation/package mixing, per-person assumptions, or comparisons of unknown child ages.
  return items.every(item => item.kind === 'package' && item.priceKind === 'full' && !!positive(item.amount)
    && !!item.currency && item.currency === first.currency && !!item.adults && item.adults === first.adults && item.children === 0)
}

export function cheapestOffer(items: ComparisonOffer[]) {
  if (!canComparePrice(items)) return null
  const sorted = [...items].sort((a, b) => a.amount! - b.amount!)
  const first = sorted[0]!, second = sorted[1]!
  return first.amount === second.amount ? null : { id: first.id, difference: second.amount! - first.amount! }
}

export function pricePerNight(item: ComparisonOffer) {
  if (item.kind !== 'package' || item.priceKind !== 'full' || !item.amount || !item.duration || !item.adults || item.children !== 0 || !item.currency) return undefined
  return item.amount / item.duration
}

export function formatComparisonPrice(amount?: number, currency?: ComparisonOffer['currency']) {
  return amount !== undefined && currency ? new Intl.NumberFormat('ru-RU', { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount) : 'Уточняется'
}
