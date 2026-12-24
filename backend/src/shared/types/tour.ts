export type TourMeal = string
export type TourBadge = 'recommended' | 'hot' | 'sale' | 'new'

export interface TourFlight {
  departureAirport: string
  departureTime: string
  arrivalAirport: string
  arrivalTime: string
  direct: boolean
}

export interface SearchResult {
  items: NormalizedTour[]
  requestId: number
  page: number
  hasMore: boolean
  /** Provider returned an incomplete search, including timed-out operators. */
  partial?: boolean
}

export interface HotelFacilitiesData {
  facilities?: Array<{ id: number; name: string }>
  groups?: Array<{ id: number; name: string }>
  hotelFacilities?: Array<{ facilities: Array<{ facilityId: number; groupId: number; hit: any }> }>
}

export interface NormalizedTour {
  id: string
  provider: string
  providerOfferId: string
  inventory?: 'package' | 'hotel'
  operator?: string
  title: string
  hotel: string
  hotelId?: string 
  city: string
  destination: string
  countryCode: string
  images?: string[]
  image?: string
  rating: number
  reviews: number
  duration: number
  departureDate: string
  departure: string
  price: number
  oldPrice?: number
  currency: 'RUB' | 'EUR' | 'USD'
  meal: TourMeal
  room: string
  flight: TourFlight
  badge?: TourBadge
  tags: string[]
  troveScore: number
  reasons: string[]
  sourceUrl?: string
  bookingUrl?: string
  priceUpdatedAt: string
  fullPrice?: number
  /** True only when a provider explicitly supplied a supported currency. */
  priceCurrencyConfirmed?: boolean
  adults?: number
  children?: number
  description?: string
  mealDescription?: string
  roomDescription?: string
  services?: string[]
  tourFlags?: string[]
  tourUrl?: string
  tripAdvisorRating?: number
  latitude?: number
  longitude?: number
  phone?: string
  beachLine?: number
  tripAdvisorReviews?: number
  roomTypes?: string[]
  hotelFacilities?: string[]
  popularity?: number
}

export interface SearchParams {
  search?: string
  departure?: string
  destination?: string
  dateFrom?: string
  dateTo?: string
  guests?: number
  priceFrom?: number
  priceTo?: number
  page?: number
  requestId?: number
  searchId?: string
  rating?: number
  duration?: 'week' | 'medium' | 'long'
  countries?: string[]
  countryIds?: number[]  
  sort?: 'recommended' | 'price' | 'rating' | 'duration'
  order?: 'asc' | 'desc'
  limit?: number
  stars?: string[] 
  meals?: string[]  
  cities?: number[]
}

export interface OfferDetails {
  status: 'observed' | 'pending' | 'unavailable' | 'error'
  checkedAt: string
  quote?: { amount: number; currency: NormalizedTour['currency'] }
  operator?: string
  tourName?: string
  hotelAvailability?: 'available' | 'unavailable' | 'on_request'
  transportIncluded?: boolean
  services?: Array<{ name: string }>
}

export interface ProviderCapabilities {
  search: boolean
  priceCheck: boolean
  booking: boolean
  redirect: boolean
  details?: boolean
}

export interface TravelProvider {
  readonly capabilities: ProviderCapabilities
  readonly id: string
  readonly name: string
  search(params: SearchParams): Promise<SearchResult | NormalizedTour[]> 
  getOffer(id: string): Promise<NormalizedTour | null>
  getDetails?(id: string): Promise<OfferDetails | null>
  checkPrice(id: string): Promise<{ available: boolean; price: number; currency: NormalizedTour['currency']; checkedAt: string } | null>
}


export interface BookingRequest {
  offerId: string
  customer: {
    firstName: string
    lastName: string
    email: string
    phone?: string
    address?: { country: string; city: string; address: string; zip?: string }
  }
  providerPreviewToken?: string
}

export interface BookingProviderPreview {
  token: string
  totalPrice: number
  currency: string
  expiresAt: string
  payment?: unknown
  policies?: unknown
  requestId?: string
}

export interface BookingResult {
  providerId: string
  mode: 'redirect' | 'booking'
  status: 'created' | 'redirect'
  bookingId?: string
  providerRequestId?: string
  redirectUrl?: string
}

export interface BookingProvider {
  readonly id: string
  readonly capabilities: ProviderCapabilities
  previewBooking?(request: BookingRequest): Promise<BookingProviderPreview>
  createBooking(request: BookingRequest): Promise<BookingResult>
  reconcileBooking?(providerOrderId: string): Promise<{ status: 'confirmed' | 'cancelled' | 'pending' | 'not_found'; providerRequestId?: string }>
  getBookingRedirect(offer: NormalizedTour): Promise<string | null>
}


