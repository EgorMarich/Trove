<template>
  <div v-if="tour" class="page journey-ui">
    <div class="tools">
      <NuxtLink class="back-link" :to="returnTo"><ArrowLeft :size="18"/> {{ backLabel }}</NuxtLink>
      <div class="actions">
        <button class="favorite" type="button" :aria-pressed="isFavorite" :disabled="favoriteLoading" @click="toggleFavorite">
          <Heart :size="19" :fill="isFavorite ? 'currentColor' : 'none'" />
          <span>{{ isFavorite ? 'В избранном' : 'В избранное' }}</span>
        </button>
        <CompareButton v-if="tour.inventory !== 'hotel'" :selected="comparison.selected(tour.id)"
          :disabled="!comparison.ready.value" @toggle="comparison.addOrRemove(tour)" />
      </div>
    </div>
    <div v-if="comparison.count.value || comparison.message.value || favoriteError" class="feedback" aria-live="polite">
      <span v-if="favoriteError" role="alert">{{ favoriteError }}</span>
      <span v-if="comparison.message.value">{{ comparison.message.value }}</span>
      <NuxtLink v-if="comparison.count.value" :to="toTravel('/compare')">К сравнению ({{ comparison.count.value }})</NuxtLink>
    </div>
    <p v-if="priceNotice" class="feedback" role="status">{{ priceNotice }}</p>
    <div class="masthead">
      <header class="title-block">
        <h1>{{ title }}</h1>
        <div class="meta">
          <span v-if="tour.rating > 1" class="rating"><Star :size="16" fill="currentColor"/>{{ tour.rating.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }}</span>
          <span v-if="tour.reviews > 0">{{ reviewCount }}</span>
          <span v-if="tags.length">{{ tags.join(' · ') }}</span>
          <a v-if="map && locationLabel" href="#tour-location" @click.prevent="goToSection('tour-location')">
            <MapPin :size="16"/> {{ locationLabel }}
          </a>
          <span v-else-if="locationLabel"><MapPin :size="16"/>{{ locationLabel }}</span>
          <span v-if="tour.beachLine && tour.beachLine > 0">{{ tour.beachLine }}-я линия</span>
        </div>
      </header>
      <HotelGallery :key="tour.id" v-model:open="galleryOpen" :photos="photos" :title="title"/>
    </div>

    <div class="detail-layout">
      <div class="detail-main">
        <nav v-if="sections.length > 1" class="section-nav" ref="navElement" aria-label="Разделы предложения">
          <a v-for="section in sections" :key="section.id" :href="'#' + section.id"
            :aria-current="activeSection === section.id ? 'location' : undefined"
            @click.prevent="goToSection(section.id)">{{ section.label }}</a>
        </nav>

        <section id="tour-overview" tabindex="-1">
          <h2>{{ tour.inventory === 'hotel' ? 'Проживание' : 'Ваша поездка' }}</h2>
          <dl class="facts">
            <div v-if="day || nights || guests">
              <dt><CalendarDays :size="21"/> {{ tour.inventory === 'hotel' ? 'Заезд' : 'Дата и гости' }}</dt>
              <dd>{{ [day, nights, guests].filter(Boolean).join(' · ') }}</dd>
            </div>
            <div v-if="room || tour.roomDescription">
              <dt><BedDouble :size="21"/> Номер</dt>
              <dd>{{ room }}<p v-if="tour.roomDescription && tour.roomDescription !== room">{{ tour.roomDescription }}</p></dd>
            </div>
            <div v-if="meal || tour.mealDescription">
              <dt><Utensils :size="20"/> Питание</dt>
              <dd>{{ meal }}<p v-if="tour.mealDescription && tour.mealDescription !== meal">{{ tour.mealDescription }}</p></dd>
            </div>
            <div v-if="services.length">
              <dt><BriefcaseBusiness :size="20"/> Услуги тура</dt>
              <dd>{{ services.join(', ') }}</dd>
            </div>
            <div v-if="flags.length">
              <dt><Info :size="20"/> Условия</dt>
              <dd>{{ flags.join(' · ') }}</dd>
            </div>
          </dl>
          <p v-if="!hasFacts">Условия размещения уточняйте у оператора.</p>
        </section>

        <section v-if="flightVisible" id="tour-route" class="flight-section" tabindex="-1">
          <h2 class="sr-only">Маршрут</h2>
          <BoardingPass :key="tour.id" :tour="tour" />
        </section>

        <section v-if="historyData?.points.length" id="tour-prices">
          <PriceHistory :points="historyData.points" :currency="historyData.currency" :observed-at="historyData.observedAt"
            :source="historyData.basis==='full' ? 'Полная цена в поиске' : 'Цена в поиске'"/>
          <p class="history-context">Для тех же дат, размещения и питания. Уточнённая цена оператора может отличаться.</p>
        </section>

        <section v-if="hasHotel" id="tour-hotel" tabindex="-1">
          <h2>Об отеле</h2>
          <template v-if="tour.description">
            <p class="desc">{{ shortDescription && !descExpanded ? shortDescription : tour.description }}</p>
            <button v-if="shortDescription" type="button" class="text-action" :aria-expanded="descExpanded" @click="descExpanded = !descExpanded">
              {{ descExpanded ? 'Свернуть' : 'Читать полностью' }} <ChevronDown :size="16"/>
            </button>
          </template>
          <template v-if="facilities.length">
            <h3 v-if="tour.description">Удобства</h3>
            <ul class="amenities">
              <li v-for="facility in (allFacilities ? facilities : facilities.slice(0, 6))" :key="facility">
                <component :is="iconFor(facility)" :size="19" aria-hidden="true"/> {{ facility }}
              </li>
            </ul>
            <button v-if="facilities.length > 6" type="button" class="text-action" :aria-expanded="allFacilities" @click="allFacilities = !allFacilities">
              {{ allFacilities ? 'Свернуть' : 'Все удобства (' + facilities.length + ')' }} <ChevronDown :size="16"/>
            </button>
          </template>
        </section>

        <section v-if="hasRooms" id="tour-rooms" tabindex="-1">
          <h2>Номера в отеле</h2>
          <p v-if="roomsLoading" role="status">Загружаем категории номеров…</p>
          <p v-else-if="roomsError" role="alert">{{ roomsError }} <button class="text-action" type="button" @click="loadRooms">Повторить</button></p>
          <template v-if="rooms.length || roomTypes.length">
            <p class="intro">Это категории отеля. {{ room ? 'В предложении — ' + room + '.' : 'Категорию для вашего тарифа уточните у оператора.' }}</p>
            <article v-for="(item, i) in (allRooms ? rooms : rooms.slice(0, 3))" :key="item.id ?? i" class="room-row">
              <img v-if="roomPhoto(item)" :src="roomPhoto(item)" :alt="item.name || 'Номер'" loading="lazy"
                @error="markPhotoFailed(($event.target as HTMLImageElement).src)" />
              <div>
                <h3>{{ item.name || 'Номер' }}</h3>
                <p v-if="item.description">{{ item.description }}</p>
                <small v-if="roomAmenities(item)">{{ roomAmenities(item) }}</small>
              </div>
            </article>
            <button v-if="rooms.length > 3" type="button" class="text-action" :aria-expanded="allRooms" @click="allRooms = !allRooms">
              {{ allRooms ? 'Свернуть' : 'Все категории (' + rooms.length + ')' }} <ChevronDown :size="16"/>
            </button>
            <ul v-if="!rooms.length" class="categories"><li v-for="name in roomTypes" :key="name">{{ name }}</li></ul>
          </template>
        </section>

        <section v-if="map || tour.phone" id="tour-location" tabindex="-1">
          <h2>Расположение</h2>
          <div class="location">
            <span v-if="locationLabel">{{ locationLabel }}</span>
            <a v-if="tour.phone" :href="'tel:' + tour.phone.replace(/[^+0-9]/g, '')"><Phone :size="16"/> {{ tour.phone }}</a>
          </div>
          <template v-if="map">
            <div v-if="!mapOpen" class="map-invite">
              <TravelSticker name="map" />
              <button type="button" class="text-action" @click="mapOpen = true">Показать на карте <MapPin :size="18"/></button>
            </div>
            <iframe v-else :src="map.embed" title="Положение отеля на карте OpenStreetMap" referrerpolicy="no-referrer" loading="lazy"></iframe>
            <a class="text-action" :href="map.external" target="_blank" rel="noopener noreferrer">Открыть в Google Картах <ArrowUpRight :size="16"/></a>
          </template>
        </section>
      </div>
      <OfferSummary :key="tour.id" :tour="tour" :provider-name="providerName" :provider-id="providerId"
        :mode="commerceMode" :details-enabled="detailsEnabled" :gallery-open="galleryOpen" @transport="transport = $event"/>
    </div>
  </div>
  <div v-else-if="loading" class="detail-loading trove-container" role="status" aria-label="Загрузка тура">
    <div class="loading-heading"></div>
    <div class="loading-layout"><div class="loading-photo"></div><div class="loading-copy"></div></div>
  </div>
  <div v-else class="not-found">
    <TravelSticker name="map" />
    <h1>Не удалось открыть тур</h1>
    <p v-if="viaRadar">Не удалось подтвердить этот вариант поездки. Проверьте подписку в Радаре или повторите поиск.</p>
    <p v-else>Предложение могло стать недоступным. Попробуйте загрузить его ещё раз или вернитесь к поиску.</p>
    <button class="primary" type="button" @click="loadTour">Повторить</button>
    <NuxtLink v-if="viaRadar || viaFeed" :to="returnTo">{{ backLabel }}</NuxtLink>
    <NuxtLink :to="travelLink('/tours')">Вернуться к поиску</NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { miniBackPath } from '../../../features/telegram/model/navigation'
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { computed, onMounted, onBeforeUnmount, ref, watch, type Component } from 'vue'
import {
  ArrowUpRight, BedDouble, CalendarDays, ChevronDown, ArrowLeft, BriefcaseBusiness, Info,
  Heart, Star, Waves, Wifi, Utensils, Car, Dumbbell, Sparkles,
  Snowflake, Coffee, Tv, Bath, Wind, Trees, Umbrella, Baby, PawPrint, Accessibility,
  Check, Phone, MapPin,
} from '@lucide/vue'
import { badgeLabel } from '@entities/tours/model/tour'
import { useTours } from '@composables/useTours'
import { useApi } from '@composables/useApi'
import type { Tour, TourDetailResponse } from '../../../types/tours'
import { useAnalytics } from '../../../composables/useAnalytics'
import { useAuth } from '../../../composables/useAuth'
import { usePersonalization } from '../../../composables/usePersonalization'
import { useComparison } from '../../../composables/useComparison'
import CompareButton from '../../../features/comparison/ui/CompareButton.vue'
import BoardingPass from '../../../features/tour-detail/ui/BoardingPass.vue'
import HotelGallery from '../../../features/tour-detail/ui/HotelGallery.vue'
import PriceHistory from '../../../features/radar/ui/PriceHistory.vue'
import type { PricePoint } from '../../../features/radar/model/priceHistory'
import type { Currency } from '../../../features/radar/model/radar'
import OfferSummary from '../../../features/tour-detail/ui/OfferSummary.vue'
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'
import { flightDay } from '../../../features/tour-detail/model/boarding'
import {
  distinctLabels, guestLabel, mapLinks, mealName, nightsLabel, roomTitle, showFlight, tourPhotos, webUrl,
} from '../../../features/tour-detail/model/presentation'

const { toTravel, travelLink, inMiniApp } = useTravelNavigation()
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
const viaRadar=computed(()=>route.query.radar!==undefined)
const viaFeed=computed(()=>inMiniApp() && !!route.query.feed)
const returnTo=computed(()=>viaRadar.value ? toTravel('/account/radar') :
  viaFeed.value ? miniBackPath(route.path,false,route.query) : travelLink('/tours'))
const backLabel=computed(()=>viaRadar.value ? 'В Радар' : viaFeed.value ? 'К ленте' : 'К поиску')
const priceNotice=ref('')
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
const loading = ref(true)
const failedImages = ref<string[]>([])
const descExpanded = ref(false)
const rooms = ref<HotelRoom[]>([])
const roomsLoading = ref(false)
const roomsError = ref('')
const favoriteLoading = ref(false)
const favoriteError = ref('')
let requestVersion = 0
const galleryOpen = ref(false)
const mapOpen = ref(false)
const allRooms = ref(false)
const allFacilities = ref(false)
const transport = ref<boolean | undefined>()
const navElement = ref<HTMLElement>()
const activeSection = ref('tour-overview')
const photos = computed(() => tourPhotos(tour.value?.images, tour.value?.image))
const title = computed(() => tour.value?.hotel || tour.value?.title || 'Предложение')
const day = computed(() => flightDay(tour.value?.departureDate) || tour.value?.departureDate)
const nights = computed(() => nightsLabel(tour.value?.duration))
const room = computed(() => roomTitle(tour.value?.room, providerId.value))
const meal = computed(() => mealName(tour.value?.meal))
const guests = computed(() => guestLabel(tour.value?.adults, tour.value?.children, 'long'))
const services = computed(() => distinctLabels(tour.value?.services))
const flags = computed(() => {
  const item = tour.value
  const badge = item?.badge && badgeLabel[item.badge]
  const hidden = transport.value === false ? ['Прямой перелёт', 'Регулярный рейс', 'Чартер', 'Автобус', 'Ж/д']
    : item?.flight?.direct ? ['Прямой перелёт'] : []
  return distinctLabels([...(item?.tourFlags ?? []), badge], hidden)
})
const tags = computed(() => distinctLabels(tour.value?.tags, [meal.value, ...flags.value]))
const facilities = computed(() => distinctLabels(tour.value?.hotelFacilities))
const roomTypes = computed(() => distinctLabels(tour.value?.roomTypes))
const reviewCount = computed(() => {
  const count = tour.value?.reviews ?? 0
  const form = new Intl.PluralRules('ru').select(count)
  return count.toLocaleString('ru-RU') + ' ' + (form === 'one' ? 'отзыв' : form === 'few' ? 'отзыва' : 'отзывов')
})
const locationLabel = computed(() => distinctLabels([tour.value?.city, tour.value?.destination]).join(', '))
const map = computed(() => mapLinks(tour.value?.latitude, tour.value?.longitude))
const hasHotel = computed(() => Boolean(tour.value?.description || facilities.value.length))
const hasRooms = computed(() => Boolean(roomsLoading.value || roomsError.value || rooms.value.length || roomTypes.value.length))
const hasFacts = computed(() => Boolean(day.value || nights.value || guests.value || room.value || meal.value
  || tour.value?.roomDescription || tour.value?.mealDescription || services.value.length || flags.value.length))
const flightVisible = computed(() => showFlight(tour.value, transport.value))
const shortDescription = computed(() => {
  const text = tour.value?.description?.trim() || ''
  if (text.length <= 420) return ''
  const prefix = text.slice(0, 390)
  const cut = prefix.lastIndexOf(' ')
  return (cut > 260 ? prefix.slice(0, cut) : prefix).trimEnd() + '…'
})
const sections = computed(() => {
  const item = tour.value
  if (!item) return []
  return [
    { id:'tour-overview', label:item.inventory === 'hotel' ? 'Проживание' : 'О туре' },
    ...(flightVisible.value ? [{ id:'tour-route', label:'Перелёт' }] : []),
    ...(hasHotel.value ? [{ id:'tour-hotel', label:'Отель' }] : []),
    ...(hasRooms.value ? [{ id:'tour-rooms', label:'Номера' }] : []),
    ...(map.value || item.phone ? [{ id:'tour-location', label:map.value ? 'Карта' : 'Контакты' }] : []),
  ]
})

let frame = 0
function syncSection() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const nav = navElement.value
    if (!nav) return
    const edge = nav.getBoundingClientRect().bottom + 44
    let next = 'tour-overview'
    for (const section of sections.value) {
      const target = document.getElementById(section.id)
      if (target && target.getBoundingClientRect().top <= edge) next = section.id
    }
    activeSection.value = next
  })
}
watch(sections, syncSection, { flush:'post' })
watch(activeSection, id => {
  const nav = navElement.value
  const link = nav?.querySelector<HTMLAnchorElement>('a[href="#' + id + '"]')
  if (!link || !nav) return
  const left = link.getBoundingClientRect().left - nav.getBoundingClientRect().left
  if (left < 0 || left + link.offsetWidth > nav.clientWidth) {
    nav.scrollLeft += left + (link.offsetWidth - nav.clientWidth) / 2
  }
})
const goToSection = (id: string) => {
  const target = document.getElementById(id)
  if (!target) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}
const canLoadRooms = computed(() => providerId.value === 'sletat' && Boolean(tour.value?.hotelId))
const isFavorite = computed(() => tour.value ? personalization.isFavorite(tour.value.id) : false)

const markPhotoFailed = (url: string) => {
  if (url && !failedImages.value.includes(url)) failedImages.value.push(url)
}
const roomAmenities = (room: HotelRoom) => {
  if (!Array.isArray(room.amenities)) return ''
  return distinctLabels(room.amenities.map(a => typeof a === 'string' ? a : a?.name)).join(' · ')
}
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

type HistoryData = {points:PricePoint[];currency:Currency;observedAt:string;basis:'full'|'offer'}
const historyData=ref<HistoryData|null>(null)
async function loadHistory(item:Tour,version:number) {
  try {
    const data=await api<HistoryData>('/api/tours/'+encodeURIComponent(item.id)+'/history',
      {query:{seenAt:item.priceUpdatedAt}})
    if (version===requestVersion && data.observedAt===item.priceUpdatedAt && item.currency===data.currency &&
        data.points?.length && data.points.at(-1)?.amount===(item.fullPrice || item.price)) historyData.value=data
  } catch { /* Optional history must not interrupt the offer or checkout. */ }
}
const loadTour = async () => {
  historyData.value=null
  const version = ++requestVersion
  const id = String(route.params.id)
  loading.value = true
  galleryOpen.value = false
  transport.value = undefined
  tour.value = null
  providerName.value = 'Trove'
  providerId.value = ''
  commerceMode.value = 'search-only'
  detailsEnabled.value = false
  mapOpen.value = false
  allFacilities.value = false
  allRooms.value = false
  activeSection.value = 'tour-overview'
  failedImages.value = []
  descExpanded.value = false
  rooms.value = []
  roomsLoading.value = false
  roomsError.value = ''
  favoriteLoading.value = false
  favoriteError.value = ''
  try {
    priceNotice.value=''
    const detail: (TourDetailResponse & {previous?:number}) | null = viaRadar.value
      ? await api<TourDetailResponse & {previous:number}>('/api/me/radar/resolve',{
          method:'POST',body:{id,key:route.query.radar},retry:0,
        })
      : await getDetail(id)
    if (version !== requestVersion || !detail?.item) return
    if (viaRadar.value && detail.previous) {
      const current=detail.item.fullPrice || detail.item.price
      if (current!==detail.previous) {
        const money=new Intl.NumberFormat('ru-RU',{style:'currency',currency:detail.item.currency,minimumFractionDigits:0})
        priceNotice.value='Цена изменилась с момента проверки в Радаре. Было '+money.format(detail.previous)+', сейчас '+money.format(current)+'.'
      }
    }
    tour.value = detail.item
    providerId.value = detail.provider.id
    commerceMode.value = detail.provider.commerce?.mode ?? 'search-only'
    detailsEnabled.value = detail.provider.capabilities.details === true
    providerName.value = detail.provider.name
    void analytics.track('offer_viewed', { offerId: id })
    void personalization.addViewed(detail.item.id)
    if (providerId.value==='sletat' && detail.item.priceUpdatedAt) void loadHistory(detail.item,version)
    void loadRooms()
  } catch {
    // A failed request leaves the retryable empty state visible.
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

onMounted(() => {
  window.addEventListener('scroll', syncSection, { passive:true })
  window.addEventListener('resize', syncSection)
  void loadTour()
})
watch([() => route.params.id, () => route.query.radar], ([id]) => { if (id) void loadTour() })
onBeforeUnmount(() => {
  requestVersion++
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', syncSection)
  window.removeEventListener('resize', syncSection)
})
</script>

<style scoped>
.page,.not-found {
  --detail-forest:var(--journey-forest);
  --detail-accent:var(--journey-lime);
  --detail-canvas:var(--journey-paper);
}
.page { max-width:1240px; width:calc(100% - 48px); margin:auto; padding:16px 0 80px; color:var(--ink) }
.page a,.not-found a { color:inherit; text-underline-offset:4px; text-decoration-color:var(--line-strong) }
.page a:hover { text-decoration-color:currentColor }
.tools,.actions,.back-link,.favorite,.feedback,.meta,.meta>*,.location,.location a,.text-action,.amenities li,.facts dt {
  display:flex; align-items:center; gap:8px;
}
.tools { justify-content:space-between; margin-bottom:13px }
.actions { gap:22px }
.actions .compare-pick,.favorite,.back-link,.text-action {
  min-height:44px; width:auto; font-size:14px; cursor:pointer; padding:0; border:0;
  background:none; color:var(--ink); text-decoration:none; font-weight:650;
}
.actions .compare-pick:hover,.favorite:hover,.back-link:hover,.text-action:hover { color:var(--green) }
.actions .compare-pick.selected { color:var(--green); background:none }
.favorite[aria-pressed=true] { color:var(--brand-dark) }
.feedback { flex-wrap:wrap; justify-content:flex-end; font-size:13px; margin-bottom:12px }
.feedback [role=alert] { color:var(--danger) }
.masthead { display:flex; flex-direction:column; gap:23px }
h1,h2,h3,p { margin:0 }
h1 { font-size:clamp(34px,3.55vw,50px); font-weight:800; letter-spacing:-.05em; text-wrap:pretty }
.meta { flex-wrap:wrap; gap:8px 18px; font-size:14px; color:var(--ink-2); margin-top:12px }
.meta:empty { display:none }
.meta>* { gap:5px }
.meta .rating { font-weight:750; color:var(--ink) }
.rating svg { color:#e7a421 }
.detail-layout {
  margin-top:28px; display:grid; grid-template-columns:minmax(0,1fr) clamp(322px,30vw,392px);
  align-items:start; gap:clamp(32px,5.4vw,82px);
}
.detail-main { min-width:0 }
.history-context {font-size:13px;color:var(--muted);line-height:1.5;margin:8px 0 0}
.section-nav {
  position:sticky; top:var(--header-height); display:flex; gap:clamp(16px,2.4vw,36px);
  align-items:center; z-index:3; overflow:auto; scrollbar-width:none;
  background:var(--canvas); border-bottom:1px solid var(--line-strong);
}
.section-nav a {
  position:relative; flex:none; text-decoration:none; padding:15px 0; color:var(--ink-2);
  font-size:14px; font-weight:650; outline-offset:-3px!important;
}
.section-nav a::after {
  content:""; position:absolute; inset:auto 0 0; height:3px; background:var(--ink);
  transform:scaleX(0); transform-origin:left; transition:transform .28s var(--journey-settle)
}
.section-nav a[aria-current] { color:var(--ink) }
.section-nav a[aria-current]::after,.section-nav a:hover::after { transform:scaleX(1) }
.detail-main>section { scroll-margin-top:54px; padding:34px 0; border-bottom:1px solid var(--line-strong) }
.detail-main>section:focus-visible { outline:2px solid var(--line-strong); outline-offset:3px }
.detail-main>section:last-child { border-bottom:none }
.detail-main .flight-section { padding-top:0 }
.detail-main #tour-overview:has(+ .flight-section) { border-bottom:0 }
h2 { font-size:clamp(25px,2.2vw,31px); font-weight:800; margin:0 0 22px }
h3 { font-size:18px; margin:24px 0 15px }
.facts { display:grid; gap:20px; margin:0; font-size:15px }
.facts>div { display:grid; grid-template-columns:minmax(145px,26%) 1fr; gap:14px }
.facts dt { color:var(--ink-2); gap:12px; align-self:start }
.facts dd { margin:0; font-weight:650 }
.facts p,.room-row p,.intro,.desc { font-weight:400; color:var(--ink-2); font-size:15px; line-height:1.65; white-space:pre-line }
.facts p { margin-top:3px; font-size:14px }
.desc { max-width:72ch; font-size:16px; line-height:1.72 }
.text-action { display:inline-flex; gap:6px; margin-top:6px; text-decoration:underline; text-underline-offset:4px }
.text-action svg { transition:transform .26s var(--journey-settle) }
.text-action[aria-expanded=true] svg { transform:rotate(180deg) }
.amenities { margin:0; padding:0; list-style:none; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:15px 30px }
.amenities li { font-size:15px; gap:12px }
.page svg { flex:none }
.categories { margin:18px 0 0; padding:0 0 0 19px; line-height:2 }
.room-row { display:flex; align-items:flex-start; gap:20px; padding:22px 0; border-bottom:1px solid var(--line) }
.room-row:last-child { border-bottom:0; padding-bottom:0 }
.room-row img { width:31%; aspect-ratio:1.45; object-fit:cover; border-radius:10px }
.room-row h3 { margin:2px 0 9px }
.room-row small { display:block; font-size:13px; color:var(--ink-2); margin-top:8px }
.location { justify-content:space-between; gap:14px; flex-wrap:wrap; font-size:15px }
.map-invite,iframe { width:100%; margin-top:18px; border:0; border-radius:12px }
.map-invite { display:flex; align-items:center; justify-content:center; gap:20px; padding:24px; background:var(--surface) }
.map-invite .travel-sticker { width:86px; transform:rotate(-8deg) }
iframe { display:block; height:clamp(240px,42vh,380px) }
.detail-loading { padding-top:36px }
.loading-heading,.loading-photo,.loading-copy { border-radius:12px; background:var(--surface-2) }
.loading-heading { height:70px; width:60%; margin:0 0 32px }
.loading-photo { height:clamp(275px,33vw,445px) }
.loading-copy { height:165px; margin-top:28px }
.not-found { width:min(440px,calc(100% - 32px)); margin:64px auto; text-align:center; display:grid; justify-items:center; gap:16px }
.not-found .travel-sticker { width:120px }
.not-found .primary { cursor:pointer; font-weight:700; padding:12px 24px; background:var(--detail-accent); border-radius:9px; border:0; color:var(--detail-forest) }
@media (prefers-reduced-motion:no-preference) {
  .favorite[aria-pressed=true] svg { animation:trove-pop .34s var(--ease-spring) }
  .back-link svg { transition:transform .28s var(--journey-settle) }
  .back-link:hover svg { transform:translateX(-4px) }
  .amenities li:nth-child(n+7),.room-row:nth-of-type(n+4),iframe { animation:trove-fade-up .35s var(--journey-settle) both }
}
@media(max-width:900px) {
  .page { width:100%; padding:6px 16px calc(94px + env(safe-area-inset-bottom)) }
  .detail-layout { grid-template-columns:minmax(0,1fr); gap:4px; margin-top:12px }
  .section-nav { gap:24px }
  .detail-main>section { padding:26px 0 }
}
@media(max-width:740px) {
  .tools { margin-bottom:6px }
  .masthead { flex-direction:column-reverse; gap:20px }
  h1 { font-size:clamp(27px,7vw,34px); line-height:1.1 }
  h2 { font-size:24px; margin-bottom:18px }
  .actions { gap:16px }
  .actions .compare-pick,.back-link,.favorite { font-size:13px; gap:6px }
  .favorite { min-width:44px; justify-content:center }
  .favorite span { position:absolute; width:1px; height:1px; clip-path:inset(50%); overflow:hidden; white-space:nowrap }
  .meta { gap:6px 13px; font-size:13px; margin-top:10px }
  .section-nav { gap:clamp(12px,4vw,24px); justify-content:space-between }
  .section-nav a { font-size:clamp(12px,3.55vw,13px); padding:14px 0 }
  .section-nav:not(:has(> a:nth-child(5))) { justify-content:flex-start; gap:20px }
  .facts { gap:18px; font-size:15px }
  .facts>div { grid-template-columns:1fr; gap:2px; position:relative; padding-left:34px }
  .facts dt { font-size:13px }
  .facts dt svg { position:absolute; left:0; top:3px }
  .desc,.intro,.room-row p { font-size:15px }
  .amenities { gap:14px }
  .amenities li { gap:7px; font-size:14px }
  .room-row { flex-direction:column; gap:12px }
  .room-row img { width:100%; aspect-ratio:2 }
  .map-invite { gap:10px; padding:16px }
  .map-invite .travel-sticker { width:63px }
}
</style>
