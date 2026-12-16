<template>
  <section class="featured">
    <div class="featured-head">
      <div>
        <span class="kicker">Лучшие предложения</span>
        <h2>Подборка на эту неделю</h2>
      </div>
      <div class="featured-nav">
        <button type="button" :disabled="atStart" @click="prev">‹</button>
        <button type="button" :disabled="atEnd" @click="next">›</button>
      </div>
    </div>

    <div v-if="loading && tours.length === 0" class="featured-track">
      <div v-for="i in 3" :key="i" class="skeleton-card" />
    </div>

    <div v-else-if="tours.length" ref="track" class="featured-track">
      <TourCard
        v-for="tour in tours"
        :key="tour.id"
        :tour="tour"
        class="featured-item"
      />
    </div>

    <div v-else class="featured-empty">
      Пока не удалось загрузить подборку. Попробуйте обновить страницу.
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import TourCard from '@entities/tours/ui/cards/TourCard.vue'
import { useTours } from '@composables/useTours'

const { tours: allTours, loading, search } = useTours()

const tours = computed(() => allTours.value.slice(0, 6))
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
  if (!el) return
  const step = el.clientWidth * 0.8 * dir
  el.scrollBy({ left: step, behavior: 'smooth' })
}

const next = () => scrollBy(1)
const prev = () => scrollBy(-1)

onMounted(async () => {
  if (allTours.value.length === 0) {
    await search({ sort: 'recommended', page: 1, limit: 12 })
  }
  requestAnimationFrame(() => {
    updateScroll()
    track.value?.addEventListener('scroll', updateScroll, { passive: true })
  })
})
</script>

<style scoped lang="scss">
.featured { margin-top: 48px; }

.featured-head {
  display: flex; align-items: end; justify-content: space-between;
  gap: 16px; margin-bottom: 18px;
}
.kicker {
  font-size: 10px; text-transform: uppercase; letter-spacing: .1em;
  color: var(--green); font-weight: 800;
}
.featured-head h2 {
  margin: 6px 0 0; font-family: var(--font-display);
  font-size: clamp(24px, 3vw, 36px); line-height: 1.05;
  letter-spacing: -.04em;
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
  padding: 40px; text-align: center;
  border: 1px dashed var(--line-strong); border-radius: 16px;
  color: var(--muted); font-size: 13px;
}

@media (max-width: 760px) {
  .featured-item, .skeleton-card { flex: 0 0 86%; }
}
</style>