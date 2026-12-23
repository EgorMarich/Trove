import { randomUUID } from 'node:crypto'
import type { NormalizedTour, SearchParams, SearchResult, TravelProvider } from '../../shared/types/tour'
import { rankTours } from '../recommendations/service'

const TTL_MS = 5 * 60_000
const MAX_SNAPSHOTS = 30
const MAX_COUNTRIES = 5

export class SearchExpiredError extends Error {}

const normalizedRating = (rating: number) => rating > 5 ? rating / 2 : rating

const mealAliases: Record<string, string> = {
  AI: 'AI', 'ALL-INCLUSIVE': 'AI', 'ALL INCLUSIVE': 'AI', 'ВСЁ ВКЛЮЧЕНО': 'AI', 'ВСЕ ВКЛЮЧЕНО': 'AI',
  UAI: 'UAI', 'ULTRA ALL INCLUSIVE': 'UAI', 'ULTRA-ALL-INCLUSIVE': 'UAI',
  BB: 'BB', BREAKFAST: 'BB', 'ЗАВТРАК': 'BB', 'ЗАВТРАКИ': 'BB',
  HB: 'HB', 'HALF-BOARD': 'HB', 'ПОЛУПАНСИОН': 'HB',
  FB: 'FB', 'FULL-BOARD': 'FB', 'ПОЛНЫЙ ПАНСИОН': 'FB',
  RO: 'RO', 'ROOM-ONLY': 'RO', 'БЕЗ ПИТАНИЯ': 'RO',
}
export const mealCode = (value: string) => {
  const raw = value.trim().toUpperCase()
  return mealAliases[raw] ?? raw.match(/^(UAI|AI|BB|HB|FB|RO)\b/)?.[1] ?? raw
}
export function hotelStars(tour: NormalizedTour) {
  for (const tag of tour.tags ?? []) {
    const match = tag.trim().match(/^([1-5])\s*(?:\*|★|зв[её]зд(?:а|ы)?|stars?)$/i)
    if (match) return Number(match[1])
    if (/^[1-5]$/.test(tag.trim())) return Number(tag.trim())
    if (/^★{1,5}$/.test(tag)) return tag.length
  }
  return undefined
}

function matches(tour: NormalizedTour, p: SearchParams) {
  if (!tour.hotel || !Number.isFinite(tour.price) || tour.price <= 0) return false
  const haystack = [tour.title, tour.hotel, tour.city, tour.destination].join(' ').toLowerCase()
  if (p.search && !haystack.includes(p.search.trim().toLowerCase())) return false
  if (p.destination && ![tour.destination, tour.city].some(v => v?.toLowerCase().includes(p.destination!.trim().toLowerCase()))) return false
  // Budget controls are RUB; never compare unconverted foreign prices against them.
  if ((p.priceFrom !== undefined || p.priceTo !== undefined) && tour.currency !== 'RUB') return false
  if (p.priceFrom !== undefined && tour.price < p.priceFrom) return false
  if (p.priceTo !== undefined && tour.price > p.priceTo) return false
  if (p.rating !== undefined && normalizedRating(tour.rating) < p.rating) return false
  if (p.stars?.length && !p.stars.includes(String(hotelStars(tour)))) return false
  if (p.meals?.length && !p.meals.map(mealCode).includes(mealCode(tour.meal ?? ''))) return false
  if (p.duration === 'week' && !(tour.duration >= 1 && tour.duration <= 7)) return false
  if (p.duration === 'medium' && !(tour.duration >= 8 && tour.duration <= 12)) return false
  if (p.duration === 'long' && tour.duration < 13) return false
  return true
}

type Status = { id: string; name: string; ok: boolean; capabilities: TravelProvider['capabilities']; partial?: boolean }
type Snapshot = { key: string; expires: number; items: NormalizedTour[]; providerStatus: Status[]; limited: boolean }
const snapshots = new Map<string, Snapshot>()

function signature(params: SearchParams, providers: TravelProvider[]) {
  const { page, requestId, searchId, ...filters } = params
  return JSON.stringify([Object.entries(filters).sort(([a], [b]) => a.localeCompare(b)), providers.map(p => p.id).sort()])
}

function paginate(snapshot: Snapshot, searchId: string, page: number, limit: number) {
  const start = (page - 1) * limit
  return {
    items: snapshot.items.slice(start, start + limit), total: snapshot.items.length, page, limit,
    hasMore: start + limit < snapshot.items.length, searchId, limited: snapshot.limited,
    providers: snapshot.providerStatus.filter(p => p.ok).length,
    requestedProviders: snapshot.providerStatus.length, providerStatus: snapshot.providerStatus,
  }
}

export async function searchTours(params: SearchParams, providerList: TravelProvider[], onObserved?: (providerId: string, items: NormalizedTour[]) => void) {
  const page = Math.max(1, Math.floor(params.page ?? 1))
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 24)))
  const key = signature({ ...params, limit }, providerList)
  const now = Date.now()
  for (const [id, snapshot] of snapshots) if (snapshot.expires <= now) snapshots.delete(id)
  if (params.searchId) {
    const snapshot = snapshots.get(params.searchId)
    if (!snapshot || snapshot.key !== key) throw new SearchExpiredError('Поиск устарел. Обновите выдачу.')
    return paginate(snapshot, params.searchId, page, limit)
  }

  const countries = [...new Set(params.countryIds ?? [])].slice(0, MAX_COUNTRIES)
  // Booking.com sells accommodation, not flight packages, and does not accept Sletat country IDs.
  const eligible = providerList.filter(p => p.capabilities.search && ('enabled' in p ? Boolean(p.enabled) : true)
    && p.id !== 'booking-com')
  const tasks = eligible.flatMap(provider => (countries.length ? countries : [undefined]).map(countryId => ({
    provider, countryId,
  })))
  const settled = await Promise.allSettled(tasks.map(async ({ provider, countryId }) => {
    const result = await provider.search({ ...params, countryIds: countryId ? [countryId] : [], page: 1, requestId: undefined, searchId: undefined })
    // Some legacy providers return arrays rather than SearchResult.
    const normalized = Array.isArray(result) ? { items: result, hasMore: false, partial: false } : result as SearchResult
    if (!Array.isArray(normalized?.items)) throw new Error('Invalid provider response')
    // Observation hook only receives new provider results, not cached search pages.
    try { onObserved?.(provider.id, normalized.items) } catch { /* Radar must not break search */ }
    return normalized
  }))
  const providerStatus = eligible.map(provider => {
    const responses = settled.filter((_, i) => tasks[i].provider === provider)
    const successful = responses.filter(r => r.status === 'fulfilled').length
    return { id: provider.id, name: provider.name, ok: successful > 0, partial: successful > 0 && (successful < responses.length || responses.some(r => r.status === 'fulfilled' && r.value.partial)), capabilities: provider.capabilities }
  })
  const successes = settled.flatMap(r => r.status === 'fulfilled' ? [r.value] : [])
  const unique = new Map<string, NormalizedTour>()
  // Filter before deduplication so a cheaper incompatible meal/room cannot hide a matching tour.
  for (const tour of successes.flatMap(r => r.items)) {
    if (!tour || !matches(tour, params)) continue
    const existing = unique.get(tour.id)
    if (!existing || (existing.currency === tour.currency && tour.price < existing.price)) unique.set(tour.id, tour)
  }
  // Preserve the existing hotel-card catalog: cheapest matching offer per hotel/currency/provider.
  const hotels = new Map<string, NormalizedTour>()
  for (const tour of unique.values()) {
    const key = [tour.provider, tour.hotelId || tour.hotel.trim().toLowerCase(), tour.destination, tour.currency].join('|')
    const existing = hotels.get(key)
    if (!existing || tour.price < existing.price) hotels.set(key, tour)
  }
  let items = [...hotels.values()]
  // A hotel-only result in another currency must not be sorted as if it were RUB.
  if (params.sort === 'price') {
    const dir = params.order === 'desc' ? -1 : 1
    items.sort((a, b) => a.currency.localeCompare(b.currency) || dir * (a.price - b.price) || a.id.localeCompare(b.id))
  } else if (params.sort === 'duration') items.sort((a, b) => (params.order === 'desc' ? -1 : 1) * (a.duration - b.duration) || a.id.localeCompare(b.id))
  else if (params.sort === 'rating') items.sort((a, b) => (params.order === 'asc' ? 1 : -1) * (normalizedRating(a.rating) - normalizedRating(b.rating)) || a.id.localeCompare(b.id))
  else items = rankTours(items)

  const searchId = randomUUID()
  const snapshot: Snapshot = { key, items, providerStatus, expires: Date.now() + TTL_MS, limited: successes.some(r => r.hasMore || r.partial) }
  while (snapshots.size >= MAX_SNAPSHOTS) snapshots.delete(snapshots.keys().next().value!)
  snapshots.set(searchId, snapshot)
  return paginate(snapshot, searchId, page, limit)
}
