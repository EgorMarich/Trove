import type { SearchParams } from '../../shared/types/tour'

export class SearchQueryError extends Error {}

const MAX_COUNTRIES = 5
const sorts = ['recommended', 'price', 'rating', 'duration']
const durations = ['week', 'medium', 'long']
const mealCodes = ['AI', 'UAI', 'BB', 'HB', 'FB', 'RO']

export function validDate(value: string | undefined): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : undefined
}

export function shiftDate(value: string, days: number) {
  const date = new Date(value + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function parseSearchQuery(q: URLSearchParams): SearchParams {
  const str = (key: string) => q.get(key)?.trim() || undefined
  const csv = (...keys: string[]) => [...new Set(keys.flatMap(key => q.getAll(key).flatMap(value => value.split(',').map(s => s.trim()).filter(Boolean))))]
  const num = (key: string, min: number, max: number, integer = false) => {
    const raw = str(key)
    if (raw === undefined) return undefined
    const value = Number(raw)
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) throw new SearchQueryError('Некорректный параметр: ' + key)
    return value
  }
  const countryIds = csv('countryIds').map(Number)
  if (countryIds.length > MAX_COUNTRIES || countryIds.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new SearchQueryError('Выберите не более 5 стран.')
  const stars = csv('stars')
  if (stars.some(s => !/^[1-5]$/.test(s))) throw new SearchQueryError('Некорректная звёздность.')
  const meals = csv('meals', 'meal').map(s => s.toUpperCase())
  if (meals.some(s => !mealCodes.includes(s))) throw new SearchQueryError('Некорректный тип питания.')
  const from = validDate(str('dateFrom')), to = validDate(str('dateTo'))
  if ((str('dateFrom') && !from) || (str('dateTo') && !to) || (from && to && from > to)) throw new SearchQueryError('Некорректный диапазон дат.')
  const priceFrom = num('priceFrom', 0, 100000000), priceTo = num('priceTo', 0, 100000000)
  if (priceFrom !== undefined && priceTo !== undefined && priceFrom > priceTo) throw new SearchQueryError('Минимальная цена выше максимальной.')
  const children = num('children', 0, 8, true) ?? 0
  if (children > 0) throw new SearchQueryError('Поиск с детьми пока недоступен: поставщику необходим возраст каждого ребёнка.')
  const sort = str('sort') === 'price-desc' ? 'price' : str('sort') ?? 'recommended'
  const order = str('sort') === 'price-desc' ? 'desc' : str('order') ?? 'asc'
  const duration = str('duration')
  if (!sorts.includes(sort) || !['asc', 'desc'].includes(order) || (duration && !durations.includes(duration))) throw new SearchQueryError('Некорректная сортировка или длительность.')
  const flexible = num('flexible', 0, 7, true) ?? 0
  if (![0, 3, 7].includes(flexible)) throw new SearchQueryError('Некорректный диапазон гибких дат.')
  const searchId = str('searchId')
  if (searchId && !/^[0-9a-f-]{36}$/i.test(searchId)) throw new SearchQueryError('Некорректный идентификатор поиска.')
  const guests = num('guests', 1, 9, true)
  const departure = str('departure')
  if (departure && !['Москва', 'Санкт-Петербург'].includes(departure)) throw new SearchQueryError('Пока доступны вылеты из Москвы и Санкт-Петербурга.')
  return {
    search: str('search'), departure, destination: str('destination'),
    countryIds: countryIds.length ? countryIds : undefined, stars, meals,
    dateFrom: from && flexible ? shiftDate(from, -flexible) : from,
    dateTo: (to || from) && flexible ? shiftDate((to || from)!, flexible) : to,
    guests, priceFrom, priceTo, rating: num('rating', 0, 5),
    duration: duration as SearchParams['duration'], sort: sort as SearchParams['sort'],
    order: order as SearchParams['order'], page: num('page', 1, 10000, true) ?? 1,
    limit: num('limit', 1, 50, true) ?? 24, searchId,
  }
}
