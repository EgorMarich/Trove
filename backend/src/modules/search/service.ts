import type { NormalizedTour, SearchParams, SearchResult, TravelProvider } from '../../shared/types/tour'
import { deduplicateTours, rankTours } from '../recommendations/service'

function matchesDuration(tour: NormalizedTour, duration?: SearchParams['duration']) {
  if (!duration) return true
  if (duration === 'week') return tour.duration <= 7
  if (duration === 'medium') return tour.duration >= 8 && tour.duration <= 10
  return tour.duration >= 11
}

function matchesSearch(tour: NormalizedTour, search?: string) {
  if (!search?.trim()) return true
  const haystack = `${tour.title} ${tour.hotel} ${tour.city} ${tour.destination}`.toLowerCase()
  return haystack.includes(search.trim().toLowerCase())
}

export async function searchTours(params: SearchParams, providerList: TravelProvider[]) {
  const countryIds = params.countryIds?.length ? params.countryIds : [undefined]

  const settled = await Promise.allSettled(
    countryIds.flatMap((countryId) =>
      providerList.map((provider) =>
        provider.search({
          ...params,
          countryIds: countryId ? [countryId] : [],
          page: 1,
        }),
      ),
    ),
  )

  const successfulResponses = settled
    .filter((r): r is PromiseFulfilledResult<SearchResult> => r.status === 'fulfilled')
    .map((r) => r.value)

  const allItems = successfulResponses
    .flatMap((r) => r.items ?? [])
    .filter((t): t is NormalizedTour => Boolean(t && t.hotel))

  let items = deduplicateTours(allItems)
  items = items.filter((tour) => (tour.images?.length ?? 0) > 0)

  items = items.filter((tour) => matchesSearch(tour, params.search))
  if (params.priceFrom !== undefined) items = items.filter((tour) => tour.price >= params.priceFrom!)
  if (params.priceTo !== undefined) items = items.filter((tour) => tour.price <= params.priceTo!)
  if (params.rating !== undefined) items = items.filter((tour) => tour.rating >= params.rating!)
  items = items.filter((tour) => matchesDuration(tour, params.duration))

  const grouped = new Map<string, NormalizedTour>()
  for (const tour of items) {
    const key = tour.hotelId || `${tour.hotel}|${tour.destination}`
    const existing = grouped.get(key)
    if (!existing || tour.price < existing.price) grouped.set(key, tour)
  }
  items = Array.from(grouped.values())

  const sort = params.sort ?? 'recommended'
  if (sort === 'price') items.sort((a, b) => a.price - b.price)
  else if (sort === 'duration') items.sort((a, b) => a.duration - b.duration)
  else items = rankTours(items)

  const multi = countryIds.length > 1 || !params.countryIds?.length
  const page = multi ? 1 : Math.max(1, params.page ?? 1)
  const limit = multi ? 24 : Math.min(50, Math.max(1, params.limit ?? 24))
  const total = items.length
  const start = (page - 1) * limit

  return {
    items: items.slice(start, start + limit),
    total,
    page,
    limit,
    hasMore: multi ? false : items.length >= limit,
    providers: successfulResponses.length,
    requestedProviders: providerList.length * countryIds.length,
    requestId: successfulResponses[0]?.requestId,
    providerStatus: providerList.map((p) => ({
      id: p.id, name: p.name, ok: true, capabilities: p.capabilities,
    })),
  }
}