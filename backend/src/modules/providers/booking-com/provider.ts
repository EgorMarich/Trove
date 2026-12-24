import type { BookingProvider, BookingProviderPreview, BookingRequest, BookingResult, NormalizedTour, SearchParams, TravelProvider } from '../../../shared/types/tour'
import { BookingComOrdersClient } from './orders'
import { bookingCandidate, bookingDisplayPrice, currencyOf, validBookingReference, type BookingReference, type CheckedPrice } from '../../radar/model'

import { createHash } from 'node:crypto'
import { OfferCache } from '../offer-cache'
import { bookingConfig } from './config'
import { travelDate } from '../../radar/model'

export function bookingComConfigured() { return bookingConfig().configured }
export function bookingComNativeBookingConfigured() { return bookingConfig().nativeBooking }

function localized(value: any): string {
  if (typeof value === 'string') return value
  return value?.['ru'] || value?.['ru-ru'] || value?.['en-gb'] || value?.['en-us'] || ''
}
function httpsUrl(value: unknown) {
  if (typeof value !== 'string') return undefined
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined } catch { return undefined }
}
function mealValue(product: any): string {
  const plan = String(product?.policies?.meal_plan?.plan || '').toLowerCase()
  return ({ no_plan: 'RO', breakfast: 'BB', half_board: 'HB', full_board: 'FB', all_inclusive: 'AI' } as Record<string,string>)[plan] || ''
}
function propertyPhotos(property: any): string[] {
  return Array.isArray(property?.photos) ? property.photos.flatMap((photo: any) => {
    const url = httpsUrl(photo?.url?.large || photo?.url?.standard || photo?.url?.original || photo?.url)
    return url ? [url] : []
  }).slice(0, 20) : []
}
type CachedOffer = { offer: NormalizedTour; accommodationId: number; dateFrom: string; dateTo: string; guests: number; productId: string; radar: BookingReference }

export class BookingComProvider implements TravelProvider, BookingProvider {
  readonly id = 'booking-com'
  readonly name = 'Booking.com'
  get enabled() { return bookingComConfigured() }
  get capabilities() { return { search: true, priceCheck: true, booking: bookingComNativeBookingConfigured(), redirect: true } }
  private readonly cache = new OfferCache<CachedOffer>()
  private readonly ordersClient = new BookingComOrdersClient()

  async search(params: SearchParams): Promise<NormalizedTour[]> {
    const cfg = bookingConfig()
    if (!cfg.configured) throw new Error('BOOKING_NOT_CONFIGURED')
    const city = cfg.cityId(params.destination)
    if (!city) throw new Error('BOOKING_CITY_NOT_MAPPED')
    const dateFrom = travelDate(params.dateFrom), dateTo = travelDate(params.dateTo)
    const guests = params.guests ?? 2
    const currency = currencyOf(cfg.currency)!
    if (!dateFrom || !dateTo || dateFrom < new Date().toISOString().slice(0,10) || dateTo <= dateFrom || !Number.isInteger(guests) || guests < 1 || guests > 9) throw new Error('BOOKING_INVALID_STAY')
    const response = await this.request('/accommodations/search', {
      booker: { country: cfg.bookerCountry, platform: 'desktop' }, checkin: dateFrom, checkout: dateTo,
      city, currency, extras: ['products', 'extra_charges'], guests: { number_of_adults: guests, number_of_rooms: 1 }, rows: 20,
    })
    if (!Array.isArray(response?.data)) throw new Error('BOOKING_INVALID_SEARCH_RESPONSE')
    const ids = [...new Set<number>(response.data.map((item: any) => Number(item?.id)).filter((id: number) => Number.isSafeInteger(id) && id > 0))]
    if (!ids.length) return []
    // Fetch property content separately; search supplies inventory/pricing, not names and photos.
    const details = await this.request('/accommodations/details', { accommodations: ids, extras: ['description', 'photos', 'rooms'], languages: ['ru', 'en-gb'] })
    if (!Array.isArray(details?.data)) throw new Error('BOOKING_INVALID_DETAILS_RESPONSE')
    const properties = new Map<number, any>(details.data.map((property: any) => [Number(property.id), property]))
    const offers: NormalizedTour[] = []
    for (const item of response.data) {
      const accommodationId = Number(item?.id), property = properties.get(accommodationId)
      const title = localized(property?.name)
      if (!title || !Array.isArray(item?.products)) continue
      for (const product of item.products) {
        if (product.inventory?.type === 'net') continue // Net rates require a different commercial/pricing flow.
        const productId = typeof product.id === 'string' ? product.id : ''
        const ref: BookingReference = { accommodationId, productId, checkin: dateFrom, checkout: dateTo, adults: guests, currency, bookerCountry: cfg.bookerCountry }
        if (!validBookingReference(ref)) continue
        // One room must cover the complete requested party; no partial product quote.
        if (product.number_of_adults !== guests || (Array.isArray(product.children) && product.children.length)) continue
        const quote = bookingDisplayPrice(item, ref)
        if (quote.status !== 'tracking') continue
        const images = propertyPhotos(property)
        const room = Array.isArray(property?.rooms) ? property.rooms.find((r: any) => String(r.id) === String(product.room)) : undefined
        const url = httpsUrl(item?.url?.web || item?.url)
        const id = 'booking-' + accommodationId + '-' + createHash('sha256').update(JSON.stringify(ref)).digest('hex').slice(0, 32)
        const offer: NormalizedTour = {
          id, provider: this.name, providerOfferId: `${accommodationId}:${productId}`, inventory: 'hotel', hotelId: String(accommodationId),
          title, hotel: title, city: params.destination || '', destination: params.destination || '',
          countryCode: String(property.location?.country || '').toUpperCase(), image: images[0], images,
          rating: Number(property.rating?.review_score) || 0, reviews: Number(property.rating?.number_of_reviews) || 0,
          duration: (Date.parse(dateTo) - Date.parse(dateFrom)) / 86400000, departureDate: dateFrom, departure: '',
          price: quote.amount, currency, priceCurrencyConfirmed: true, adults: guests, children: 0,
          meal: mealValue(product), room: localized(room?.name),
          flight: { departureAirport: '', departureTime: '', arrivalAirport: '', arrivalTime: '', direct: false },
          tags: ['Отель'], troveScore: 0, reasons: [], sourceUrl: url, bookingUrl: url,
          priceUpdatedAt: new Date().toISOString(), description: localized(property.description?.text),
          latitude: property.location?.coordinates?.latitude, longitude: property.location?.coordinates?.longitude,
        }
        this.cache.set(id, { offer, accommodationId, dateFrom, dateTo, guests, productId, radar: ref })
        offers.push(offer)
      }
    }
    return offers
  }

  async getOffer(id: string) { return this.cache.get(id)?.offer ?? null }
  async getBookingRedirect(offer: NormalizedTour) { return this.cache.get(offer.id)?.offer.bookingUrl ?? null }
  async checkPrice(id: string) {
    const cached = this.cache.get(id)
    if (!cached || !this.enabled) return null
    const result = await this.checkRadarPrice(cached.radar)
    if (result.status !== 'tracking') return null // No fabricated price for an unavailable product.
    return { available: true, price: result.amount, currency: cached.radar.currency, checkedAt: new Date().toISOString() }
  }
  getRadarCandidate(id: string, seenAt: string) {
    const cached = this.cache.get(id)
    return cached?.offer.priceUpdatedAt === seenAt ? bookingCandidate(cached.offer, cached.radar) : null
  }
  async checkRadarPrice(ref: BookingReference): Promise<CheckedPrice> {
    if (!this.enabled || !validBookingReference(ref)) return { status: 'error' }
    const response = await this.request('/accommodations/availability', {
      accommodations: [ref.accommodationId],
      booker: { country: ref.bookerCountry, platform: 'desktop' }, checkin: ref.checkin, checkout: ref.checkout,
      currency: ref.currency, guests: { number_of_adults: ref.adults, number_of_rooms: 1 }, extras: ['extra_charges'],
    })
    return bookingDisplayPrice(response?.data, ref)
  }

  async previewBooking(request: BookingRequest): Promise<BookingProviderPreview> {
    const cached=this.cache.get(request.offerId)
    if(!cached) throw new Error('OFFER_NOT_FOUND')
    const preview=await this.ordersClient.preview({
      accommodationId:cached.accommodationId,
      checkin:cached.dateFrom,
      checkout:cached.dateTo,
      productId:cached.productId,
      adults:cached.guests,
      country:cached.radar.bookerCountry,
      currency:cached.radar.currency,
    })
    return preview
  }

  async createBooking(request: BookingRequest): Promise<BookingResult> {
    if(!request.providerPreviewToken) throw new Error('PROVIDER_PREVIEW_REQUIRED')
    const cached=this.cache.get(request.offerId)
    if(!cached) throw new Error('OFFER_NOT_FOUND')
    const timing=process.env.BOOKING_PAYMENT_TIMING || 'pay_at_property'
    const method=process.env.BOOKING_PAYMENT_METHOD || 'pay_at_property'
    if(timing === 'pay_online_now' && !process.env.BOOKING_PAYMENT_METHOD) throw new Error('BOOKING_PROVIDER_PAYMENT_METHOD_REQUIRED')
    const result=await this.ordersClient.create({
      orderToken:request.providerPreviewToken,
      label:`trove:${request.offerId}`,
      productId:cached.productId,
      guest:{name:`${request.customer.firstName} ${request.customer.lastName}`.trim(),email:request.customer.email,phone:request.customer.phone,address:request.customer.address},
      paymentTiming:timing,
      paymentMethod:method,
    })
    if (result.status !== 'created') throw new Error('BOOKING_ORDER_NOT_CONFIRMED')
    return {providerId:this.id,mode:'booking',status:'created',bookingId:result.providerOrderId,providerRequestId:result.providerRequestId}
  }

  async reconcileBooking(providerOrderId:string){
    return this.ordersClient.details(providerOrderId)
  }

  private async request(path: string, body: Record<string, unknown>) {
    const cfg = bookingConfig()
    if (!cfg.configured) throw new Error('BOOKING_NOT_CONFIGURED')
    const response = await fetch(`${cfg.baseUrl}${path}`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.BOOKING_API_KEY}`, 'Content-Type': 'application/json', 'X-Affiliate-Id': String(process.env.BOOKING_AFFILIATE_ID) },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15_000), redirect: 'error',
    }).catch(() => { throw new Error('BOOKING_TRANSPORT_FAILED') })
    if (!response.ok) throw new Error(`BOOKING_API_${response.status}`)
    return response.json() as Promise<any>
  }
}
