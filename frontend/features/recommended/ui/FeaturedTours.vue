<template>
  <section class="featured">
    <div class="featured-head">
      <div>
        <h2 class="travel-heading">{{ title || 'Подборка туров' }}</h2>
        <p v-if="subtitle" class="section-lead">{{ subtitle }}</p>
      </div>
      <div v-if="!atStart || !atEnd" class="featured-nav">
        <button type="button" aria-label="Предыдущий тур" :disabled="atStart" @click="prev">‹</button>
        <button type="button" aria-label="Следующий тур" :disabled="atEnd" @click="next">›</button>
      </div>
    </div>

    <div v-if="loading && tours.length === 0" class="featured-track">
      <div v-for="i in 3" :key="i" class="skeleton-card" />
    </div>

    <div v-else-if="tours.length" ref="track" @scroll.passive="updateScroll" class="featured-track">
      <TourCard
        v-for="tour in tours"
        :key="tour.id"
        :tour="tour"
        class="featured-item"
      />
    </div>

    <div v-else class="featured-empty">
      Нет доступных предложений. <button type="button" @click="$emit('retry')">Проверить ещё раз</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TourCard from '@entities/tours/ui/cards/TourCard.vue'
import type { Tour } from '../../../types/tours'

const props = defineProps<{ items: Tour[]; loading: boolean; title?: string; subtitle?: string; limit?: number }>()
defineEmits<{ retry: [] }>()
const tours = computed(() => props.items.slice(0, props.limit || 6))
const track = ref<HTMLElement | null>(null)
const scrollLeft = ref(0)
const scrollWidth = ref(0)
const clientWidth = ref(0)

const atStart = computed(() => scrollLeft.value <= 4)
const atEnd = computed(() => scrollLeft.value + clientWidth.value >= scrollWidth.value - 4)

const updateScroll = () => {
  const el = track.value
  if (!el) return
  scrollLeft.value = el.scrollLeft
  scrollWidth.value = el.scrollWidth
  clientWidth.value = el.clientWidth
}

const scrollBy = (dir: 1 | -1) => {
  const el = track.value
  if (!el || el.children.length < 2) return
  const step = ((el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft) * dir
  el.scrollBy({ left: step, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}

const next = () => scrollBy(1)
const prev = () => scrollBy(-1)

watch(track, (el, _, onCleanup) => {
  if (!el) return
  updateScroll()
  const observer = new ResizeObserver(updateScroll)
  observer.observe(el)
  onCleanup(() => observer.disconnect())
}, { flush:'post' })
watch(tours, updateScroll, { flush:'post' })
</script>

<style scoped lang="scss">
.featured { margin-block:var(--journey-gap); }

.featured-head {
  display: flex; align-items: end; justify-content: space-between;
  gap: 16px; margin-bottom: 18px;
}
.featured-nav { display: flex; gap: 8px; }
.featured-nav button {
  width: 40px; height: 40px; display: grid; place-items: center;
  border: 1px solid var(--line-strong); border-radius: 50%;
  background: var(--paper); color: var(--ink);
  font-size: 20px; line-height: 1; cursor: pointer;
  transition: border-color .2s, background .2s, opacity .2s;
}
.featured-nav button:hover:not(:disabled) { border-color: var(--brand); color: var(--brand-dark); }
.featured-nav button:disabled { opacity: .35; cursor: not-allowed; }

.featured-track {
  display: flex;
  gap: 18px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;

  scrollbar-width: none;        
  -ms-overflow-style: none;     
}
.featured-track::-webkit-scrollbar {
  display: none;                
}
.featured-item {
  flex: 0 0 calc((100% - 3 * 18px) / 4);
  min-width: 0;
  scroll-snap-align: start;
}

.skeleton-card {
  flex: 0 0 320px; min-height: 460px; border-radius: 18px;
  background: linear-gradient(90deg, var(--surface-2) 25%, var(--line) 50%, var(--surface-2) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.4s infinite;
}
@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

.featured-empty {
  padding: 18px 0;
  
  color: var(--muted); font-size: 13px;
}

.featured-empty button { background:none;border:0;text-decoration:underline;color:var(--ink);cursor:pointer;min-height:44px }
@media (min-width:1101px) {
  .featured-track:has(> :nth-child(3):last-child) .featured-item { flex-grow:1 }
}
@media (max-width:1100px) { .featured-item { flex-basis:calc((100% - 36px) / 3) } }
@media (max-width:920px) { .featured-item { flex-basis:calc((100% - 18px) / 2) } }
@media (max-width: 600px) {
  .featured-item, .skeleton-card { flex: 0 0 86%; }
}
</style>
