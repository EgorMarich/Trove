import { ref } from 'vue'
import { useApi } from './useApi'

export function useCountries() {
  const countries = ref<{ id: number; name: string }[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const api = useApi()

  async function load() {
    if (countries.value.length) return
    loading.value = true
    error.value = null
    try {
      const res = await api<{ items: { id: number; name: string }[] }>('/api/countries')
      countries.value = res.items
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Не удалось загрузить страны'
    } finally {
      loading.value = false
    }
  }

  return { countries, loading, error, load }
}