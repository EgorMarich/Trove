<template>
  <NuxtLink :to="toTravel(`/tours/${tour.id}`)" class="link">
    <article class="tour-card" :class="{ 'tour-card--compact': compact }">
      <div class="image-link">
        <div class="image-wrap">
          <img :src="activeImage" :alt="tour.title" loading="lazy" @error="fallbackImage" />
        </div>

        <span v-if="tour.badge" class="badge" :class="`badge--${tour.badge}`">
          {{ badgeLabel[tour.badge] }}
        </span>

        <button
          class="favorite"
          :class="{ active: isFavorite(tour.id) }"
          type="button"
          :aria-label="isFavorite(tour.id) ? 'Удалить из избранного' : 'Добавить в избранное'"
          @click.prevent="toggleFavorite"
        >
          <Heart :size="18" :fill="isFavorite(tour.id) ? 'currentColor' : 'none'" />
        </button>

        <b
          v-if="ratingValue >= 1"
          class="rating-badge"
          :class="ratingClass"
        >
          <Star :size="13" fill="currentColor" />
          {{ ratingValue.toFixed(1) }}
        </b>

        <div v-if="(tour.images?.length ?? 0) > 1" class="thumbs" @click.prevent>
          <button
            v-for="(img, i) in tour.images?.slice(0, 4)"
            :key="i"
            type="button"
            class="thumb"
            :class="{ active: i === activeIndex }"
            :aria-label="`Фото ${i + 1}`"
            @mouseenter="activeIndex = i"
            @focus="activeIndex = i"
            @click.prevent.stop="activeIndex = i"
          />
        </div>

        <div class="image-bottom">
          <span>{{ tour.destination }} · {{ tour.city }}</span>
        </div>
      </div>

      <div class="content">
        <div class="score-row">
          <span v-if="tour.troveScore > 0" class="score">
            <Sparkles :size="13" /> Trove Score {{ tour.troveScore }}
          </span>
          <span class="reviews">{{ tour.reviews.toLocaleString('ru-RU') }} отзывов</span>
        </div>

        <h3>{{ `${tour.hotel} ${tour.tags[0] ?? ''}` }}</h3>
        <p class="hotel">{{ tour.hotel }}</p>

        <div class="details">
          <span><Clock3 :size="15" /> {{ tour.duration }} ночей</span>
          <span><Utensils :size="15" /> {{ mealLabel[tour.meal] ?? tour.meal }}</span>
          <span v-if="tour.flight.direct"><Plane :size="15" /> Прямой рейс</span>
        </div>

        <div class="price-row">
          <div>
            <small>от</small>
            <strong>{{ formatPrice(tour.price) }}</strong>
            <small> / чел.</small>
          </div>
          <div class="details-link">Смотреть <ArrowRight :size="15" class="arrow-icon" /></div>
        </div>
      </div>
    </article>
  </NuxtLink>
</template>

<script setup lang="ts">
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { computed, onMounted, ref } from 'vue'
import { ArrowRight, Clock3, Heart, Plane, Sparkles, Star, Utensils } from '@lucide/vue'
import type { Tour } from '../../../../types/tours'
import { badgeLabel, formatPrice, mealLabel } from '@entities/tours/model/tour'
import { useAuth } from '../../../../composables/useAuth'
import { usePersonalization } from '../../../../composables/usePersonalization'

const { toTravel } = useTravelNavigation()
const props = defineProps<{
  tour: Tour
  compact?: boolean
}>()

const auth = useAuth()
const personalization = usePersonalization()
const fallback = '/images/trove-landscape.svg'

const activeIndex = ref(0)
const activeImage = computed(
  () => props.tour.images?.[activeIndex.value] || props.tour.image || fallback,
)

const isFavorite = (id: string) => personalization.isFavorite(id)

const toggleFavorite = async () => {
  await auth.load()
  if (!auth.user.value) {
    await navigateTo({ path: '/auth/login', query: { redirect: `/tours/${props.tour.id}` } })
    return
  }
  await personalization.toggleFavorite(props.tour.id)
}

const fallbackImage = (event: Event) => {
  const image = event.target as HTMLImageElement
  if (!image.src.endsWith(fallback)) image.src = fallback
}

const ratingValue = computed(() => {
  const r = Number(props.tour.rating) || 0
  return Math.round(r * 10) / 10
})

const ratingClass = computed(() => {
  const r = ratingValue.value
  if (r < 3) return 'rating--bad'
  if (r < 5) return 'rating--low'
  if (r < 7) return 'rating--mid'
  if (r < 8) return 'rating--good'
  if (r < 9) return 'rating--great'
  return 'rating--excellent'
})

onMounted(async () => {
  if (auth.user.value) await personalization.load()
})
</script>

<style scoped lang="scss">
.link { text-decoration: none !important; }

.tour-card {
  display: flex;
  flex-direction: column;
  min-height: 460px;
  overflow: hidden;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 18px;
  box-shadow: var(--shadow-xs);
  transition: transform var(--duration) var(--ease), box-shadow var(--duration) var(--ease), border-color var(--duration) var(--ease);
}
.tour-card:hover, .link:focus-visible .tour-card {
  transform: translateY(-4px);
  border-color: var(--line-strong);
  box-shadow: var(--shadow-md);
}
.tour-card:active { transform: translateY(-1px) scale(.995); }

.tour-card--compact { min-height: 420px; }
.tour-card--compact .image-wrap { height: 200px; }
.tour-card--compact .content h3 { font-size: 18px; }
.tour-card--compact .price-row strong { font-size: 22px; }

.image-link {
  flex: 0 0 auto;
  position: relative;
  display: block;
  color: #fff !important;
  text-decoration: none !important;
}
.image-wrap {
  height: 238px;
  overflow: hidden;
  background: var(--surface-2);
}
.image-wrap img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  transition: transform 650ms var(--ease);
}
.tour-card:hover .image-wrap img { transform: scale(1.045); }

.badge {
  position: absolute;
  left: 13px;
  top: 13px;
  padding: 7px 10px;
  border-radius: var(--radius-pill);
  background: rgba(255, 255, 255, .94);
  color: var(--ink);
  font-size: 10px;
  font-weight: 800;
  box-shadow: 0 5px 18px rgba(0, 0, 0, .09);
  backdrop-filter: blur(10px);
  z-index: 4;
}
.badge--hot { color: #c83f35; }
.badge--sale { color: #8a5a00; }
.badge--recommended { color: var(--green); }
.badge--new { color: #526eaf; }

.favorite {
  position: absolute;
  right: 13px;
  top: 13px;
  z-index: 4;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(255, 255, 255, .7);
  border-radius: 50%;
  background: rgba(255, 255, 255, .92);
  color: var(--ink);
  cursor: pointer;
  box-shadow: 0 5px 18px rgba(0, 0, 0, .08);
  backdrop-filter: blur(10px);
  transition: transform .18s var(--ease), color .18s var(--ease);
}
.favorite:hover { transform: scale(1.08); }
.favorite:active { transform: scale(.92); }
.favorite.active { color: var(--brand); }
.favorite.active svg { animation: favorite-pop 260ms var(--ease-spring); }
@keyframes favorite-pop { 0% { transform: scale(.72); } 65% { transform: scale(1.2); } 100% { transform: scale(1); } }

.rating-badge {
  position: absolute;
  left: 12px;
  top: 12px;                
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 8px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 800;
  background: rgba(0, 0, 0, .55);  
  backdrop-filter: blur(6px);
  color: #fff;

}
.rating-badge--no-badge { top: 13px; }

.rating--bad       { color: #fca5a5; }  
.rating--low       { color: #f87171; }
.rating--mid       { color: #fbbf24; }
.rating--good      { color: #fde047; }
.rating--great     { color: #4ade80; }
.rating--excellent { color: #22c55e; }

/* Страна/город */
.image-bottom {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 24px;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 2px 9px rgba(0, 0, 0, .55);
}

/* Полоски-индикаторы слайдера */
.thumbs {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  display: flex;
  gap: 4px;
  padding: 0 12px 10px;
  pointer-events: none;
}
.thumb {
  flex: 1 1 0;
  min-width: 0;
  height: 4px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, .45);
  cursor: pointer;
  pointer-events: auto;
  transition: background .2s var(--ease);
}
.thumb:hover { background: rgba(255, 255, 255, .7); }
.thumb.active { background: #fff; }

/* Контент */
.content {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  padding: 17px 18px 18px;
}
.score-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 7px;
}
.score {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--green);
  font-size: 10px;
  font-weight: 800;
}
.reviews { color: var(--muted); font-size: 10px; }
.content h3 {
  margin: 9px 0 3px;
  color: var(--ink);
  font-family: var(--font-display);
  font-size: 21px;
  line-height: 1.1;
  font-weight: 800;
  letter-spacing: -.04em;
}
.hotel { margin: 0; color: var(--muted); font-size: 13px; }

.details {
  display: flex;
  height: 100%;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin-top: auto;
  padding-top: 14px;
}
.details span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ink-2);
  font-size: 11px;
}
.details svg { color: var(--muted-2); }

.price-row {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
.price-row > div { display: flex; align-items: baseline; gap: 4px; }
.price-row small { color: var(--muted); font-size: 10px; }
.price-row strong {
  font-family: var(--font-display);
  font-size: 26px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: -.045em;
}
.details-link {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--ink) !important;
  text-decoration: none !important;
  font-size: 12px;
  font-weight: 800;
}
.details-link:hover { color: var(--brand-dark) !important; }
.arrow-icon { align-self: center; }

@media (max-width: 650px) {
  .image-wrap { height: 220px; }
  .content h3 { font-size: 20px; }
  .rating-badge { top: 59px; font-size: 12px; }
}
</style>
@media (prefers-reduced-motion: reduce) {
  .tour-card, .image-wrap img, .favorite { transition: none; }
  .favorite.active svg { animation: none; }
}
