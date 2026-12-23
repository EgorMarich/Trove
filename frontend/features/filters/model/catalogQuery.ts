export const PRICE_MIN = 0
export const PRICE_MAX = 500000
export const MAX_COUNTRIES = 5
export const DEPARTURES = ['Москва', 'Санкт-Петербург'] as const

type Query = Record<string, unknown>
export interface CatalogFilters {
  search?: string
  destination?: string
  departure: string
  guests: number
  children: number
  dateFrom: string
  dateTo: string
  priceFrom: number
  priceTo: number
  rating?: number
  countryIds: number[]
  stars: number[]
  meals: string[]
  flexible: '' | '3' | '7'
  duration: '' | 'week' | 'medium' | 'long'
  sort: 'recommended' | 'price' | 'price-desc' | 'duration' | 'rating'
}
const text = (v: unknown) => typeof v === 'string' ? v.trim() : Array.isArray(v) && typeof v[0] === 'string' ? v[0].trim() : ''
const csv = (v: unknown) => [...new Set((Array.isArray(v) ? v : [v]).flatMap(x => typeof x === 'string' ? x.split(',').map(s => s.trim()).filter(Boolean) : []))]
const number = (v: unknown, fallback: number, min: number, max: number) => {
  const value = text(v)
  const n = value ? Number(value) : NaN
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback
}
const integer = (v: unknown, fallback: number, min: number, max: number) => {
  const n = number(v, fallback, min, max)
  return Number.isInteger(n) ? n : fallback
}
const date = (v: unknown) => {
  const raw = text(v)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return ''
  const d = new Date(raw + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === raw ? raw : ''
}
export function parseCatalogQuery(q: Query): CatalogFilters {
  const priceFrom = number(q.priceFrom, PRICE_MIN, PRICE_MIN, PRICE_MAX)
  const priceTo = Math.max(priceFrom, number(q.priceTo, PRICE_MAX, PRICE_MIN, PRICE_MAX))
  const from = date(q.dateFrom), to = date(q.dateTo)
  const sort = text(q.sort)
  const duration = text(q.duration)
  const flexible = text(q.flexible)
  const rating = number(q.rating, 0, 0, 5)
  const countryIds = csv(q.countryIds).map(Number).filter(n => Number.isSafeInteger(n) && n > 0)
  return {
    search: text(q.search) || undefined,
    destination: text(q.destination) || undefined,
    departure: text(q.departure) || 'Москва',
    guests: integer(q.guests, 2, 1, 9), children: integer(q.children, 0, 0, 8),
    countryIds: [...new Set(countryIds)],
    dateFrom: from, dateTo: to && (!from || to >= from) ? to : '',
    priceFrom, priceTo, rating: rating > 0 ? rating : undefined,
    stars: [...new Set(csv(q.stars).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 5))],
    meals: [...new Set([...csv(q.meal), ...csv(q.meals)].map(x => x.toUpperCase()).filter(x => ['AI','UAI','BB','HB','FB','RO'].includes(x)))],
    flexible: flexible === '3' || flexible === '7' ? flexible : '',
    duration: duration === 'week' || duration === 'medium' || duration === 'long' ? duration : '',
    sort: sort === 'price-desc' || (sort === 'price' && text(q.order) === 'desc') ? 'price-desc' :
      sort === 'price' || sort === 'duration' || sort === 'rating' ? sort : 'recommended',
  }
}

export function buildCatalogQuery(f: CatalogFilters): Record<string, string | undefined> {
  return {
    search: f.search, destination: f.destination, departure: f.departure,
    guests: String(f.guests), children: f.children ? String(f.children) : undefined,
    countryIds: f.countryIds.length ? f.countryIds.join(',') : undefined,
    dateFrom: f.dateFrom || undefined, dateTo: f.dateTo || undefined,
    priceFrom: f.priceFrom !== PRICE_MIN ? String(f.priceFrom) : undefined,
    priceTo: f.priceTo !== PRICE_MAX ? String(f.priceTo) : undefined,
    meal: f.meals.length ? f.meals.join(',') : undefined, meals: undefined,
    stars: f.stars.length ? f.stars.join(',') : undefined,
    rating: f.rating !== undefined ? String(f.rating) : undefined,
    flexible: f.flexible || undefined, duration: f.duration || undefined,
    sort: f.sort === 'price-desc' ? 'price' : f.sort === 'recommended' ? undefined : f.sort,
    order: f.sort === 'price-desc' || f.sort === 'rating' ? 'desc' : undefined,
    page: undefined,
  }
}

export function catalogSearchParams(f: CatalogFilters) {
  return {
    search: f.search, destination: f.destination, departure: f.departure,
    guests: f.guests, children: f.children,
    countryIds: f.countryIds.length ? f.countryIds : undefined,
    dateFrom: f.dateFrom || undefined, dateTo: f.dateTo || undefined,
    priceFrom: f.priceFrom, priceTo: f.priceTo,
    stars: f.stars.map(String), meals: f.meals, rating: f.rating,
    flexible: f.flexible || undefined, duration: f.duration || undefined,
    sort: f.sort === 'price-desc' ? 'price' as const : f.sort,
    order: f.sort === 'price-desc' || f.sort === 'rating' ? 'desc' as const : 'asc' as const,
    limit: 24,
  }
}
