import type { NormalizedTour, TravelProvider } from '../../shared/types/tour'

export const COMPARE_MAX = 3
export const COMPARISON_TTL_SECONDS = 7 * 24 * 60 * 60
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

export function validateOfferIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > COMPARE_MAX) return null
  if (!value.every(id => typeof id === 'string' && OFFER_ID.test(id))) return null
  if (new Set(value).size !== value.length) return null
  return [...value]
}

/** Snapshot only public offer attributes; never accepts prices or URLs from a share request. */
export function toComparisonOffer(tour: NormalizedTour): ComparisonOffer {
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

export async function resolveComparisonOffers(ids: string[], providers: TravelProvider[]) {
  const items = await Promise.all(ids.map(async id => {
    for (const provider of providers) {
      // Booking content belongs to standalone accommodation search, not cross-provider package comparison.
      if (provider.id === 'booking-com') continue
      try {
        const offer = await provider.getOffer(id)
        if (offer?.id === id && offer.inventory !== 'hotel') return toComparisonOffer(offer)
      } catch { /* another source may still have the offer */ }
    }
    return null
  }))
  // Do not silently share an incomplete selection.
  return items.some(item => !item) ? null : items as ComparisonOffer[]
}
