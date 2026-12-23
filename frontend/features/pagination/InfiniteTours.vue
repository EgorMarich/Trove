<template>
  <div class="infinite-tours" :class="{ 'with-comparison': comparison.count.value > 0 }">
    <div v-if="loading && tours.length === 0" class="grid">
      <div v-for="i in 6" :key="i" class="skeleton-card" />
    </div>

    <div v-else-if="error && tours.length === 0" class="state">
      <div class="state-icon">!</div>
      <h2>Не удалось загрузить предложения</h2>
      <p>{{ error }}</p>
      <button class="trove-button" @click="$emit('retry')">Попробовать ещё раз</button>
    </div>

    <div v-else-if="tours.length" class="grid">
      <div v-for="tour in tours" :key="tour.id" class="comparable-tour">
        <TourCard :tour="tour" />
        <CompareButton :selected="comparison.selected(tour.id)" :disabled="!comparison.ready.value" @toggle="comparison.addOrRemove(tour)" />
      </div>
    </div>

    <div v-else class="state">
      <div class="state-icon">⌕</div>
      <h2>Ничего не нашли</h2>
      <p>Попробуйте расширить диапазон цены или убрать один из фильтров.</p>
    </div>

    <div ref="sentinel" class="sentinel" />
    <div v-if="loading && tours.length > 0" class="loader">Загружаем ещё…</div>
    <div v-if="error && tours.length > 0 && !loading" class="loader" role="alert">
      <p>{{ error }}</p><button type="button" class="trove-button" @click="$emit('retry')">Повторить загрузку</button>
    </div>
    <button v-else-if="hasMore && !loading && tours.length > 0" type="button" class="trove-button more-button" @click="$emit('load-more')">Показать ещё</button>
    <div v-else-if="!hasMore && tours.length > 0 && !loading" class="end">Все найденные предложения показаны</div>
    <ComparisonTray :items="comparison.items.value" :message="comparison.message.value" @remove="comparison.remove" @clear="comparison.clear" />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TourCard from '@entities/tours/ui/cards/TourCard.vue'
import type { Tour } from '../../types/tours'
import CompareButton from '../comparison/ui/CompareButton.vue'
import ComparisonTray from '../comparison/ui/ComparisonTray.vue'
import { useComparison } from '../../composables/useComparison'
const comparison = useComparison()

const props = defineProps<{
  tours: Tour[]
  loading: boolean
  hasMore: boolean
  error?: string | null
}>()

const emit = defineEmits<{
  (e: 'load-more'): void
  (e: 'retry'): void
}>()

const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

function tryLoad() {
  if (props.loading || !props.hasMore || props.error || !props.tours.length) return
  emit('load-more')
}

onMounted(() => {
  if (!sentinel.value || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) tryLoad()
    },
    { rootMargin: '400px 0px' },
  )
  observer.observe(sentinel.value)
})

onBeforeUnmount(() => observer?.disconnect())

watch(() => [props.tours.length, props.loading, props.hasMore], () => {
  nextTick(() => {
    if (!sentinel.value || typeof window === 'undefined') return
    const rect = sentinel.value.getBoundingClientRect()
    if (rect.top < window.innerHeight + 400) tryLoad()
  })
})
</script>

<style scoped lang="scss">
.infinite-tours { display: flex; flex-direction: column; gap: 16px; }
.with-comparison { padding-bottom: 116px; }
.comparable-tour { display:flex; flex-direction:column; gap:6px; min-width:0; }.comparable-tour > :first-child { flex:1; }
.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.skeleton-card { min-height: 460px; border-radius: 18px; background: linear-gradient(90deg, var(--surface-2) 25%, var(--line) 50%, var(--surface-2) 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
.sentinel { height: 1px; }.more-button { align-self: center; }
.loader, .end { text-align: center; padding: 16px; color: var(--muted); font-size: 13px; }
.state { display: grid; place-items: center; min-height: 430px; padding: 50px; text-align: center; background: var(--paper); border: 1px solid var(--line); border-radius: 18px; }
.state-icon { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: var(--surface); font-weight: 900; }
.state h2 { margin: 14px 0 5px; font-family: var(--font-display); font-size: 25px; }
.state p { max-width: 450px; margin: 0 0 18px; color: var(--muted); font-size: 13px; }
@media (max-width: 1050px) { .grid { grid-template-columns: 1fr 1fr; } }
@media (max-width: 760px) { .grid { grid-template-columns: 1fr; } .with-comparison { padding-bottom: 165px; } }
</style>

