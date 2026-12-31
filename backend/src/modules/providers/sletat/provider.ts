import type { NormalizedTour, OfferDetails, SearchParams, SearchResult, TravelProvider } from '../../../shared/types/tour'
import { loadCountries, loadMeals, loadStars } from './dict'
import { OfferCache } from '../offer-cache'
import { loadState, parseActualization, positiveAmount, referenceFromRow, sletatCurrency, type SletatReference } from './protocol'

const BASE = 'https://module.sletat.ru/Main.svc'
const PAGE_SIZE = 200
const MAX_IMAGES = 30

const HEADERS = {
  Referer: 'https://sletat.ru/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
} as const

const IDX = {
  tourId: 0,
  sourceId: 1,
  countryId: 30,
  hotelUrl: 2,
  hotelId: 3,
  hotelFullName: 6,
  hotelName: 7,
  starName: 8,
  roomName: 9,
  mealName: 10,
  roomType: 11,
  departDate: 12,
  returnDate: 13,
  nights: 14,
  priceRaw: 15,
  adults: 16,
  kids: 17,
  operator: 18,
  resortName: 19,
  countryName: 31,
  cityFromName: 33,
  price: 42,
  currency: 43,
  rating: 35,
  mealDescription: 36,
  roomDescription: 37,
  description: 38,
  photosCount: 46,
  tourUrl: 47,
  originalName: 48,
  flags: 69,
  beachLine: 87,
  fullPrice: 88,
  tripAdvisorRating: 89,
  tripAdvisorReviews: 90,
  roomTypes: 91,
  latitude: 92,
  longitude: 93,
  phone: 94,
  services: 95,
  popularity: 96,
} as const

type RawTour = unknown[]

export interface HotelFacilitiesData {
  facilities?: Array<{ id: number; name: string }>
  groups?: Array<{ id: number; name: string }>
  hotelFacilities?: Array<{
    hotelId?: number
    facilities?: Array<{ facilityId: number; groupId: number; hit: unknown }>
  }>
}

const SERVICE_MAP: Record<number, string> = {
  3: 'Страховка',
  7: 'Трансфер',
  8: 'Экскурсии',
  11: 'Виза',
  12: 'Страховка от невыезда',
  17: 'Страхование ТО',
  18: 'Услуги гида',
  20: 'Топливный сбор',
}

const FLAG_MAP: Array<[number, string]> = [
  [2, 'Мгновенное подтверждение'],
  [8, 'Раннее бронирование'],
  [16, 'Позднее бронирование'],
  [32, 'Скидка'],
  [64, 'VIP'],
  [128, 'Доступно в кредит'],
  [512, 'С подарком'],
  [16384, 'Промо-цена'],
  [32768, 'Регулярный рейс'],
  [65536, 'Чартер'],
  [131072, 'Автобус'],
  [262144, 'Ж/д'],
  [524288, 'Прямой перелёт'],
]

function buildImages(hotelId: unknown, photosCount: number): string[] {
  if (!hotelId) return []
  const count = Math.max(1, Math.min(photosCount || 1, MAX_IMAGES))
  return Array.from(
    { length: count },
    (_, i) => `https://hotels.sletat.ru/i/p/${hotelId}_${i}_600_600_1.jpg`,
  )
}

function mapTour(
  row: RawTour,
  countryName: string,
  departureCity: string,
  hotelFacilities?: HotelFacilitiesData | null,
  operator?: string,
): NormalizedTour {
  const price =
    positiveAmount(row[IDX.price]) ?? positiveAmount(row[IDX.priceRaw]) ?? 0
  const nights = Number(row[IDX.nights]) || 0
  const adults = Number(row[IDX.adults]) || 2
  const kids = Number(row[IDX.kids]) || 0
  const hotelId = row[IDX.hotelId]
  const photosCount = Number(row[IDX.photosCount]) || 0
  const images = buildImages(hotelId, photosCount)
  const rating10 = Number(row[IDX.rating]) || 0

  // Услуги тура (id → название)
  const serviceIds = Array.isArray(row[IDX.services]) ? (row[IDX.services] as number[]) : []
  const services = serviceIds.map((id) => SERVICE_MAP[id]).filter(Boolean) as string[]

  // Флаги тура
  const flags = Number(row[IDX.flags]) || 0
  const tourFlags = FLAG_MAP.filter(([bit]) => (flags & bit) !== 0).map(([, label]) => label)

  // Удобства отеля — фильтруем по hotelId, а не [0]
  const hotelIdNum = Number(hotelId)
  const hotelBlock = hotelFacilities?.hotelFacilities?.find((h) => Number(h.hotelId) === hotelIdNum)

  const facilityNames: string[] = []
  if (hotelBlock?.facilities?.length && hotelFacilities?.facilities?.length) {
    const byId = new Map(hotelFacilities.facilities.map((f) => [f.id, f.name]))
    for (const f of hotelBlock.facilities) {
      const name = byId.get(f.facilityId)
      if (name) facilityNames.push(name)
    }
  }

  // Типы размещения
  const roomTypes = Array.isArray(row[IDX.roomTypes])
    ? (row[IDX.roomTypes] as string[])
    : []

  return {
    id: `sletat-${row[IDX.sourceId]}-${row[IDX.tourId]}`,
    inventory: 'package',
    operator,
    provider: 'Sletat',
    providerOfferId: `${row[IDX.sourceId]}:${row[IDX.tourId]}`,
    hotelId: String(hotelId ?? ''),
    title: String(row[IDX.hotelName] ?? ''),
    hotel: String(row[IDX.hotelName] ?? ''),
    city: String(row[IDX.resortName] ?? ''),
    destination: countryName,
    countryCode: '',
    image: images[0] ?? '',
    images,
    rating: rating10,
    reviews: Number(row[IDX.tripAdvisorReviews]) || 0,
    duration: nights,
    departureDate: String(row[IDX.departDate] ?? ''),
    departure: departureCity,
    price,
    currency: sletatCurrency(row[IDX.currency]) ?? 'RUB',
    meal: String(row[IDX.mealName] ?? ''),
    room: `${row[IDX.roomName] ?? ''}, ${adults} взр.${kids ? ` + ${kids} дет.` : ''}`.trim(),
    flight: {
      departureAirport: '',
      departureTime: '',
      arrivalAirport: '',
      arrivalTime: '',
      direct: Boolean(flags & 524288),
    },
    tags: [String(row[IDX.starName] ?? '')].filter(Boolean),
    troveScore: 0,
    reasons: [],
    priceUpdatedAt: new Date().toISOString(),
    fullPrice: positiveAmount(row[IDX.fullPrice]),
    priceCurrencyConfirmed: !!sletatCurrency(row[IDX.currency]),
    adults: row[IDX.adults] !== null && row[IDX.adults] !== undefined && String(row[IDX.adults]).trim() !== '' && Number.isInteger(Number(row[IDX.adults])) && Number(row[IDX.adults]) > 0 ? Number(row[IDX.adults]) : undefined,
    children: row[IDX.kids] !== null && row[IDX.kids] !== undefined && String(row[IDX.kids]).trim() !== '' && Number.isInteger(Number(row[IDX.kids])) && Number(row[IDX.kids]) >= 0 ? Number(row[IDX.kids]) : undefined,
    description: String(row[IDX.description] ?? ''),
    mealDescription: String(row[IDX.mealDescription] ?? ''),
    roomDescription: String(row[IDX.roomDescription] ?? ''),
    services,
    tourFlags,
    tourUrl: String(row[IDX.tourUrl] ?? ''),
    tripAdvisorRating: Number(row[IDX.tripAdvisorRating]) || undefined,
    tripAdvisorReviews: Number(row[IDX.tripAdvisorReviews]) || 0,
    latitude: row[IDX.latitude] ? Number(row[IDX.latitude]) : undefined,
    longitude: row[IDX.longitude] ? Number(row[IDX.longitude]) : undefined,
    phone: String(row[IDX.phone] ?? ''),
    beachLine: Number(row[IDX.beachLine]) || 0,
    roomTypes,
    hotelFacilities: facilityNames,
    popularity: Number(row[IDX.popularity]) || 0,
  }
}

export class SletatProvider implements TravelProvider {
  readonly id = 'sletat'
  readonly name = 'Sletat'
  get enabled() { return Boolean(this.login && this.password) }
  get capabilities() { return { search: true, priceCheck: false, booking: false, redirect: false, details: this.enabled && process.env.SLETAT_ACTUALIZATION_ENABLED === 'true' } }

  private readonly cache = new OfferCache<{ offer: NormalizedTour; unique:boolean; reference?: SletatReference }>()
  private readonly detailsCache = new OfferCache<OfferDetails>(60_000, 500)
  private readonly inflight = new Map<string, Promise<OfferDetails>>()

  constructor(
    private readonly login: string,
    private readonly password: string,
  ) {}

  async search(params: SearchParams): Promise<SearchResult> {
    return this.fetchTours(params)
  }

  // Background reads must not evict, re-date or replace a visitor's cached offer.
  async radarSearch(params: SearchParams, nights: number, hotelId?: string) {
    return this.fetchTours(params, { nights, hotelId })
  }

  async smartSearch(params: SearchParams, nights: number, maxNights: number) {
    return this.fetchTours(params, { nights, maxNights })
  }

  // Only an explicit open from Radar can promote an exact result into the
  // public detail cache. A background refresh must never replace a quote.
  async restorePackage(params:SearchParams,nights:number,hotelId:string|undefined,exact:(item:NormalizedTour)=>boolean) {
    const result=await this.fetchTours(params,{nights,hotelId,exact})
    return result.items[0] ?? null
  }

  private async fetchTours(params: SearchParams, refresh?: { nights: number; maxNights?: number; hotelId?: string; exact?:(item:NormalizedTour)=>boolean }): Promise<SearchResult> {
    const [countries, stars, meals] = await Promise.all([
      loadCountries(this.login, this.password),
      loadStars(this.login, this.password),
      loadMeals(this.login, this.password),
    ])

    const destinationCountryId = params.destination
      ? [...countries].find(([, name]) => name.toLowerCase() === params.destination!.trim().toLowerCase())?.[0]
      : undefined
    if (params.destination && !destinationCountryId && !params.countryIds?.length) throw new Error('SLETAT_UNKNOWN_DESTINATION')
    const searchCountryId = params.countryIds?.[0] ?? destinationCountryId ?? 0
    if (searchCountryId && !countries.has(searchCountryId)) throw new Error('Unknown country')
    const searchCountryName = countries.get(searchCountryId) ?? 'Неизвестная страна'
    const searchDeparture = params.departure || 'Москва'

    const requestId = params.requestId
      ? Number(params.requestId)
      : await this.startSearch({ ...params, countryIds: searchCountryId ? [searchCountryId] : [] }, stars, meals, refresh)

    const page = params.page ?? 1
    const state = await this.waitForSearch(requestId)
    const { aaData, hotelFacilities } = await this.readResults(requestId, page)
    const items = aaData.filter(row => Array.isArray(row) && positiveAmount(row[IDX.price]) && sletatCurrency(row[IDX.currency]) && /^\d+$/.test(String(row[IDX.sourceId])) && /^\d+$/.test(String(row[IDX.tourId]))).map(row => {
      const offer = mapTour(row, countries.get(Number(row[IDX.countryId])) || String(row[IDX.countryName] || searchCountryName), String(row[IDX.cityFromName] || searchDeparture), hotelFacilities, state.names.get(String(row[IDX.sourceId])))
      return {offer,reference:referenceFromRow(row,requestId)}
    })
    if (refresh?.exact) {
      const match=refresh.exact
      const found=items.filter(entry=>match(entry.offer))
      const entry=found[0]
      const unique=entry && items.filter(x=>x.offer.id===entry.offer.id).length===1
      if (!state.complete || state.partial || found.length!==1 || !unique)
        return {items:[],requestId,page,hasMore:false}
      this.cache.set(entry.offer.id,{...entry,unique:true})
      return {items:[entry.offer],requestId,page,hasMore:false}
    }
    if (!refresh) {
      const ids=new Set<string>()
      for (const entry of items) {
        this.cache.set(entry.offer.id,{...entry,unique:!ids.has(entry.offer.id)})
        ids.add(entry.offer.id)
      }
    }
    return { items:items.map(entry=>entry.offer), requestId, page, hasMore: aaData.length >= PAGE_SIZE, partial: !state.complete || state.partial }
  }

  recentPackages() {
    return this.cache.recent(500).filter(entry=>entry.unique).map(entry=>entry.offer)
  }

  async getOffer(id: string) { return this.cache.get(id)?.offer ?? null }

  async getDetails(id: string): Promise<OfferDetails | null> {
    if (!this.capabilities.details) return null
    const ref = this.cache.get(id)?.reference
    if (!ref) return null
    const key = `${id}:${ref.requestId}`
    const cached = this.detailsCache.get(key)
    if (cached) return cached
    const existing = this.inflight.get(key)
    if (existing) return existing
    const request = (async () => {
      const payload = await this.call('ActualizePrice', { sourceId: ref.sourceId, offerId: ref.offerId, countryId: ref.countryId, requestId: String(ref.requestId), currencyAlias: ref.currency, showcase: '0', detailed: '1' }, 25_000)
      const details = parseActualization(payload, ref)
      if (details.status === 'observed' || details.status === 'unavailable') this.detailsCache.set(key, details)
      return details
    })()
    this.inflight.set(key, request)
    try { return await request } finally { this.inflight.delete(key) }
  }

  private async call(method: string, params: Record<string, string>, timeout = 12_000) {
    const url = new URL(`${BASE}/${method}`)
    for (const [key, value] of Object.entries({ ...params, login: this.login, password: this.password })) url.searchParams.set(key, value)
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeout), redirect: 'error' })
      if (!response.ok) throw new Error('HTTP')
      return await response.json()
    } catch { throw new Error(`SLETAT_${method}_FAILED`) }
  }

  private async waitForSearch(requestId: number) {
    // The official gateway requires >= 1.5 s between status requests.
    const deadline = Date.now() + 23_000
    let state: ReturnType<typeof loadState>
    do {
      await new Promise(resolve => setTimeout(resolve, 1600))
      state = loadState(await this.call('GetLoadState', { requestId: String(requestId) }, 5000))
      if (state.complete) break
    } while (Date.now() < deadline)
    return state
  }

  async getHotelRooms(hotelId: string) {
  const res = await fetch(`https://api.sletat.ru/hotel-rooms-service/rooms/data/${hotelId}`, {
    headers: HEADERS, signal: AbortSignal.timeout(10_000), redirect: 'error',
  })
  if (!res.ok) throw new Error(`Rooms HTTP ${res.status}`)
  return res.json()
}

  private async startSearch(
    params: SearchParams,
    stars: Map<string, number>,
    meals: Map<string, number>,
    refresh?: { nights: number; maxNights?: number; hotelId?: string },
  ): Promise<number> {
    const url = new URL(`${BASE}/GetTours`)
    const q = url.searchParams
    q.set('login', this.login)
    q.set('password', this.password)
    q.set('cityFromId', String(this.cityFromId(params.departure)))

    const countryIds = (params.countryIds ?? []).filter((id) => Number.isFinite(id) && id > 0)
    const countryId = countryIds.length ? countryIds[0] : 0
    q.set('countryId', String(countryId))

    const guests = Number(params.guests) || 2
    q.set('s_adults', String(guests))
    q.set('s_kids', '0')

    if (refresh) {
      q.set('s_nightsMin', String(refresh.nights))
      q.set('s_nightsMax', String(refresh.maxNights ?? refresh.nights))
      if (refresh.hotelId) q.set('hotels', refresh.hotelId)
    } else if (params.duration === 'week') {
      q.set('s_nightsMin', '3')
      q.set('s_nightsMax', '7')
    } else if (params.duration === 'medium') {
      q.set('s_nightsMin', '8')
      q.set('s_nightsMax', '12')
    } else if (params.duration === 'long') {
      q.set('s_nightsMin', '13')
      q.set('s_nightsMax', '30')
    }

    q.set('s_departFrom', this.fmtDate(params.dateFrom))
    q.set('s_departTo', this.fmtDate(params.dateTo || params.dateFrom || new Date(Date.now() + 30 * 864e5)))
    q.set('currencyAlias', 'RUB')
    q.set('s_hasTickets', 'true')
    q.set('s_ticketsIncluded', 'true')
    q.set('s_hotelIsNotInStop', 'true')
    q.set('includeOilTaxesAndVisa', '1')
    q.set('calcFullPrice', '1')
    q.set('includeDescriptions', '1')
    q.set('showHotelFacilities', '1')
    q.set('requestId', '0')
    q.set('updateResult', '0')
    q.set('pageSize', String(PAGE_SIZE))
    q.set('pageNumber', '1')
    q.set('groupBy', 'sortedHotels')

    if (params.stars?.length) {
      const ids = params.stars
        .map((s) => stars.get(`${s}*`) ?? stars.get(s))
        .filter((id): id is number => typeof id === 'number')
      if (ids.length) q.set('stars', ids.join(','))
    }

    if (params.meals?.length) {
      const ids = params.meals
        .map((m) => meals.get(m))
        .filter((id): id is number => typeof id === 'number')
      if (ids.length) q.set('meals', ids.join(','))
    }

    if (params.priceFrom !== undefined) q.set('s_priceMin', String(params.priceFrom))
    if (params.priceTo !== undefined) q.set('s_priceMax', String(params.priceTo))
    if (params.cities?.length) q.set('cities', params.cities.join(','))

    const res = await fetch(url.toString(), { headers: HEADERS, signal: AbortSignal.timeout(20_000), redirect: 'error' }).catch(() => { throw new Error('SLETAT_SEARCH_FAILED') })
    if (!res.ok) throw new Error(`Sletat start HTTP ${res.status}`)
    const json = await res.json()
    const rid = json?.GetToursResult?.Data?.requestId
    if (json?.GetToursResult?.IsError || !Number.isSafeInteger(Number(rid)) || Number(rid) <= 0) throw new Error('SLETAT_INVALID_REQUEST_ID')
    return Number(rid)
  }

  private async readResults(
    requestId: number,
    page: number,
  ): Promise<{ aaData: RawTour[]; hotelFacilities: HotelFacilitiesData | null }> {
    const url = new URL(`${BASE}/GetTours`)
    const q = url.searchParams
    q.set('login', this.login)
    q.set('password', this.password)
    q.set('requestId', String(requestId))
    q.set('updateResult', '1')
    q.set('pageSize', String(PAGE_SIZE))
    q.set('pageNumber', String(page))
    q.set('groupBy', 'sortedHotels')
    q.set('showHotelFacilities', '1')
    q.set('includeDescriptions', '1')
    q.set('includeOilTaxesAndVisa', '1')
    q.set('calcFullPrice', '1')
    q.set('currencyAlias', 'RUB')

    const res = await fetch(url.toString(), { headers: HEADERS, signal: AbortSignal.timeout(20_000), redirect: 'error' }).catch(() => { throw new Error('SLETAT_SEARCH_FAILED') })
    if (!res.ok) throw new Error(`Sletat poll HTTP ${res.status}`)
    const json = await res.json()
    const data = json?.GetToursResult?.Data
    const aaData = data?.aaData
    if (json?.GetToursResult?.IsError || !Array.isArray(aaData)) throw new Error('Sletat: no aaData')
    return {
      aaData: aaData as RawTour[],
      hotelFacilities: data?.hotelFacilitiesData ?? null,
    }
  }

  private cityFromId(name?: string): number {
    const map: Record<string, number> = { Москва: 832, 'Санкт-Петербург': 1264 }
    const value = map[name ?? 'Москва']
    if (!value) throw new Error('Unsupported departure city')
    return value
  }

  private fmtDate(d?: Date | string): string {
    const dt = d ? new Date(d) : new Date(Date.now() + 7 * 864e5)
    const dd = String(dt.getUTCDate()).padStart(2, '0')
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
    return `${dd}/${mm}/${dt.getUTCFullYear()}`
  }

  async checkPrice(_id: string) {
    return null
  }
}
