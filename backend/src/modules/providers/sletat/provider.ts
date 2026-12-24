import type { NormalizedTour, SearchParams, SearchResult, TravelProvider } from '../../../shared/types/tour'
import { loadCountries, loadMeals, loadStars } from './dict'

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
  countryId: 1,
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

function parsePrice(raw: string): number {
  const n = parseInt(String(raw).replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) ? n : 0
}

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
): NormalizedTour {
  const price =
    typeof row[IDX.price] === 'number'
      ? (row[IDX.price] as number)
      : parsePrice(row[IDX.priceRaw] as string)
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
    id: `sletat-${row[IDX.tourId]}`,
    provider: 'Sletat',
    providerOfferId: String(row[IDX.tourId]),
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
    currency: row[IDX.currency] === 'EUR' || row[IDX.currency] === 'USD' ? row[IDX.currency] : 'RUB',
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
    fullPrice: Number(row[IDX.fullPrice]) || undefined,
    priceCurrencyConfirmed: row[IDX.currency] === 'EUR' || row[IDX.currency] === 'USD' || ['RUB', 'RUR'].includes(String(row[IDX.currency] ?? '').trim().toUpperCase()),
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
  readonly capabilities = { search: true, priceCheck: false, booking: false, redirect: true } as const

  private static tourCache = new Map<string, NormalizedTour>()

  constructor(
    private readonly login: string,
    private readonly password: string,
  ) {}

  async search(params: SearchParams): Promise<SearchResult> {
    const [countries, stars, meals] = await Promise.all([
      loadCountries(this.login, this.password),
      loadStars(this.login, this.password),
      loadMeals(this.login, this.password),
    ])

    const destinationCountryId = params.destination
      ? [...countries].find(([, name]) => name.toLowerCase() === params.destination!.trim().toLowerCase())?.[0]
      : undefined
    const searchCountryId = params.countryIds?.[0] ?? destinationCountryId ?? 0
    if (searchCountryId && !countries.has(searchCountryId)) throw new Error('Unknown country')
    const searchCountryName = countries.get(searchCountryId) ?? 'Неизвестная страна'
    const searchDeparture = params.departure || 'Москва'

    const requestId = params.requestId
      ? Number(params.requestId)
      : await this.startSearch({ ...params, countryIds: searchCountryId ? [searchCountryId] : [] }, stars, meals)

    const page = params.page ?? 1
    const { aaData, hotelFacilities } = await this.pollResults(requestId, page)
    const items = aaData.map((row) =>
      mapTour(row, countries.get(Number(row[IDX.countryId])) || String(row[IDX.countryName] || searchCountryName), searchDeparture, hotelFacilities),
    )

    for (const t of items) SletatProvider.tourCache.set(t.id, t)

    return {
      items,
      requestId,
      page,
      hasMore: items.length >= PAGE_SIZE,
    }
  }

  async getOffer(id: string) {
    return SletatProvider.tourCache.get(id) ?? null
  }

  async getHotelRooms(hotelId: string) {
  const res = await fetch(`https://api.sletat.ru/hotel-rooms-service/rooms/data/${hotelId}`, {
    headers: HEADERS, 
  })
  if (!res.ok) throw new Error(`Rooms HTTP ${res.status}`)
  return res.json()
}

  private async startSearch(
    params: SearchParams,
    stars: Map<string, number>,
    meals: Map<string, number>,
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

    if (params.duration === 'week') {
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

    const res = await fetch(url.toString(), { headers: HEADERS, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`Sletat start HTTP ${res.status}`)
    const json = await res.json()
    const rid = json?.GetToursResult?.Data?.requestId
    if (!rid) throw new Error('Sletat: no requestId in start response')
    return Number(rid)
  }

  private async pollResults(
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

    const res = await fetch(url.toString(), { headers: HEADERS, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`Sletat poll HTTP ${res.status}`)
    const json = await res.json()
    const data = json?.GetToursResult?.Data
    const aaData = data?.aaData
    if (!Array.isArray(aaData)) throw new Error('Sletat: no aaData')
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

