import { useApi } from './useApi'

export const useHomepageContent = () => {
  const api = useApi()
  const { locale } = useI18n()
  const content = useState<any>('trove-home-content', () => ({ promotions: [], blocks: [] }))
  const loading = ref(false)
  let request = 0
  const load = async () => {
    const current = ++request
    loading.value = true
    try {
      const result = await api('/api/content/home', { query: { locale: locale.value } })
      if (current === request) content.value = result
    } catch {
      if (current === request) content.value = { promotions: [], blocks: [] }
    } finally {
      if (current === request) loading.value = false
    }
  }
  watch(locale, load, { immediate: true })
  return { content, loading, load }
}
