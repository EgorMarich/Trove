<template>
  <div v-if="tour" class="page">
    <nav class="breadcrumbs" aria-label="Хлебные крошки">
      <NuxtLink to="/">Главная</NuxtLink><span>/</span>
      <NuxtLink to="/tours">Туры</NuxtLink><span>/</span>
      <strong>{{ tour.destination }}</strong>
    </nav>

    <div class="hero">
      <!-- ГАЛЕРЕЯ -->
      <div class="visual">
        <img :src="activeImage" :alt="tour.hotel" loading="eager" />

        <div class="visual-top">
          <span>{{ tour.badge ? badgeLabel[tour.badge] : 'Подобрано Trove' }}</span>
        </div>

        <template v-if="tour.images.length > 1">
          <button class="nav prev" type="button" @click="prevImage">‹</button>
          <button class="nav next" type="button" @click="nextImage">›</button>
          <div class="dots">
            <button
              v-for="(_, i) in tour.images"
              :key="i"
              type="button"
              class="dot"
              :class="{ active: i === activeIndex }"
              :aria-label="`Фото ${i + 1}`"
              @click="activeIndex = i"
            />
          </div>
        </template>
      </div>

      <!-- ИНФО -->
      <div class="hero__info">
        <span class="kicker">{{ tour.destination }} · {{ tour.city }}</span>

        <div class="title-row">
          <h1>{{ tour.hotel }}</h1>
          <button class="favorite-detail" type="button" @click="toggleFavorite">
            {{ isFavorite ? '♥' : '♡' }}
            <span>{{ isFavorite ? 'В избранном' : 'В избранное' }}</span>
          </button>
        </div>

        <p class="hotel">{{ tour.hotel }}</p>

        <div class="rating">
          <span v-if="tour.rating > 1">★ {{ tour.rating.toFixed(1) }}</span>
          <span v-if="tour.reviews">{{ tour.reviews.toLocaleString('ru-RU') }} отзывов</span>
        </div>

        <div class="tags">
          <span v-for="tag in tour.tags" :key="tag">{{ tag }}</span>
        </div>

        <!-- услуги тура (серые) + флаги (цветные) -->
        <div v-if="tour.services?.length" class="chips">
          <span v-for="s in tour.services" :key="s" class="chip">{{ s }}</span>
        </div>
        <div v-if="tour.tourFlags?.length" class="chips">
          <span v-for="f in tour.tourFlags" :key="f" class="chip chip--flag">{{ f }}</span>
        </div>

        <div class="trip-grid">
          <div><span class="trip-grid-title">Вылет</span><strong>{{ tour.departureDate }}</strong><span class="from">{{ tour.departure }}</span></div>
          <div><span class="trip-grid-title">Длительность</span><strong>{{ tour.duration }} ночей</strong><span class="how-long">{{ mealLabel[tour.meal] ?? tour.meal }}</span></div>
          <div v-if="tour.beachLine"><small>Пляж</small><strong>{{ tour.beachLine }}-я линия</strong></div>
          <div v-else-if="tour.flight.direct"><small>Перелёт</small><strong>Прямой</strong></div>
        </div>

        <div class="price">
          <small>{{ tour.fullPrice ? 'Полная цена' : 'Цена на момент поиска' }}</small>
          <strong>{{ formatPrice(tour.fullPrice ?? tour.price) }}</strong>
        </div>

        <div class="trust">
          <span>Источник: {{ providerName }}</span>
          <span>Обновлено {{ updatedLabel }}</span>
        </div>

        <template v-if="tour.description">
          <p class="desc" :class="{ expanded: descExpanded }">{{ tour.description }}</p>
          <button
            v-if="tour.description.length > 220"
            type="button"
            class="link-btn"
            @click="descExpanded = !descExpanded"
          >
            {{ descExpanded ? 'Свернуть' : 'Читать полностью' }}
          </button>
        </template>

        <div v-if="tour.hotelFacilities?.length" class="amenities">
          <div v-for="f in tour.hotelFacilities" :key="f" class="amenity">
            <component :is="iconFor(f)" :size="16" class="amenity-icon" />
            <span class="amenity-label">{{ f }}</span>
          </div>
        </div>

        <div class="action-note">
          <ShieldCheck :size="16" />
          <span>Цена и наличие перепроверяются у оператора перед бронированием.</span>
        </div>

        <a
          v-if="tour.tourUrl"
          :href="tour.tourUrl"
          target="_blank"
          rel="noopener"
          class="primary"
        >
          Перейти к оператору →
        </a>
        <button v-else class="primary" disabled>Ссылка на бронирование недоступна</button>
      </div>
    </div>

    <!-- МАРШРУТ -->
    <section v-if="tour.departure" class="route-card">
      <div>
        <span class="kicker">Маршрут</span>
        <h2>{{ tour.departure }} → {{ tour.destination }}</h2>
      </div>
      <div class="route-times">
        <span>{{ tour.departureDate }}</span>
        <i></i>
        <span>{{ tour.duration }} ночей</span>
      </div>
      <span>{{ tour.flight.direct ? 'Прямой перелёт' : 'Перелёт уточняется у оператора' }}</span>
    </section>

    <!-- НОМЕРА -->
    <section v-if="roomsLoading || rooms.length" class="rooms-section">
      <h2>Номера в отеле</h2>
      <p v-if="roomsLoading" class="rooms-loading">Загружаем информацию о номерах…</p>
      <p v-else-if="roomsError" class="rooms-error">{{ roomsError }}</p>
      <div v-else class="rooms-grid">
        <article v-for="(room, i) in rooms" :key="room.id || room.name || i" class="room-card">
          <div v-if="room.photos?.length" class="room-photo">
            <img :src="room.photos[0].url" :alt="room.name" loading="lazy" />
          </div>
          <div class="room-body">
            <h3>{{ room.name }}</h3>
            <p v-if="room.description">{{ room.description }}</p>
            <div v-if="room.amenities?.length" class="room-amenities">
              <span v-for="(a, idx) in room.amenities" :key="a.id || a.name || idx">
                {{ a.name || a }}
              </span>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- ОТЕЛЬ -->
    <section v-if="tour.latitude || tour.phone" class="hotel-card">
      <div>
        <span class="kicker">Отель</span>
        <h2>{{ tour.hotel }}</h2>
        <p>{{ tour.destination }} · {{ tour.city }}</p>
      </div>
      <div class="hotel-meta">
        <a
          v-if="tour.latitude && tour.longitude"
          :href="`https://maps.google.com/?q=${tour.latitude},${tour.longitude}`"
          target="_blank"
          rel="noopener"
        >📍 Показать на карте</a>
        <a v-if="tour.phone" :href="`tel:${tour.phone}`">📞 {{ tour.phone }}</a>
      </div>
    </section>

    <!-- МОБИЛЬНАЯ ПАНЕЛЬ -->
    <div class="mobile-booking-bar">
      <div>
        <small>от</small>
        <strong>{{ formatPrice(tour.fullPrice ?? tour.price) }}</strong>
        <span>/ чел.</span>
      </div>
      <a v-if="tour.tourUrl" :href="tour.tourUrl" target="_blank" rel="noopener">К оператору</a>
    </div>
  </div>

  <div v-else-if="loading" class="detail-loading trove-container">
    <div class="loading-photo"></div>
    <div class="loading-copy"><i></i><b></b><span></span><span></span><div></div></div>
  </div>
  <div v-else class="not-found">
    <div>🐱</div>
    <h1>Тур не найден</h1>
    <NuxtLink to="/tours">Вернуться к поиску</NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ShieldCheck, Star, Torus } from '@lucide/vue'
import { formatPrice, badgeLabel } from '@entities/tours/model/tour'
import { useTours } from '@composables/useTours'
import { useApi } from '@composables/useApi'
import type { Tour } from '~/types/tours'
import { useAnalytics } from '../../../composables/useAnalytics'
import { useAuth } from '../../../composables/useAuth'
import { usePersonalization } from '../../../composables/usePersonalization'
import {
  Waves, Wifi, Utensils, Car, Dumbbell, Sparkles, Snowflake, Coffee,
  Tv, Bath, Wind, Trees, Sun, Umbrella, Baby, PawPrint, Accessibility,
  Check, Phone, MapPin, Clock,
} from '@lucide/vue'

const facilityIcons: Record<string, any> = {
  'бассейн': Waves,
  'открытый бассейн': Waves,
  'крытый бассейн': Waves,
  'wi-fi': Wifi,
  'wifi': Wifi,
  'интернет': Wifi,
  'ресторан': Utensils,
  'питание': Utensils,
  'парковка': Car,
  'трансфер': Car,
  'спа': Sparkles,
  'спа-центр': Sparkles,
  'фитнес': Dumbbell,
  'фитнес-центр': Dumbbell,
  'кондиционер': Snowflake,
  'бар': Coffee,
  'кафе': Coffee,
  'телевизор': Tv,
  'tv': Tv,
  'ванная': Bath,
  'душ': Bath,
  'балкон': Wind,
  'терраса': Wind,
  'сад': Trees,
  'пляж': Umbrella,
  'собственный пляж': Umbrella,
  'для детей': Baby,
  'детский клуб': Baby,
  'с животными': PawPrint,
  'пандус': Accessibility,
  'лифт': Accessibility,
}

const iconFor = (name: string) => {
  const key = name.toLowerCase().trim()
  return facilityIcons[key] ?? Check
}

const route = useRoute()
const analytics = useAnalytics()
const auth = useAuth()
const api = useApi()
const { getDetail } = useTours()
const personalization = usePersonalization()

const tour = ref<Tour | null>(null)
const providerName = ref('Trove')
const providerId = ref('')
const loading = ref(true)

const activeIndex = ref(0)
const descExpanded = ref(false)

const rooms = ref<any[]>([])
const roomsLoading = ref(false)
const roomsError = ref<string | null>(null)

const activeImage = computed(
  () => tour.value?.images?.[activeIndex.value] || tour.value?.image || '',
)

const updatedLabel = computed(() =>
  tour.value
    ? new Date(tour.value.priceUpdatedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : '',
)

const isFavorite = computed(() =>
  tour.value ? personalization.isFavorite(tour.value.id) : false,
)

const mealLabel: Record<string, string> = {
  AI: 'Всё включено',
  UAI: 'Ультра всё включено',
  BB: 'Завтраки',
  HB: 'Полупансион',
  FB: 'Полный пансион',
  RO: 'Без питания',
}

const prevImage = () => {
  if (!tour.value?.images?.length) return
  activeIndex.value = (activeIndex.value - 1 + tour.value.images.length) % tour.value.images.length
}
const nextImage = () => {
  if (!tour.value?.images?.length) return
  activeIndex.value = (activeIndex.value + 1) % tour.value.images.length
}

const toggleFavorite = async () => {
  if (!tour.value) return
  await auth.load()
  if (!auth.user.value) {
    await navigateTo({ path: '/auth/login', query: { redirect: `/tours/${tour.value.id}` } })
    return
  }
  await personalization.toggleFavorite(tour.value.id)
}

onMounted(async () => {
  void analytics.track('offer_viewed', { offerId: String(route.params.id) })
  const detail = await getDetail(String(route.params.id))
  if (detail) {
    tour.value = detail.item
    personalization.addViewed(detail.item.id)
    providerId.value = detail.provider.id
    providerName.value = detail.provider.name

    if (detail.item.hotelId) {
      roomsLoading.value = true
      try {
        const res = await api<{ result?: any[]; rooms?: any[] }>(
          `/api/hotels/${detail.item.hotelId}/rooms`,
        )
        rooms.value = res.result ?? res.rooms ?? []
      } catch (e) {
        roomsError.value = e instanceof Error ? e.message : 'Не удалось загрузить номера'
      } finally {
        roomsLoading.value = false
      }
    }
  }
  loading.value = false
})
</script>

<style scoped lang="scss">
.page{width:min(1240px,calc(100% - 48px));margin:auto;padding:22px 0 88px}
.breadcrumbs{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:12px}
.breadcrumbs a{color:var(--muted)!important;text-decoration:none!important}
.breadcrumbs a:hover{color:var(--ink)!important}
.breadcrumbs strong{color:var(--ink);font-weight:800}

.hero{display:grid;grid-template-columns:1.03fr .97fr;margin-top:16px;overflow:hidden;background:var(--paper);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow-sm)}

.visual{height:660px;background:var(--surface);position:relative}
.visual img{width:100%;height:100%;display:block;object-fit:cover;transition:opacity .2s}
.visual:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.22),transparent 24%,transparent 60%,rgba(0,0,0,.45));pointer-events:none}

.visual-top,.visual-bottom{position:absolute;left:18px;right:18px;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:12px}
.visual-top{top:18px}
.visual-bottom{bottom:52px}
.visual-top span,.visual-bottom span{display:inline-flex;align-items:center;gap:5px;padding:7px 10px;border-radius:999px;background:rgba(16,32,25,.72);color:#fff;font-size:10px;font-weight:800;backdrop-filter:blur(12px)}
.visual-top button{display:grid;place-items:center;width:40px;height:40px;border:1px solid rgba(255,255,255,.65);border-radius:50%;background:rgba(255,255,255,.88);color:var(--brand);cursor:pointer}

/* Стрелки */
.nav{
  position:absolute;top:50%;transform:translateY(-50%);z-index:4;
  width:40px;height:40px;display:grid;place-items:center;
  border:0;border-radius:50%;
  background:rgba(255,255,255,.85);color:var(--ink);
  font-size:22px;line-height:1;cursor:pointer;
  opacity:0;transition:opacity .2s;
}
.visual:hover .nav{opacity:1}
.nav.prev{left:12px}
.nav.next{right:12px}

/* Точки */
.dots{
  position:absolute;left:0;right:0;bottom:14px;z-index:4;
  display:flex;justify-content:center;gap:6px;
  pointer-events:none;
}
.dot{
  width:8px;height:8px;padding:0;border:0;border-radius:50%;
  background:rgba(255,255,255,.5);
  pointer-events:auto;cursor:pointer;
  transition:background .2s,transform .2s;
}
.dot.active{background:#fff;transform:scale(1.3)}
.dot:hover{background:rgba(255,255,255,.85)}

.hero__info{padding:38px 36px;display:flex;flex-direction:column}
.kicker{font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:var(--green);font-weight:800}
.title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.hero h1{flex:1;margin:9px 0 6px;font-family:var(--font-display);font-size:clamp(34px,3.4vw,48px);line-height:1.02;font-weight:800;letter-spacing:-.05em}
.favorite-detail{display:inline-flex;align-items:center;gap:7px;min-height:42px;padding:0 12px;border:1px solid var(--line-strong);border-radius:11px;background:var(--paper);color:var(--ink);font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap}
.favorite-detail:hover{border-color:var(--brand);color:var(--brand-dark)}
.hotel{margin:0;color:var(--muted);font-size:14px}
.rating{display:flex;align-items:center;gap:7px;margin:16px 0;color:var(--ink);font-size:15px;font-weight:800}
.rating span{color:var(--muted);font-size:12px;font-weight:500}
.tags{display:flex;gap:6px;flex-wrap:wrap}
.tags span{padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink-2);font-size:10px;font-weight:800}

.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.chip{padding:5px 9px;border-radius:8px;background:var(--surface);color:var(--muted);font-size:11px;font-weight:700}
.chip--flag{background:#fef3c7;color:#92400e}

.trip-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;margin-top:22px;overflow:hidden;border:1px solid var(--line);border-radius:13px;background:var(--line)}
.trip-grid>div{padding:12px;background:var(--paper)}.trip-grid span{display:block;color:var(--muted);font-size:10px;}
.trip-grid-title{ font-size: 14px !important; font-weight: 500;}
.trip-grid strong{display:block;margin:4px 0;font-size:16px}
.from,.how-long { margin-top: -6px !important;}

.price{margin-top:24px}
.price small,.price span{display:block;color:var(--muted);font-size:11px}
.price strong{display:block;margin:4px 0;font-family:var(--font-display);font-size:44px;line-height:1;font-weight:800;letter-spacing:-.055em}

.trust{display:flex;justify-content:space-between;gap:12px;margin-top:17px;padding:12px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);color:var(--muted);font-size:10px}

.desc{margin:14px 0 0;color:#4b5563;font-size:13px;line-height:1.55;max-height:5.2em;overflow:hidden}
.desc.expanded{max-height:none}
.link-btn{margin-top:6px;border:0;background:transparent;color:var(--brand-dark);font-size:12px;font-weight:700;cursor:pointer;padding:0;text-align:left}

/* Удобства: серые иконки без обводки */
.amenities{display:flex;flex-wrap:wrap;gap:10px 18px;margin-top:16px}
.amenity{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:12px}
.amenity-icon{color:var(--muted-2);flex:0 0 auto} /* просто иконка, без фона */
.amenity-label{font-weight:600}


.action-note{display:flex;align-items:flex-start;gap:8px;margin-top:11px;padding:11px 12px;border-radius:11px;background:var(--surface);color:var(--muted);font-size:10px;line-height:1.45}
.action-note svg{flex:0 0 auto;color:var(--green)}
.primary{display:flex;align-items:center;justify-content:center;width:100%;min-height:54px;margin-top:13px;border:0;border-radius:12px;background:var(--brand);color:#fff;font-size:13px;font-weight:800;cursor:pointer;text-decoration:none;transition:.2s}
.primary:hover{background:var(--brand-dark);transform:translateY(-1px);box-shadow:var(--shadow-md)}
.primary:disabled{opacity:.55;cursor:not-allowed}

.route-card,.hotel-card{display:grid;grid-template-columns:1fr auto auto;align-items:end;gap:24px;margin-top:18px;padding:25px;background:var(--paper);border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-xs)}
.route-card h2,.hotel-card h2{margin:7px 0 0;font-family:var(--font-display);font-size:24px;line-height:1.05;letter-spacing:-.04em}
.route-times{display:flex;align-items:center;gap:14px;font-family:var(--font-display);font-size:20px;font-weight:800}
.route-times i{width:70px;height:1px;background:var(--line-strong)}
.route-card > span{color:var(--muted);font-size:11px}
.hotel-meta{display:flex;gap:14px;flex-wrap:wrap;font-size:12px}
.hotel-meta a{color:var(--brand-dark);text-decoration:none;font-weight:700}
.hotel-meta a:hover{text-decoration:underline}

/* Номера */
.rooms-section{margin-top:28px;padding:24px;background:var(--paper);border:1px solid var(--line);border-radius:20px}
.rooms-section h2{margin:0 0 16px;font-family:var(--font-display);font-size:26px;letter-spacing:-.03em}
.rooms-loading,.rooms-error{color:var(--muted);font-size:13px}
.rooms-error{color:var(--danger)}
.rooms-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
.room-card{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--paper)}
.room-photo img{width:100%;height:160px;object-fit:cover;display:block}
.room-body{padding:14px}
.room-body h3{margin:0 0 6px;font-size:15px;font-weight:800}
.room-body p{margin:0 0 8px;color:var(--muted);font-size:12px;line-height:1.5}
.room-amenities{display:flex;flex-wrap:wrap;gap:5px}
.room-amenities span{padding:3px 7px;border-radius:6px;background:var(--surface);color:var(--muted-2);font-size:10px;font-weight:700}

.detail-loading{display:grid;grid-template-columns:1fr 1fr;gap:24px;padding:30px 0}
.loading-photo,.loading-copy{border-radius:20px;background:linear-gradient(90deg,var(--surface) 25%,var(--surface-2) 50%,var(--surface) 75%);background-size:200% 100%;animation:shimmer 1.4s infinite}
.loading-photo{height:620px}.loading-copy{height:620px}
.not-found{text-align:center;padding:100px 20px}
.not-found>div{font-size:48px}
.not-found a{color:var(--ink);font-weight:800}

.mobile-booking-bar{display:none}
@keyframes shimmer{to{background-position:-200% 0}}

@media(max-width:900px){
  .hero{grid-template-columns:1fr}
  .visual{height:430px}
  .hero__info{padding:28px 24px}
  .route-card,.hotel-card{grid-template-columns:1fr}
  .detail-loading{grid-template-columns:1fr}
  .loading-photo{height:380px}
  .mobile-booking-bar{position:fixed;left:12px;right:12px;bottom:12px;z-index:90;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 10px 10px 16px;background:color-mix(in srgb,var(--paper) 94%,transparent);border:1px solid var(--line-strong);border-radius:16px;box-shadow:var(--shadow-lg);backdrop-filter:blur(16px)}
  .mobile-booking-bar>div{display:flex;align-items:baseline;gap:4px}
  .mobile-booking-bar small,.mobile-booking-bar span{color:var(--muted);font-size:9px}
  .mobile-booking-bar strong{font-family:var(--font-display);font-size:21px;letter-spacing:-.04em}
  .mobile-booking-bar a{min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border-radius:11px;background:var(--brand);color:#fff;font-size:12px;font-weight:800;text-decoration:none}
}
@media(max-width:560px){
  .page{width:calc(100% - 32px);padding-top:16px}
  .visual{height:330px}
  .title-row{display:block}
  .favorite-detail{margin-top:8px}
  .hero h1{font-size:34px}
  .trip-grid{grid-template-columns:1fr}
  .route-times{font-size:18px}
  .route-times i{width:38px}
  .rooms-grid{grid-template-columns:1fr}
  .mobile-booking-bar{bottom:8px}
}
</style>