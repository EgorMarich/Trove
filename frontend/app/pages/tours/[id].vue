<template>
  <div v-if="tour" class="page">
    <nav class="breadcrumbs" aria-label="Хлебные крошки">
      <NuxtLink :to="toTravel('/')">Главная</NuxtLink><span>/</span>
      <NuxtLink :to="travelLink('/tours')">Туры</NuxtLink><span>/</span>
      <strong>{{ tour.destination || 'Предложение' }}</strong>
    </nav>

    <header class="detail-header">
      <div>
        <p v-if="locationLabel" class="location"><MapPin :size="16" /> {{ locationLabel }}</p>
        <h1>{{ tour.hotel || tour.title || 'Тур' }}</h1>
        <div v-if="tour.rating > 1 || tour.reviews || tour.tags?.length" class="header-meta">
          <span v-if="tour.rating > 1" class="rating"><Star :size="16" fill="currentColor" /> {{ tour.rating.toFixed(1) }}</span>
          <span v-if="tour.reviews > 0">{{ tour.reviews.toLocaleString('ru-RU') }} отзывов</span>
          <span v-for="tag in tour.tags" :key="tag" class="tag">{{ tag }}</span>
        </div>
      </div>
      <div class="favorite-area">
        <button class="favorite-detail" type="button" :aria-pressed="isFavorite" :disabled="favoriteLoading" @click="toggleFavorite">
          <Heart :size="20" :fill="isFavorite ? 'currentColor' : 'none'" />
          <span>{{ isFavorite ? 'В избранном' : 'В избранное' }}</span>
        </button>
        <p v-if="favoriteError" class="favorite-error" role="alert">{{ favoriteError }}</p>
        <CompareButton v-if="tour.inventory !== 'hotel'" :selected="comparison.selected(tour.id)" :disabled="!comparison.ready.value" @toggle="comparison.addOrRemove(tour)" />
        <NuxtLink v-if="comparison.count.value" :to="toTravel('/compare')" class="detail-compare-link">К сравнению ({{ comparison.count.value }})</NuxtLink>
        <p v-if="comparison.message.value" class="compare-message" aria-live="polite">{{ comparison.message.value }}</p>
      </div>
    </header>

    <nav class="section-nav" aria-label="Разделы предложения">
      <a v-for="section in sections" :key="section.id" :href="'#' + section.id" @click.prevent="goToSection(section.id)">{{ section.label }}</a>
    </nav>
    <div class="detail-layout">
        <section class="gallery" aria-label="Фотографии отеля" @keydown.left.prevent="prevImage" @keydown.right.prevent="nextImage">
          <div class="visual">
            <img v-if="activeImage" :key="activeImage" :src="activeImage" :alt="`Фото отеля ${tour.hotel || tour.title}, ${activeIndex + 1}`" loading="eager" @error="markPhotoFailed(activeImage)" />
            <div v-else class="photo-empty">
              <img src="/images/bagage.png" alt="" />
              <span>Фотографии отеля недоступны</span>
            </div>
            <span v-if="tour.badge && badgeLabel[tour.badge]" class="photo-badge">{{ badgeLabel[tour.badge] }}</span>
            <button v-if="activeImage" type="button" class="expand-photo" @click="galleryOpen = true"><Maximize2 :size="16" /> Все фото · {{ photos.length }}</button>
            <template v-if="photos.length > 1">
              <button class="photo-nav prev" type="button" aria-label="Предыдущее фото" @click="prevImage"><ChevronLeft :size="23" /></button>
              <button class="photo-nav next" type="button" aria-label="Следующее фото" @click="nextImage"><ChevronRight :size="23" /></button>
              <span class="photo-counter" aria-live="polite">{{ activeIndex + 1 }} / {{ photos.length }}</span>
            </template>
          </div>
          <div v-if="photos.length > 1" class="thumbnails">
            <button v-for="(image, i) in photos" :key="image" type="button" :class="{ active: i === activeIndex }" :aria-label="`Показать фото ${i + 1}`" :aria-pressed="i === activeIndex" @click="activeIndex = i">
              <img :src="image" alt="" loading="lazy" @error="markPhotoFailed(image)" />
            </button>
          </div>
          <PhotoViewer :open="galleryOpen" :photos="photos" :index="activeIndex" :title="tour.hotel || tour.title || 'Отель'" @select="activeIndex = $event" @close="galleryOpen = false" @failed="markPhotoFailed" />
        </section>

      <aside class="booking-column" aria-label="Стоимость и бронирование">
        <div class="booking-card">
          <div class="booking-top">
            <span>{{ price.full ? 'Полная цена' : 'Цена предложения' }}</span>
            <strong class="price-value">{{ price.label }}</strong>
            <span v-if="updatedLabel" class="updated">Обновлено {{ updatedLabel }}</span>
          </div>
          <div v-if="detailsEnabled" class="check-summary">
            <div v-if="lastQuote" class="quote"><span>Цена по последней проверке</span><strong>{{ lastQuote.label }}</strong><small v-if="lastQuote.checkedAt">{{ lastQuote.checkedAt }}</small></div>
            <p v-if="offerDetails?.status === 'unavailable'" role="status">По данным оператора предложение недоступно.</p>
            <button class="link-btn check-link" type="button" :disabled="detailsLoading" @click="checkFromSummary">{{ detailsLoading ? 'Проверяем…' : lastQuote ? 'Повторить проверку' : 'Уточнить цену и наличие' }}</button>
            <small>Исходная и уточнённая цены могут различаться; проверка не резервирует тур.</small>
          </div>
          <dl class="booking-summary">
            <div v-if="tour.departureDate"><dt>{{ tour.inventory === 'hotel' ? 'Заезд' : 'Вылет' }}</dt><dd>{{ tour.departureDate }}</dd></div>
            <div v-if="tour.duration > 0"><dt>Длительность</dt><dd>{{ tour.duration }} ноч.</dd></div>
            <div v-if="guests"><dt>Туристы</dt><dd>{{ guests }}</dd></div>
            <div v-if="meal"><dt>Питание</dt><dd>{{ meal }}</dd></div>
            <div v-if="tour.room"><dt>Размещение</dt><dd>{{ tour.room }}</dd></div>
            <div><dt>Источник</dt><dd>{{ providerName }}</dd></div>
            <div v-if="tour.operator"><dt>Туроператор</dt><dd>{{ tour.operator }}</dd></div>
          </dl>
          <div ref="bookingActions" id="tour-booking" tabindex="-1" class="booking-actions">
          <a v-if="bookingUrl" :href="bookingUrl" target="_blank" rel="noopener noreferrer" class="primary">Перейти к оператору <ArrowUpRight :size="19" /></a>
          <PartnerSearch v-else-if="commerceMode === 'partner-search'" :key="tour.id" :offer-id="tour.id" @availability="partnerAvailable = $event" />
          <button v-else type="button" class="primary" disabled>Бронирование недоступно</button>
          <div v-if="bookingUrl" class="action-note"><ShieldCheck :size="20" /><span>Проверьте актуальную цену и наличие у оператора перед оплатой.</span></div>
          </div>
          <RadarWatchButton v-if="['sletat','booking-com'].includes(providerId) && tour.priceUpdatedAt" :key="tour.id + tour.priceUpdatedAt" :offer-id="tour.id" :provider-id="providerId" :seen-at="tour.priceUpdatedAt" />
        </div>
        <div class="travel-note">
          <img src="/images/passport.png" alt="" loading="lazy" />
          <p><strong>Перед бронированием</strong><span>Уточните условия оплаты, багажа, отмены и необходимые документы у оператора.</span></p>
        </div>
      </aside>

      <div class="detail-main">
        <section id="tour-overview" class="panel" tabindex="-1">
          <h2>{{ tour.inventory === 'hotel' ? 'О проживании' : 'О туре' }}</h2>
          <div class="trip-grid">
            <div><CalendarDays :size="21" /><div><span>{{ tour.inventory === 'hotel' ? 'Дата заезда' : 'Дата вылета' }}</span><strong>{{ tour.departureDate || 'Уточняется' }}</strong></div></div>
            <div v-if="tour.inventory !== 'hotel'"><Plane :size="21" /><div><span>Откуда</span><strong>{{ tour.departure || 'Уточняется' }}</strong></div></div>
            <div><Clock :size="21" /><div><span>Длительность</span><strong>{{ tour.duration > 0 ? `${tour.duration} ноч.` : 'Уточняется' }}</strong></div></div>
            <div><Utensils :size="21" /><div><span>Питание</span><strong>{{ meal || 'Уточняется' }}</strong></div></div>
            <div v-if="tour.room"><BedDouble :size="21" /><div><span>Номер и размещение</span><strong>{{ tour.room }}</strong></div></div>
            <div v-if="tour.beachLine && tour.beachLine > 0"><Waves :size="21" /><div><span>Пляж</span><strong>{{ tour.beachLine }}-я линия</strong></div></div>
          </div>
          <div v-if="tour.mealDescription || tour.roomDescription" class="conditions">
            <p v-if="tour.mealDescription"><strong>Питание:</strong> {{ tour.mealDescription }}</p>
            <p v-if="tour.roomDescription"><strong>Размещение:</strong> {{ tour.roomDescription }}</p>
          </div>
          <div v-if="tour.services?.length || tour.tourFlags?.length" class="chips">
            <span v-for="service in tour.services" :key="'service-' + service" class="chip"><Check :size="14" /> {{ service }}</span>
            <span v-for="flag in tour.tourFlags" :key="'flag-' + flag" class="chip chip--flag">{{ flag }}</span>
          </div>
        </section>

        <section v-if="detailsEnabled" id="tour-conditions" class="panel" tabindex="-1">
          <h2>Актуальные условия тура</h2>
          <p>Запросим данные непосредственно у туроператора. Цена и наличие могут измениться перед бронированием.</p>
          <button class="link-btn" type="button" :disabled="detailsLoading" @click="loadOfferDetails">{{ detailsLoading ? 'Проверяем…' : 'Уточнить цену и условия' }}</button>
          <p v-if="detailsError" role="alert">{{ detailsError }}</p>
          <div v-if="offerDetails" aria-live="polite">
            <p v-if="offerDetails.status === 'pending'">Оператор ещё обрабатывает запрос. Повторите проверку позже.</p>
            <p v-else-if="offerDetails.status === 'unavailable'">Предложение недоступно по данным оператора.</p>
            <p v-else-if="offerDetails.status === 'error'">Оператор не подтвердил данные. Попробуйте позже.</p>
            <template v-else>
              <p v-if="lastQuote"><strong>Цена по последней проверке: {{ lastQuote.label }}</strong></p>
              <p v-if="offerDetails.operator">Туроператор: {{ offerDetails.operator }}</p>
              <p v-if="offerDetails.tourName">{{ offerDetails.tourName }}</p>
              <p v-if="offerDetails.hotelAvailability === 'available'">Наличие номера: доступен</p>
              <p v-else-if="offerDetails.hotelAvailability === 'on_request'">Номер по запросу</p>
              <p v-if="offerDetails.transportIncluded !== undefined">Перевозка: {{ offerDetails.transportIncluded ? 'включена' : 'не включена' }}</p>
              <ul v-if="offerDetails.services?.length"><li v-for="(service, index) in offerDetails.services" :key="index">{{ service.name }}</li></ul>
              <p v-if="!lastQuote">Уточнённая цена не предоставлена.</p>
            </template>
          </div>
        </section>

        <section v-if="tour.description || tour.hotelFacilities?.length" id="tour-hotel" class="panel" tabindex="-1">
          <h2>Об отеле</h2>
          <template v-if="tour.description">
            <p class="desc">{{ !descExpanded && tour.description.length > 220 ? tour.description.slice(0, 220).trimEnd() + "…" : tour.description }}</p>
            <button v-if="tour.description.length > 220" type="button" class="link-btn" :aria-expanded="descExpanded" @click="descExpanded = !descExpanded">
              {{ descExpanded ? 'Свернуть' : 'Читать полностью' }} <ChevronDown :size="16" :class="{ rotated: descExpanded }" />
            </button>
          </template>
          <template v-if="tour.hotelFacilities?.length">
            <h3>Удобства</h3>
            <div class="amenities">
              <div v-for="facility in tour.hotelFacilities" :key="facility" class="amenity">
                <component :is="iconFor(facility)" :size="19" />
                <span>{{ facility }}</span>
              </div>
            </div>
          </template>
        </section>

        <section v-if="tour.inventory !== 'hotel' && (tour.departure || tour.destination)" id="tour-route" class="panel route-card" tabindex="-1">
          <h2>Маршрут</h2>
          <div class="route-line">
            <div><span>Откуда</span><strong>{{ tour.departure || 'Уточняется' }}</strong></div>
            <span class="route-track"><Plane :size="21" /></span>
            <div><span>Куда</span><strong>{{ tour.destination || 'Уточняется' }}</strong><small v-if="tour.city">{{ tour.city }}</small></div>
          </div>
          <p>{{ tour.flight?.direct ? 'Прямой перелёт' : 'Условия перелёта уточняются у оператора' }}</p>
        </section>

        <section v-if="canLoadRooms || tour.roomTypes?.length" id="tour-rooms" class="panel rooms-section" tabindex="-1">
          <h2>Номера в отеле</h2>
          <p v-if="roomsLoading" role="status">Загружаем информацию о номерах…</p>
          <p v-else-if="roomsError" role="alert">{{ roomsError }} <button class="link-btn" type="button" @click="loadRooms">Повторить</button></p>
          <div v-else-if="rooms.length" class="rooms-grid">
            <article v-for="(room, i) in rooms" :key="room.id || i" class="room-card">
              <div v-if="roomPhoto(room)" class="room-photo">
                <img :src="roomPhoto(room)" :alt="room.name || 'Номер'" loading="lazy" @error="markPhotoFailed(roomPhoto(room))" />
              </div>
              <div class="room-body">
                <h3>{{ room.name || 'Номер' }}</h3>
                <p v-if="room.description">{{ room.description }}</p>
                <div v-if="room.amenities?.length" class="chips">
                  <span v-for="(a, idx) in room.amenities" :key="idx" class="chip">{{ typeof a === 'string' ? a : a?.name }}</span>
                </div>
              </div>
            </article>
          </div>
          <div v-else-if="tour.roomTypes?.length" class="chips">
            <span v-for="room in tour.roomTypes" :key="room" class="chip">{{ room }}</span>
          </div>
          <p v-else>Подробная информация о номерах пока недоступна.</p>
        </section>

        <section v-if="hasMap || tour.phone" id="tour-location" class="panel hotel-card" tabindex="-1">
          <h2>Расположение и контакты</h2>
          <p v-if="locationLabel">{{ locationLabel }}</p>
          <div class="hotel-meta">
            <a v-if="hasMap" :href="`https://maps.google.com/?q=${tour.latitude},${tour.longitude}`" target="_blank" rel="noopener noreferrer"><MapPin :size="18" /> Показать на карте <ArrowUpRight :size="15" /></a>
            <a v-if="tour.phone" :href="`tel:${tour.phone.replace(/[^+0-9]/g, '')}`"><Phone :size="18" /> {{ tour.phone }}</a>
          </div>
        </section>
      </div>


    </div>

    <div v-if="(bookingUrl || partnerAvailable) && !bookingVisible && !galleryOpen" class="mobile-booking-bar">
      <div><small>{{ price.full ? 'Полная цена' : 'Цена предложения' }}</small><strong>{{ price.label }}</strong></div>
      <a v-if="bookingUrl" :href="bookingUrl" target="_blank" rel="noopener noreferrer" class="primary">К оператору <ArrowUpRight :size="15" /></a>
      <button v-else type="button" class="primary" @click="goToSection('tour-booking')">К партнёрам <ArrowUpRight :size="15" /></button>
    </div>
  </div>

  <div v-else-if="loading" class="detail-loading trove-container" role="status" aria-label="Загрузка тура">
    <div class="loading-heading"></div>
    <div class="loading-layout"><div class="loading-photo"></div><div class="loading-copy"><i></i><b></b><span></span><span></span><div></div></div></div>
  </div>
  <div v-else class="not-found">
    <img src="/images/map.png" alt="" />
    <h1>Не удалось открыть тур</h1>
    <p>Предложение могло стать недоступным. Попробуйте загрузить его ещё раз или вернитесь к поиску.</p>
    <button class="primary" type="button" @click="loadTour">Повторить</button>
    <NuxtLink :to="travelLink('/tours')">Вернуться к поиску</NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { computed, onMounted, onBeforeUnmount, ref, watch, type Component } from 'vue'
import {
  ArrowUpRight, BedDouble, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  Heart, Plane, ShieldCheck, Star, Waves, Wifi, Utensils, Car, Dumbbell, Sparkles,
  Snowflake, Coffee, Tv, Bath, Wind, Trees, Umbrella, Baby, PawPrint, Accessibility,
  Check, Phone, MapPin, Clock, Maximize2,
} from '@lucide/vue'
import { badgeLabel } from '@entities/tours/model/tour'
import { useTours } from '@composables/useTours'
import { useApi } from '@composables/useApi'
import type { Tour, OfferDetails } from '../../../types/tours'
import { useAnalytics } from '../../../composables/useAnalytics'
import { useAuth } from '../../../composables/useAuth'
import { usePersonalization } from '../../../composables/usePersonalization'
import { useComparison } from '../../../composables/useComparison'
import CompareButton from '../../../features/comparison/ui/CompareButton.vue'
import RadarWatchButton from '../../../features/radar/ui/RadarWatchButton.vue'
import PhotoViewer from '../../../features/tour-detail/ui/PhotoViewer.vue'
import PartnerSearch from '../../../features/commerce/ui/PartnerSearch.vue'
import { coordinatesValid, mealName, offerPrice, priceDate, tourPhotos, webUrl, checkedQuote, guestLabel, galleryIndex } from '../../../features/tour-detail/model/presentation'

const { toTravel, travelLink } = useTravelNavigation()
const facilityIcons: Record<string, Component> = {
  'бассейн': Waves, 'открытый бассейн': Waves, 'крытый бассейн': Waves,
  'wi-fi': Wifi, wifi: Wifi, 'интернет': Wifi, 'ресторан': Utensils, 'питание': Utensils,
  'парковка': Car, 'трансфер': Car, 'спа': Sparkles, 'спа-центр': Sparkles,
  'фитнес': Dumbbell, 'фитнес-центр': Dumbbell, 'кондиционер': Snowflake,
  'бар': Coffee, 'кафе': Coffee, 'телевизор': Tv, tv: Tv, 'ванная': Bath,
  'душ': Bath, 'балкон': Wind, 'терраса': Wind, 'сад': Trees, 'пляж': Umbrella,
  'собственный пляж': Umbrella, 'для детей': Baby, 'детский клуб': Baby,
  'с животными': PawPrint, 'пандус': Accessibility, 'лифт': Accessibility,
}
const iconFor = (name: string) => facilityIcons[name.toLowerCase().trim()] ?? Check

interface HotelRoom {
  id?: string | number
  name?: string
  description?: string
  photos?: Array<{ url?: string } | string>
  amenities?: Array<{ name?: string } | string>
}

const route = useRoute()
const analytics = useAnalytics()
const auth = useAuth()
const api = useApi()
const { getDetail } = useTours()
const personalization = usePersonalization()
const comparison = useComparison()

const tour = ref<Tour | null>(null)
const providerName = ref('Trove')
const providerId = ref('')
const commerceMode = ref<'search-only' | 'partner-search' | 'offer-redirect'>('search-only')
const detailsEnabled = ref(false)
const offerDetails = ref<OfferDetails | null>(null)
const detailsLoading = ref(false)
const detailsError = ref('')
const loading = ref(true)
const activeIndex = ref(0)
const failedImages = ref<string[]>([])
const descExpanded = ref(false)
const rooms = ref<HotelRoom[]>([])
const roomsLoading = ref(false)
const roomsError = ref('')
const favoriteLoading = ref(false)
const favoriteError = ref('')
let requestVersion = 0
const galleryOpen = ref(false)
const partnerAvailable = ref(false)
const bookingActions = ref<HTMLElement | null>(null)
const bookingVisible = ref(false)
let bookingObserver: IntersectionObserver | undefined
watch(bookingActions, (el) => {
  bookingObserver?.disconnect()
  bookingVisible.value = false
  if (!el || typeof IntersectionObserver === 'undefined') return
  bookingObserver = new IntersectionObserver(entries => {
    bookingVisible.value = entries.some(entry => entry.target === bookingActions.value && entry.isIntersecting && entry.intersectionRatio >= .5)
  }, { threshold: [.5] })
  bookingObserver.observe(el)
}, { flush: 'post' })
const goToSection = (id: string) => {
  const target = document.getElementById(id)
  if (!target) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}
const checkFromSummary = () => {
  goToSection('tour-conditions')
  void loadOfferDetails()
}
const lastQuote = computed(() => checkedQuote(offerDetails.value))
const guests = computed(() => guestLabel(tour.value?.adults, tour.value?.children))
const sections = computed(() => {
  const item = tour.value
  if (!item) return []
  return [
    { id: 'tour-overview', label: item.inventory === 'hotel' ? 'О проживании' : 'О туре' },
    ...(detailsEnabled.value ? [{ id: 'tour-conditions', label: 'Условия' }] : []),
    ...(item.description || item.hotelFacilities?.length ? [{ id: 'tour-hotel', label: 'Отель' }] : []),
    ...(item.inventory !== 'hotel' && (item.departure || item.destination) ? [{ id: 'tour-route', label: 'Маршрут' }] : []),
    ...(canLoadRooms.value || item.roomTypes?.length ? [{ id: 'tour-rooms', label: 'Номера' }] : []),
    ...(hasMap.value || item.phone ? [{ id: 'tour-location', label: 'Расположение' }] : []),
  ]
})

const photos = computed(() => tourPhotos(tour.value?.images, tour.value?.image).filter(url => !failedImages.value.includes(url)))
const activeImage = computed(() => photos.value[activeIndex.value] ?? '')
const markPhotoFailed = (url: string) => {
  if (!url || failedImages.value.includes(url)) return
  const current = activeImage.value
  failedImages.value = [...failedImages.value, url]
  const previousIndex = photos.value.indexOf(current)
  activeIndex.value = previousIndex >= 0 ? previousIndex : Math.max(0, Math.min(activeIndex.value, photos.value.length - 1))
}
const prevImage = () => { if (photos.value.length > 1) activeIndex.value = galleryIndex(activeIndex.value, -1, photos.value.length) }
const nextImage = () => { if (photos.value.length > 1) activeIndex.value = galleryIndex(activeIndex.value, 1, photos.value.length) }

const locationLabel = computed(() => [...new Set([tour.value?.destination, tour.value?.city].filter(Boolean))].join(' · '))
const price = computed(() => offerPrice(tour.value?.fullPrice, tour.value?.price, tour.value?.currency))
const meal = computed(() => mealName(tour.value?.meal))
const updatedLabel = computed(() => priceDate(tour.value?.priceUpdatedAt))
const hasMap = computed(() => coordinatesValid(tour.value?.latitude, tour.value?.longitude))
const bookingUrl = computed(() => commerceMode.value === 'offer-redirect' ? webUrl(tour.value?.bookingUrl) : '')
const canLoadRooms = computed(() => providerId.value === 'sletat' && Boolean(tour.value?.hotelId))
const isFavorite = computed(() => tour.value ? personalization.isFavorite(tour.value.id) : false)

const roomPhoto = (room: HotelRoom) => {
  const photos = Array.isArray(room.photos) ? room.photos : []
  return photos.map(item => webUrl(typeof item === 'string' ? item : item?.url)).find(url => url && !failedImages.value.includes(url)) || ''
}
const loadRooms = async () => {
  const version = requestVersion
  const hotelId = tour.value?.hotelId
  if (!canLoadRooms.value || !hotelId || roomsLoading.value) return
  roomsLoading.value = true
  roomsError.value = ''
  try {
    const response = await api<{ result?: HotelRoom[]; rooms?: HotelRoom[] } | HotelRoom[]>(`/api/hotels/${encodeURIComponent(hotelId)}/rooms`)
    if (version !== requestVersion) return
    const items = Array.isArray(response) ? response : response?.result ?? response?.rooms
    rooms.value = Array.isArray(items) ? items.filter(item => item && typeof item === 'object') : []
  } catch {
    if (version === requestVersion) roomsError.value = 'Не удалось загрузить номера.'
  } finally {
    if (version === requestVersion) roomsLoading.value = false
  }
}

const loadOfferDetails = async () => {
  if (!tour.value || detailsLoading.value) return
  const version = requestVersion
  detailsLoading.value = true
  detailsError.value = ''
  offerDetails.value = null
  try {
    const result = await api<OfferDetails>(`/api/tours/${encodeURIComponent(tour.value.id)}/details`, { method: 'POST', query: { provider: providerId.value } })
    if (version === requestVersion) offerDetails.value = result
  } catch {
    if (version === requestVersion) detailsError.value = 'Не удалось уточнить условия. Возможно, предложение устарело — обновите поиск.'
  } finally {
    if (version === requestVersion) detailsLoading.value = false
  }
}

const toggleFavorite = async () => {
  const id = tour.value?.id
  const version = requestVersion
  if (!id || favoriteLoading.value) return
  favoriteLoading.value = true
  favoriteError.value = ''
  try {
    await auth.load()
    if (version !== requestVersion) return
    if (!auth.user.value) {
      await navigateTo({ path: '/auth/login', query: { redirect: `/tours/${id}` } })
      return
    }
    await personalization.toggleFavorite(id)
  } catch {
    if (version === requestVersion) favoriteError.value = 'Не удалось обновить избранное.'
  } finally {
    if (version === requestVersion) favoriteLoading.value = false
  }
}

const loadTour = async () => {
  const version = ++requestVersion
  const id = String(route.params.id)
  loading.value = true
  galleryOpen.value = false
  partnerAvailable.value = false
  tour.value = null
  providerName.value = 'Trove'
  providerId.value = ''
  commerceMode.value = 'search-only'
  detailsEnabled.value = false
  offerDetails.value = null
  detailsLoading.value = false
  detailsError.value = ''
  activeIndex.value = 0
  failedImages.value = []
  descExpanded.value = false
  rooms.value = []
  roomsLoading.value = false
  roomsError.value = ''
  favoriteLoading.value = false
  favoriteError.value = ''
  try {
    const detail = await getDetail(id)
    if (version !== requestVersion || !detail?.item) return
    tour.value = detail.item
    providerId.value = detail.provider.id
    commerceMode.value = detail.provider.commerce?.mode ?? 'search-only'
    detailsEnabled.value = detail.provider.capabilities.details === true
    providerName.value = detail.provider.name
    void analytics.track('offer_viewed', { offerId: id })
    void personalization.addViewed(detail.item.id)
    void loadRooms()
  } catch {
    // A failed request leaves the retryable empty state visible.
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

onMounted(loadTour)
watch(() => route.params.id, (id) => { if (id) void loadTour() })
onBeforeUnmount(() => { requestVersion++; bookingObserver?.disconnect() })
</script>

<style scoped lang="scss">
.page,.not-found {
  --detail-forest: #152a11;
  --detail-accent: #d8f49b;
  --detail-canvas: #f6f7f1;
}
.page { width: min(1240px,calc(100% - 48px)); margin: auto; padding: 24px 0 80px; }
.breadcrumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); }
.breadcrumbs a { color: var(--muted); text-decoration: none; }
.breadcrumbs a:hover { text-decoration: underline; }
.breadcrumbs strong { color: var(--ink); }
.detail-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; margin: 22px 0; }
.detail-header > div:first-child { min-width: 0; }
.location { display: flex; align-items: center; gap: 5px; color: var(--muted); margin: 0 0 8px; font-size: 14px; }
.location svg { color: var(--detail-forest); flex: 0 0 auto; }
h1 { margin: 0; font-family: var(--font-display); font-size: clamp(30px,4vw,48px); line-height: 1.08; letter-spacing: -.045em; overflow-wrap: anywhere; }
.header-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; margin-top: 12px; color: var(--muted); font-size: 13px; }
.rating { display: inline-flex; align-items: center; gap: 5px; color: var(--detail-forest); font-weight: 800; background: var(--detail-accent); padding: 5px 9px; border-radius: 7px; }
.tag { padding: 5px 8px; background: var(--detail-canvas); border-radius: 6px; color: var(--ink); }
.favorite-area { display:grid; gap:7px; justify-items:stretch; min-width:125px; max-width:170px; }
.detail-compare-link { color:#365b26; font-size:12px; font-weight:700; text-align:center; }
.compare-message { margin:0; font-size:11px; color:var(--muted); }
.favorite-detail { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 13px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--paper); color: var(--ink); font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap; }
.favorite-detail:hover,.favorite-detail[aria-pressed="true"] { color: var(--brand-dark); border-color: var(--brand); }
.favorite-detail:disabled { opacity: .65; cursor: wait; }
.favorite-error { font-size: 12px; color: #913e29; max-width: 170px; margin: 8px 0 0; }
.detail-layout { display: grid; grid-template-columns: minmax(0,1fr) minmax(300px,360px); grid-template-areas: "gallery booking" "details booking"; align-items: start; gap: 24px; }
.detail-main { grid-area: details; min-width: 0; display: grid; gap: 18px; }
.gallery { grid-area: gallery; min-width: 0; }
.visual { position: relative; overflow: hidden; aspect-ratio: 16 / 10; border-radius: 16px; background: var(--detail-canvas); }
.visual > img { display: block; width: 100%; height: 100%; object-fit: cover; animation: photo-enter .23s ease-out; }
@keyframes photo-enter { from { opacity: .65; } to { opacity: 1; } }
.photo-empty { width: 100%; height: 100%; display: grid; align-content: center; justify-items: center; gap: 10px; font-size: 14px; color: var(--muted); }
.photo-empty img { width: min(180px,40%); background: transparent; }
.photo-badge,.photo-counter { position: absolute; padding: 7px 11px; border-radius: 8px; background: rgba(21,42,17,.85); color: #fff; font-size: 12px; font-weight: 700; }
.photo-badge { left: 14px; top: 14px; }
.photo-counter { right: 14px; bottom: 14px; }
.photo-nav { position: absolute; top: 50%; transform: translateY(-50%); display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: #fff; color: var(--detail-forest); box-shadow: 0 2px 12px #0002; cursor: pointer; }
.photo-nav:hover { background: var(--detail-accent); }
.photo-nav:active { transform: translateY(-50%) scale(.95); }
.photo-nav.prev { left: 14px; }.photo-nav.next { right: 14px; }
.thumbnails { display: flex; gap: 8px; padding: 9px 2px 4px; overflow-x: auto; }
.thumbnails button { flex: 0 0 92px; aspect-ratio: 4/3; padding: 3px; background: transparent; border: 2px solid transparent; border-radius: 10px; cursor: pointer; }
.thumbnails button:hover,.thumbnails button.active { border-color: #55773d; }
.thumbnails img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; }
.panel { padding: 24px; border: 1px solid var(--line); border-radius: 16px; background: var(--paper); min-width: 0; }
h2 { font-family: var(--font-display); font-size: 24px; line-height: 1.2; letter-spacing: -.025em; margin: 0 0 17px; }
h3 { margin: 18px 0 10px; font-size: 17px; }
.trip-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; }
.trip-grid > div { display: flex; gap: 11px; align-items: flex-start; padding: 13px; background: var(--detail-canvas); border-radius: 9px; }
.trip-grid svg,.amenity svg { flex: 0 0 auto; color: var(--detail-forest); }
.trip-grid span,.trip-grid strong { display: block; overflow-wrap: anywhere; }
.trip-grid span { font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.trip-grid strong { font-size: 14px; line-height: 1.4; }
.conditions { margin-top: 15px; font-size: 14px; color: var(--ink-2); line-height: 1.6; }
.conditions p { margin: 8px 0; white-space: pre-line; overflow-wrap: anywhere; }
.chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 12px; }
.chip { display: inline-flex; align-items: center; gap: 4px; color: var(--detail-forest); background: var(--detail-canvas); padding: 6px 9px; border-radius: 7px; font-size: 12px; }
.chip--flag { background: #fff3da; color: #774614; }
.desc { margin: 0; font-size: 15px; line-height: 1.7; color: var(--ink-2); white-space: pre-line; overflow-wrap: anywhere; }
.link-btn { display: inline-flex; align-items: center; gap: 5px; margin-top: 7px; padding: 5px 0; border: 0; background: transparent; color: #365b26; font-weight: 800; font-size: 13px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.rotated { transform: rotate(180deg); }
.amenities { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.amenity { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; overflow-wrap: anywhere; }
.route-line { display: grid; grid-template-columns: minmax(0,1fr) minmax(44px,.7fr) minmax(0,1fr); align-items: center; gap: 12px; }
.route-line > div { min-width: 0; }.route-line > div:last-child { text-align: right; }
.route-line span,.route-line small { display: block; color: var(--muted); font-size: 12px; margin: 3px 0; }
.route-line strong { display: block; font-size: 19px; overflow-wrap: anywhere; }
.route-line .route-track { display: flex; gap: 6px; align-items: center; color: var(--detail-forest); }
.route-track::before,.route-track::after { content: ''; flex: 1; border-top: 1px dashed #91a18a; }
.route-track svg { flex: 0 0 auto; }
.route-card p,.hotel-card p,.rooms-section > p { color: var(--muted); font-size: 14px; line-height: 1.5; }
.route-card p { margin: 14px 0 0; }
.rooms-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.room-card { overflow: hidden; border: 1px solid var(--line); border-radius: 11px; }
.room-photo { height: 160px; }.room-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.room-body { padding: 14px; }.room-body h3 { margin: 0; overflow-wrap: anywhere; }.room-body p { font-size: 13px; line-height: 1.55; white-space: pre-line; overflow-wrap: anywhere; }
.hotel-meta { display: flex; flex-wrap: wrap; gap: 10px; }.hotel-meta a { display: inline-flex; align-items: center; gap: 6px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 9px; text-decoration: none; color: var(--detail-forest); font-size: 13px; font-weight: 700; }
.hotel-meta a:hover { background: var(--detail-canvas); }
.booking-column { grid-area: booking; position: sticky; top: calc(var(--header-height,70px) + 18px); display: grid; gap: 12px; min-width: 0; }
.booking-card { padding: 19px; border: 1px solid #dce2d5; border-radius: 16px; background: var(--paper); }
.booking-top { display: flex; flex-direction: column; gap: 5px; padding: 16px; background: var(--detail-canvas); border-radius: 11px; }
.booking-top > span { color: var(--muted); font-size: 12px; font-weight: 700; }
.price-value { color: var(--detail-forest); font-size: clamp(25px,2.8vw,34px); letter-spacing: -.04em; font-weight: 800; line-height: 1.15; overflow-wrap: anywhere; }
.booking-top .updated { font-size: 11px; font-weight: 500; }
.booking-summary { display: grid; gap: 11px; margin: 20px 0; }
.booking-summary > div { display: grid; grid-template-columns: minmax(0,.8fr) minmax(0,1.2fr); gap: 8px; font-size: 13px; }
.booking-summary dt { color: var(--muted); }.booking-summary dd { margin: 0; color: var(--ink); font-weight: 700; text-align: right; overflow-wrap: anywhere; }
.primary { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 50px; padding: 11px; width: 100%; background: var(--detail-accent); border: 1px solid #bfd883; color: var(--detail-forest) !important; border-radius: 10px; font-size: 14px; font-weight: 800; text-decoration: none !important; text-align: center; cursor: pointer; }
.primary:hover:not(:disabled) { background: #c4e77b; }
.primary:active:not(:disabled),.favorite-detail:active:not(:disabled) { transform: scale(.98); }
.primary:disabled { background: var(--detail-canvas); color: var(--muted) !important; border-color: var(--line); cursor: not-allowed; }
.action-note { display: flex; align-items: flex-start; gap: 8px; margin-top: 14px; color: var(--muted); font-size: 12px; line-height: 1.5; }
.action-note svg { flex: 0 0 auto; color: var(--detail-forest); }
.travel-note { display: flex; align-items: center; gap: 12px; padding: 13px; border-radius: 13px; background: var(--detail-canvas); }
.travel-note img { width: 65px; height: 65px; object-fit: contain; background: transparent; }
.travel-note p { margin: 0; }.travel-note strong,.travel-note span { display: block; }.travel-note strong { font-size: 13px; margin-bottom: 4px; }.travel-note span { font-size: 12px; color: var(--muted); line-height: 1.4; }
.mobile-booking-bar { display: none; }
.detail-loading { padding: 40px 0; }.loading-heading,.loading-photo,.loading-copy { background: var(--surface-2); border-radius: 16px; animation: pulse 1.5s ease-in-out infinite; }
.loading-heading { height: 62px; width: 50%; margin-bottom: 24px; }.loading-layout { display: grid; grid-template-columns: 1fr 340px; gap: 24px; }.loading-photo { aspect-ratio: 16/10; }.loading-copy { height: 340px; }
@keyframes pulse { 50% { opacity: .5; } }
.not-found { width: min(480px,calc(100% - 32px)); margin: 48px auto; text-align: center; display: grid; justify-items: center; gap: 14px; }.not-found img { width: 120px; background: transparent; }.not-found p { margin: 0; color: var(--muted); line-height: 1.6; }.not-found a { color: var(--ink); }
@media(max-width: 900px) {
  .page { width: calc(100% - 32px); padding-bottom: calc(86px + env(safe-area-inset-bottom)); }
  .detail-layout { grid-template-columns: minmax(0,1fr); grid-template-areas: "gallery" "booking" "details"; gap: 18px; }.detail-main,.booking-column { width: 100%; }.booking-column { position: static; }
  .mobile-booking-bar { position: fixed; bottom: 0; left: 0; right: 0; z-index: 85; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: var(--paper); border-top: 1px solid var(--line); }
  .mobile-booking-bar > div { min-width: 0; }.mobile-booking-bar small,.mobile-booking-bar strong { display: block; }.mobile-booking-bar small { font-size: 11px; color: var(--muted); }.mobile-booking-bar strong { font-size: 19px; color: var(--detail-forest); overflow-wrap: anywhere; }.mobile-booking-bar .primary { width: auto; flex-shrink: 0; min-height: 44px; }
  .loading-layout { grid-template-columns: 1fr; }.loading-copy { height: 200px; }
}
@media(max-width: 540px) {
  .page { padding-top: 17px; }.detail-header { margin: 16px 0; gap: 7px; }.favorite-area { min-width:104px; max-width:110px; }.favorite-area .compare-pick { font-size:11px; padding:6px; gap:4px; }.favorite-detail { width: 44px; padding: 0; justify-self:end; }.favorite-detail span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }.favorite-error { max-width: 80px; font-size: 11px; }
  .visual { aspect-ratio: 4/3; border-radius: 12px; }.photo-nav { width: 40px; height: 40px; }.photo-nav.prev { left: 8px; }.photo-nav.next { right: 8px; }
  .thumbnails button { flex-basis: 74px; }.panel { padding: 16px; border-radius: 12px; } h2 { font-size: 21px; }.trip-grid { gap: 7px; }.trip-grid > div { padding: 10px; flex-direction: column; gap: 7px; }.rooms-grid { grid-template-columns: 1fr; }.route-line strong { font-size: 16px; }
}
@media(prefers-reduced-motion: reduce) {
  .visual > img,.loading-heading,.loading-photo,.loading-copy { animation: none; }
  .photo-nav:active { transform: translateY(-50%); }.primary:active,.favorite-detail:active { transform: none; }
}
/* Conversion-specific controls; shared cards retain their existing styles. */
.section-nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 18px; }
.section-nav a { display: inline-flex; padding: 9px 13px; border: 1px solid var(--line); border-radius: 9px; color: var(--detail-forest); font-size: 13px; font-weight: 700; text-decoration: none; background: var(--paper); transition: background .2s, transform .2s; }
.section-nav a:hover { background: var(--detail-accent); }
.section-nav a:active { transform: scale(.97); }
.panel,.booking-actions { scroll-margin-top: calc(var(--header-height,70px) + 18px); }
.expand-photo { position: absolute; bottom: 14px; left: 14px; display: flex; align-items: center; gap: 6px; padding: 9px 12px; border: 0; border-radius: 8px; background: #fff; color: var(--detail-forest); font-size: 12px; font-weight: 800; cursor: pointer; }
.check-summary { display: grid; gap: 5px; margin-top: 12px; }
.check-summary small { color: var(--muted); font-size: 11px; line-height: 1.5; }
.check-summary p { margin: 0; color: #913e29; font-size: 12px; }
.check-link { justify-self: start; text-align: left; margin: 0; }
.check-link:disabled { cursor: wait; opacity: .7; }
.quote { display: grid; gap: 3px; background: #eef8df; padding: 12px; border-radius: 9px; }
.quote span { font-size: 12px; color: #365b26; }.quote strong { font-size: 19px; overflow-wrap: anywhere; }
.primary,.favorite-detail,.expand-photo,.photo-nav { transition: background .2s, border-color .2s, transform .2s; }
.expand-photo:hover { background: var(--detail-accent); }.expand-photo:active { transform: scale(.97); }
.section-nav a:focus-visible,.primary:focus-visible,.favorite-detail:focus-visible,.expand-photo:focus-visible,.photo-nav:focus-visible,.thumbnails button:focus-visible,.link-btn:focus-visible,.panel:focus-visible,.booking-actions:focus-visible { outline: 2px solid #55773d; outline-offset: 3px; }
@media(max-width: 540px) { .section-nav { flex-wrap: nowrap; overflow-x: auto; padding: 4px; }.section-nav a { flex-shrink: 0; }.expand-photo { left: 8px; bottom: 8px; }.photo-counter { right: 8px; bottom: 8px; } }
@media(prefers-reduced-motion: reduce) { .section-nav a,.primary,.favorite-detail,.expand-photo,.photo-nav { transition: none; }.section-nav a:active,.expand-photo:active { transform: none; } }
</style>

