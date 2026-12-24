import { useApi } from './useApi';
import { computed, onScopeDispose, ref } from 'vue'
import { DATA_TOURS } from '@entities/tours/config/data'
import type { PriceCheckResponse, Tour, TourDetailResponse, TourSearchParams, TourSearchResponse } from './../types/tours'

export const useTours = () => {
  const tours = ref<Tour[]>([])
  const total = ref(0)
  const providers = ref(0)
  const requestedProviders = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const page = ref(0)
  const hasMore = ref(false)
  const providerStatus = ref<NonNullable<TourSearchResponse['providerStatus']>>([])
  const limited = ref(false)
  const expired = ref(false)
  let searchId: string | undefined
  let lastParams: TourSearchParams | null = null
  let generation = 0
  let controller: AbortController | undefined
  const api = useApi()

  async function fetchPage(targetPage: number, version: number) {
    if (!lastParams) return
    loading.value = true
    error.value = null
    expired.value = false
    const request = new AbortController()
    controller = request
    try {
      const response = await api<TourSearchResponse>('/api/tours', {
        signal: request.signal,
        query: {
          ...lastParams,
          countryIds: lastParams.countryIds?.join(','),
          meals: lastParams.meals?.join(','),
          stars: lastParams.stars?.join(','),
          page: targetPage,
          searchId: targetPage > 1 ? searchId : undefined,
        },
      })
      if (version !== generation || request.signal.aborted) return
      const incoming = Array.isArray(response.items) ? response.items : []
      const unique = new Map((targetPage === 1 ? [] : tours.value).map(t => [t.id, t]))
      for (const t of incoming) if (!unique.has(t.id)) unique.set(t.id, t)
      tours.value = [...unique.values()]
      total.value = response.total
      providers.value = response.providers ?? 0
      requestedProviders.value = response.requestedProviders ?? response.providers ?? 0
      providerStatus.value = response.providerStatus ?? []
      limited.value = response.limited ?? false
      searchId = response.searchId
      page.value = targetPage
      hasMore.value = Boolean(response.hasMore && searchId && incoming.length)
      if (response.providers === 0) error.value = 'Нет доступных источников. Попробуйте повторить поиск позже.'
    } catch (cause) {
      if (version !== generation || request.signal.aborted) return
      const failure = cause as { data?: { error?: string; code?: string }; statusCode?: number }
      expired.value = failure.data?.code === 'SEARCH_EXPIRED' || failure.statusCode === 409
      error.value = failure.data?.code === 'INVALID_SEARCH' ? failure.data.error || 'Проверьте параметры поиска.'
        : expired.value ? 'Выдача устарела. Обновите поиск.'
        : 'Не удалось загрузить предложения. Попробуйте ещё раз.'
      // Keep existing results and the last successful page so retries never skip pages.
    } finally {
      if (version === generation && controller === request) loading.value = false
    }
  }

  const search = async (params: TourSearchParams = {}) => {
    controller?.abort()
    const version = ++generation
    lastParams = { ...params, page: undefined, requestId: undefined, searchId: undefined }
    tours.value = []; total.value = 0; page.value = 0
    providers.value = 0; requestedProviders.value = 0; providerStatus.value = []
    hasMore.value = false; searchId = undefined; limited.value = false
    await fetchPage(1, version)
    return tours.value
  }

  const loadMore = async () => {
    if (loading.value || !hasMore.value || error.value || !lastParams) return
    await fetchPage(page.value + 1, generation)
  }

  const retry = async () => {
    if (loading.value || !lastParams) return
    if (!page.value || expired.value || !tours.value.length) return search(lastParams)
    await fetchPage(page.value + 1, generation)
  }

  onScopeDispose(() => { generation++; controller?.abort() })

  const getDetail = async (id: string): Promise<TourDetailResponse | null> => {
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
    hasMore, page, loadMore, search, retry, providerStatus, limited,
    getById, getDetail, checkPrice, getRedirect, featuredTours, hotTours,
  }
}
