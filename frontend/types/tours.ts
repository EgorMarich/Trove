export type TourMeal = 'BB' | 'RO' | 'HB' | 'FB' | 'AI' | 'UAI'
export type TourBadge = 'recommended' | 'hot' | 'sale' | 'new'

export interface TourFlight {
  departureAirport: string
  departureTime: string
  arrivalAirport: string
  arrivalTime: string
  direct: boolean
}

export interface ProviderCapabilities {
  search: boolean
  priceCheck: boolean
  booking: boolean
  redirect: boolean
  details?: boolean
}

export interface Tour {
  id: string
  provider: string
  providerOfferId: string
  inventory?: 'package' | 'hotel'
  operator?: string
  title: string
  hotel: string
  city: string
  destination: string
  countryCode: string
  image: string
  images?: string[]
  hotelId?: string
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
  hotelFacilities?: string[]
  roomTypes?: string[]
  tripAdvisorReviews?: number
}

export interface TourSearchParams {
  search?: string
  departure?: string
  destination?: string
  dateFrom?: string
  dateTo?: string
  guests?: number
  children?: number
  flexible?: '3' | '7'
  priceFrom?: number
  countryIds?: number[]
  priceTo?: number
  rating?: number
  duration?: 'week' | 'medium' | 'long'
  sort?: 'recommended' | 'price' | 'rating' | 'duration'
  order?: 'asc' | 'desc'
  page?: number
  limit?: number
  requestId?: number
  searchId?: string
  stars?: string[]
  meals?: string[]
  cities?: number[]
}

export interface TourSearchResponse {
  items: Tour[]
  total: number
  page: number
  limit: number
  providers?: number
  requestedProviders?: number
  providerStatus?: Array<{ id: string; name: string; ok: boolean; partial?: boolean; capabilities: ProviderCapabilities }>
  requestId?: number
  searchId?: string
  limited?: boolean
  hasMore?: boolean  
}

export interface TourDetailResponse {
  item: Tour
  provider: { id: string; name: string; capabilities: ProviderCapabilities; commerce?: { mode: 'search-only' | 'partner-search' | 'offer-redirect'; nativeCheckout: boolean } }
}

export interface PriceCheckResponse {
  providerId: string
  available: boolean
  price: number
  currency: Tour['currency']
  checkedAt: string
}



export interface OfferDetails {
  status: 'observed' | 'pending' | 'unavailable' | 'error'
  checkedAt: string
  quote?: { amount: number; currency: Tour['currency'] }
  operator?: string
  tourName?: string
  hotelAvailability?: 'available' | 'unavailable' | 'on_request'
  transportIncluded?: boolean
  services?: { name: string }[]
}
