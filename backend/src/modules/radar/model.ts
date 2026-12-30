import { createHash } from 'node:crypto'
import type { NormalizedTour } from '../../shared/types/tour'

export type Currency = 'RUB' | 'EUR' | 'USD'
export type PriceBasis = 'full' | 'offer' | 'booking_display'
export type WatchMode = 'observed' | 'scheduled'
export type WatchStatus = 'tracking' | 'unavailable' | 'error' | 'expired'

export interface BookingReference {
  accommodationId: number
  productId: string
  checkin: string
  checkout: string
  adults: number
  currency: Currency
  bookerCountry: string
}

export interface RadarSnapshot {
  hotelId?: string
  hotel: string
  destination: string
  city: string
  image?: string
  departureDate: string
  duration: number
  departure: string
  adults: number
  children: number
  meal: string
  room: string
}

export interface Candidate {
  fingerprint: string
  providerId: 'sletat' | 'booking-com'
  offerId: string
  snapshot: RadarSnapshot
  mode: WatchMode
  reference?: BookingReference
  currency: Currency
  basis: PriceBasis
  amount: number
  observedAt: string
}

export const MAX_WATCHES = 10
export const DEFAULT_THRESHOLD = 5
export const THRESHOLDS = [1, 5, 10] as const
export const OFFER_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
export const WATCH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const currencyOf = (value: unknown): Currency | undefined =>
  value === 'RUB' || value === 'EUR' || value === 'USD' ? value : undefined

export function amountOf(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1e10) return undefined
  const rounded = Math.round(value * 100) / 100
  return rounded > 0 ? rounded : undefined
}

export function travelDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  const dmy = value.match(/^(\d{2})[./](\d{2})[./](\d{4})$/)
  const iso = dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : value
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return
  const parsed = new Date(iso + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : undefined
}
const today = () => new Date().toISOString().slice(0, 10)
const text = (v: unknown, max = 300) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const whole = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const digest = (parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')
function photo(tour: NormalizedTour) {
  for (const candidate of [...(Array.isArray(tour.images) ? tour.images : []), tour.image]) {
    if (typeof candidate !== 'string' || candidate.length > 1500) continue
    try {
      const url = new URL(candidate)
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href
    } catch { /* skip invalid image */ }
  }
}

function observedAt(tour: NormalizedTour) {
  const timestamp = Date.parse(tour.priceUpdatedAt)
  if (Number.isFinite(timestamp) && timestamp <= Date.now() + 60_000) return new Date(timestamp).toISOString()
}

function snapshot(tour: NormalizedTour, date: string, adults: number, children: number): RadarSnapshot {
  return {
    hotel: text(tour.hotel) || text(tour.title) || 'Предложение',
    destination: text(tour.destination), city: text(tour.city), image: photo(tour),
    departureDate: date, duration: tour.duration, departure: text(tour.departure),
    adults, children, meal: text(tour.meal), room: text(tour.room),
  }
}

export function sletatCandidate(tour: NormalizedTour): Candidate | null {
  const date = travelDate(tour.departureDate), at = observedAt(tour), currency = currencyOf(tour.currency)
  const full = amountOf(tour.fullPrice), amount = full ?? amountOf(tour.price)
  if (!OFFER_ID.test(tour.id) || !date || date <= today() || !at || !currency || tour.priceCurrencyConfirmed !== true || !amount || !whole(tour.duration, 1, 365)
      || !whole(tour.adults, 1, 99) || tour.children !== 0
      || !text(tour.providerOfferId) || !text(tour.hotelId) || !text(tour.departure) || !text(tour.destination) || !text(tour.meal) || !text(tour.room)) return null
  const basis = full !== undefined ? 'full' : 'offer'
  const info = snapshot(tour, date, tour.adults, tour.children)
  if (/^[1-9][0-9]{0,9}$/.test(tour.hotelId || '')) info.hotelId = tour.hotelId
  // Do not match a different room, party, itinerary, price basis or currency after a search.
  const fingerprint = digest(['sletat', tour.providerOfferId, tour.hotelId, info.destination, info.city, info.departure, date, info.duration, info.adults, info.children, info.meal, info.room, currency, basis])
  return { fingerprint, providerId: 'sletat', offerId: tour.id, snapshot: info, mode: 'observed', currency, basis, amount, observedAt: at }
}

export function bookingCandidate(tour: NormalizedTour, reference: BookingReference): Candidate | null {
  const at = observedAt(tour), amount = amountOf(tour.price)
  if (!at || !amount || !OFFER_ID.test(tour.id) || !validBookingReference(reference)
      || reference.checkin <= today() || travelDate(tour.departureDate) !== reference.checkin || tour.currency !== reference.currency
      || tour.providerOfferId !== `${reference.accommodationId}:${reference.productId}`
      || tour.duration !== (Date.parse(reference.checkout) - Date.parse(reference.checkin)) / 86400000) return null
  const info = snapshot(tour, reference.checkin, reference.adults, 0)
  const fingerprint = digest(['booking-com', reference.accommodationId, reference.productId, reference.checkin, reference.checkout, reference.adults, reference.currency, reference.bookerCountry, 'booking_display'])
  return { fingerprint, providerId: 'booking-com', offerId: tour.id, snapshot: info, mode: 'scheduled', reference, currency: reference.currency, basis: 'booking_display', amount, observedAt: at }
}

export function validBookingReference(value: unknown): value is BookingReference {
  if (!value || typeof value !== 'object') return false
  const r = value as BookingReference
  return whole(r.accommodationId, 1, Number.MAX_SAFE_INTEGER) && typeof r.productId === 'string' && !!r.productId.trim() && r.productId.length <= 500
    && travelDate(r.checkin) === r.checkin && travelDate(r.checkout) === r.checkout && r.checkout > r.checkin
    && whole(r.adults, 1, 9) && !!currencyOf(r.currency) && typeof r.bookerCountry === 'string' && /^[a-z]{2}$/.test(r.bookerCountry)
}

export type CheckedPrice =
  | { status: 'tracking'; amount: number }
  | { status: 'unavailable' | 'error' }

/** Compare the same product's display price only; never substitute the first room or accommodation-level price. */
export function bookingDisplayPrice(data: unknown, ref: BookingReference, allowMissingCurrency = false): CheckedPrice {
  if (!data || typeof data !== 'object') return { status: 'error' }
  const rows = Array.isArray(data) ? data : [data]
  const matches = rows.filter(row => row && typeof row === 'object' && (row.id === undefined || String(row.id) === String(ref.accommodationId)))
  if (matches.length !== 1) return { status: 'error' }
  const item = matches[0]
  const currency = typeof item.currency === 'string' ? item.currency : item.currency?.booker
  if ((currency === undefined && !allowMissingCurrency) || (currency !== undefined && currency !== ref.currency)) return { status: 'error' }
  if (!Array.isArray(item.products)) return { status: 'error' }
  const products = item.products.filter((product: any) => product && String(product.id) === ref.productId)
  if (products.length === 0) return { status: 'unavailable' }
  if (products.length !== 1) return { status: 'error' }
  const price = products[0].price
  if (!price || (price.currency !== undefined && price.currency !== ref.currency)) return { status: 'error' }
  // Demand v3.2 returns amounts in both accommodation and requested booker currency.
  // Do not fall back to accommodation currency, total, base or another product.
  const amount = amountOf(typeof price.display === 'object' && price.display !== null ? price.display.booker_currency : price.display)
  return amount === undefined ? { status: 'error' } : { status: 'tracking', amount }
}

export function dropFromAnchor(anchor: number, amount: number, threshold: number) {
  if (!amountOf(anchor) || !amountOf(amount) || !THRESHOLDS.includes(threshold as typeof THRESHOLDS[number])) return false
  // Integer cents avoid a float rounding error at the exact threshold.
  const a = Math.round(anchor * 100), b = Math.round(amount * 100)
  return b < a && (a - b) * 100 >= a * threshold
}

/** A new provider observation may advance the clock without inventing a history point. */
export function planObservation(last: number, anchor: number, threshold: number, lastAt: string | Date, amount: number, at: string) {
  if (!amountOf(amount) || !Number.isFinite(Date.parse(at)) || Date.parse(at) <= new Date(lastAt).getTime()) return null
  const changed = amount !== last
  const alert = changed && dropFromAnchor(anchor, amount, threshold)
  return { changed, alert, nextAnchor: alert ? amount : anchor }
}

export type RefreshResult = 'matched' | 'missing' | 'partial' | 'ambiguous' | 'error'

// A search is evidence of a price only for a complete, unambiguous exact match.
export function matchPackagePrices(items: NormalizedTour[]) {
  const prices = new Map<string, number | null>()
  for (const tour of items) {
    const candidate = sletatCandidate(tour)
    if (!candidate) continue
    const {fingerprint, amount} = candidate
    const previous = prices.get(fingerprint)
    prices.set(fingerprint, previous === undefined || previous === amount ? amount : null)
  }
  return prices
}
