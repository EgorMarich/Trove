import { computed, onMounted } from 'vue'
import type { Tour } from '../types/tours'
import { changeSelection, COMPARE_MAX, OFFER_ID, restoreSelection, toComparisonOffer, type ComparisonOffer } from '../features/comparison/model/comparison'
import { useAnalytics } from './useAnalytics'

const STORAGE_KEY = 'trove:comparison:v1'

export function useComparison() {
  const items = useState<ComparisonOffer[]>('trove-comparison-v1', () => [])
  const ready = useState<boolean>('trove-comparison-ready', () => false)
  const message = useState<string>('trove-comparison-message', () => '')
  const analytics = useAnalytics()
  const count = computed(() => items.value.length)
  const selected = (id: string) => items.value.some(item => item.id === id)

  onMounted(() => {
    if (ready.value) return
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      items.value = raw ? restoreSelection(JSON.parse(raw)) : []
    } catch { items.value = [] }
    ready.value = true
  })

  function setItems(next: ComparisonOffer[]) {
    items.value = next
    if (import.meta.client) {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* the session still works */ }
    }
  }

  function addOrRemove(tour: Tour) {
    if (!OFFER_ID.test(tour.id)) { message.value = 'Этот тур нельзя добавить к сравнению.'; return }
    const result = changeSelection(items.value, toComparisonOffer(tour))
    if (result.action === 'full') { message.value = 'Можно сравнить не более трёх туров. Удалите один из выбранных.'; return }
    setItems(result.items)
    message.value = result.action === 'added' ? 'Тур добавлен к сравнению.' : 'Тур удалён из сравнения.'
    if (result.action === 'added') void analytics.track('comparison_added', { count: result.items.length, offerId: tour.id })
  }

  function remove(id: string) {
    setItems(items.value.filter(item => item.id !== id))
    message.value = 'Тур удалён из сравнения.'
  }

  function clear() {
    setItems([])
    message.value = 'Список сравнения очищен.'
  }

  return { items, ready, count, selected, addOrRemove, remove, clear, message, max: COMPARE_MAX }
}
