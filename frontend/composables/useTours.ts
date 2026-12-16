import { useApi } from './useApi';
import { computed, ref } from 'vue'
import { DATA_TOURS } from '@entities/tours/config/data'
import type { PriceCheckResponse, Tour, TourDetailResponse, TourSearchParams, TourSearchResponse } from './../types/tours'

export const useTours = () => {
  const tours = ref<Tour[]>([])
  const total = ref(0)
  const providers = ref(0)
  const requestedProviders = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)

  // --- пагинация ---
  const page = ref(1)
  const requestId = ref<number | undefined>(undefined)
  const hasMore = ref(true)
  let lastParams: TourSearchParams | null = null

  const api = useApi()

  async function fetchPage(isFirst: boolean) {
    if (!lastParams) return
    loading.value = true
    error.value = null
    try {
      const response = await api<TourSearchResponse>('/api/tours', {
        query: {
          ...lastParams,
          page: page.value,
          ...(requestId.value ? { requestId: requestId.value } : {}),
        },
      })

      if (isFirst) {
        tours.value = response.items
      } else {
        function tourKey(t: Tour) {
          return `${t.hotel}|${t.departureDate}|${t.price}|${t.duration}`
        }

        const existing = new Set(tours.value.map(tourKey))
        const fresh = response.items.filter((t) => !existing.has(tourKey(t)))
        tours.value.push(...fresh)
      }

      total.value = response.total
      providers.value = response.providers ?? 0
      requestedProviders.value = response.requestedProviders ?? response.providers ?? 0
      requestId.value = response.requestId
      hasMore.value = response.hasMore ?? response.items.length >= (response.limit || 24)
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить предложения'
      if (isFirst) {
        if (import.meta.dev && useRuntimeConfig().public.useDemoFallback) {
          tours.value = [...DATA_TOURS]
          total.value = DATA_TOURS.length
          providers.value = 1
          requestedProviders.value = 1
          hasMore.value = false
        } else {
          tours.value = []
          total.value = 0
          providers.value = 0
          requestedProviders.value = 0
          hasMore.value = false
        }
      }
    } finally {
      loading.value = false
    }
  }

  const search = async (params: TourSearchParams = {}) => {
  lastParams = params
  page.value = 1
  requestId.value = undefined
  hasMore.value = true
  await fetchPage(true)
  if (hasMore.value) {
    page.value += 1
    await fetchPage(false)
  }
  return tours.value
}

  const loadMore = async () => {
    if (loading.value || !hasMore.value || !lastParams) return
    page.value += 1
    await fetchPage(false)
  }

  const getDetail = async (id: string) => {
    try {
      return await api<TourDetailResponse>(`/api/tours/${id}`)
    } catch {
      const item = useRuntimeConfig().public.useDemoFallback ? (DATA_TOURS.find((tour) => tour.id === id) ?? null) : null
      return item ? { item, provider: { id: 'mock-a', name: 'Trove Demo Travel', capabilities: { search: true, priceCheck: true, booking: false, redirect: true } } } : null
    }
  }

  const getById = async (id: string) => {
    const detail = await getDetail(id)
    return detail?.item ?? null
  }

  const checkPrice = async (id: string, provider: string) => {
    return api<PriceCheckResponse>(`/api/tours/${id}/price`, { query: { provider } })
  }

  const getRedirect = async (id: string, provider: string) => {
    return api<{ providerId: string; mode: 'redirect'; url: string }>(`/api/tours/${id}/redirect`, { query: { provider } })
  }

  const featuredTours = computed(() =>
    [...tours.value].sort((a, b) => b.troveScore - a.troveScore).slice(0, 3),
  )
  const hotTours = computed(() => tours.value.filter((tour) => tour.badge === 'hot' || tour.badge === 'sale'))

  return {
    tours, total, providers, requestedProviders, loading, error,
    hasMore, page, loadMore, search,
    getById, getDetail, checkPrice, getRedirect, featuredTours, hotTours,
  }
}