<template>
  <aside class="booking-column" aria-label="Стоимость и бронирование">
    <div id="tour-booking" ref="summary" class="summary" tabindex="-1">
      <div class="price-row" aria-live="polite">
        <span>{{ caption }}</span>
        <strong class="price-value">{{ amount }}</strong>
        <small v-if="lastQuote">В поиске — {{ price.label }}</small>
        <small v-if="stamp">{{ lastQuote ? 'Проверили' : 'Обновлено' }} {{ stamp }}</small>
      </div>
      <dl>
        <div v-if="operator"><dt>Туроператор</dt><dd>{{ operator }}</dd></div>
        <div v-if="providerName && providerName !== operator"><dt>Источник</dt><dd>{{ providerName }}</dd></div>
      </dl>
      <div v-if="detailsEnabled" class="verification" aria-live="polite">
        <button type="button" class="refresh" :disabled="busy" @click="check">
          <RefreshCw :size="16" :class="{ spinning: busy }"/>
          {{ busy ? 'Проверяем…' : details ? 'Проверить ещё раз' : 'Проверить цену и наличие' }}
        </button>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else-if="details?.status === 'pending'">Оператор ещё обрабатывает запрос. Повторите проверку позже.</p>
        <p v-else-if="unavailable" class="error">Оператор сообщил, что этот вариант недоступен.</p>
        <p v-else-if="details?.status === 'error'">Оператор не подтвердил данные. Попробуйте позже.</p>
        <template v-else-if="details?.status === 'observed'">
          <p v-if="!lastQuote">Оператор не передал новую цену.</p>
          <p v-if="details.tourName">{{ details.tourName }}</p>
          <p v-if="details.hotelAvailability === 'available'">Номер доступен.</p>
          <p v-else-if="details.hotelAvailability === 'on_request'">Номер по запросу.</p>
          <p v-if="typeof details.transportIncluded === 'boolean'">
            {{ details.transportIncluded ? 'Перевозка включена.' : 'Перевозка не входит в стоимость.' }}
          </p>
          <p v-if="details.services?.length">Услуги по данным оператора — {{ details.services.map(service => service.name).join(', ') }}.</p>
        </template>
        <small v-if="!unavailable">Проверка не резервирует тур.</small>
      </div>
      <div ref="actions" class="booking-actions">
        <a v-if="canRedirect" :href="bookingUrl" target="_blank" rel="noopener noreferrer" class="primary">
          Перейти к оператору <ArrowUpRight :size="19"/>
        </a>
        <PartnerSearch v-else-if="mode === 'partner-search'" :offer-id="tour.id" @availability="partners = $event"/>
        <NuxtLink v-else class="primary" :to="travelLink('/tours')">Вернуться к поиску <Search :size="17"/></NuxtLink>
        <TourInquiry v-if="providerId === 'sletat' && mode === 'partner-search'" :tour="tour" />
        <small v-if="canRedirect">Перед оплатой проверьте цену, багаж и условия отмены у оператора.</small>
        <small v-else-if="mode !== 'partner-search' && !unavailable">Бронирование этого предложения пока недоступно.</small>
      </div>
      <template v-if="radar">
        <button class="radar-toggle" type="button" aria-controls="tour-watch" :aria-expanded="watchOpen" @click="watchOpen = !watchOpen">
          <Bell :size="17"/> Следить за ценой <ChevronDown :size="16" />
        </button>
        <div v-show="watchOpen" id="tour-watch">
          <RadarWatchButton :offer-id="tour.id" :provider-id="providerId" :seen-at="tour.priceUpdatedAt" />
        </div>
      </template>
    </div>
    <Transition name="dock">
      <div v-if="!inView && !galleryOpen" class="mobile-booking-bar">
        <div><small>{{ caption }}</small><strong>{{ amount }}</strong></div>
        <a v-if="canRedirect" :href="bookingUrl" target="_blank" rel="noopener noreferrer" class="primary">
          К оператору <ArrowUpRight :size="16"/>
        </a>
        <button v-else type="button" class="primary" @click="showSummary">
          {{ partners ? 'К партнёрам' : 'Цена и условия' }} <ArrowDown :size="16" />
        </button>
      </div>
    </Transition>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowDown, ArrowUpRight, Bell, ChevronDown, RefreshCw, Search } from '@lucide/vue'
import type { OfferDetails, Tour } from '../../../types/tours'
import { useApi } from '../../../composables/useApi'
import { useTravelNavigation } from '../../../composables/useTravelNavigation'
import RadarWatchButton from '../../radar/ui/RadarWatchButton.vue'
import TourInquiry from "../../commerce/ui/TourInquiry.vue"
import PartnerSearch from '../../commerce/ui/PartnerSearch.vue'
import { checkedQuote, offerPrice, priceDate, webUrl } from '../model/presentation'

const props = defineProps<{
  tour: Tour
  providerName: string
  providerId: string
  detailsEnabled: boolean
  mode: 'search-only' | 'partner-search' | 'offer-redirect'
  galleryOpen: boolean
}>()
const emit = defineEmits<{ transport: [included: boolean | undefined] }>()
const { travelLink } = useTravelNavigation()
const api = useApi()
const details = ref<OfferDetails | null>(null)
const busy = ref(false)
const error = ref('')
const partners = ref(false)
const watchOpen = ref(false)
const radar = computed(() => ['sletat','booking-com'].includes(props.providerId) && !!props.tour.priceUpdatedAt)
const price = computed(() => offerPrice(props.tour.fullPrice, props.tour.price, props.tour.currency))
const lastQuote = computed(() => checkedQuote(details.value))
const amount = computed(() => lastQuote.value?.label ?? price.value.label)
const caption = computed(() => lastQuote.value ? 'После проверки' : price.value.full ? 'Полная цена' : 'Цена предложения')
const stamp = computed(() => lastQuote.value ? lastQuote.value.checkedAt : priceDate(props.tour.priceUpdatedAt))
const bookingUrl = computed(() => props.mode === 'offer-redirect' ? webUrl(props.tour.bookingUrl) : '')
const unavailable = computed(() => details.value?.status === 'unavailable' || details.value?.hotelAvailability === 'unavailable')
const canRedirect = computed(() => bookingUrl.value && !unavailable.value)
const operator = computed(() => details.value?.operator || props.tour.operator)
const summary = ref<HTMLElement>()
const actions = ref<HTMLElement>()
const inView = ref(false)
let observer: IntersectionObserver | undefined
let disposed = false

async function check() {
  if (busy.value || !props.detailsEnabled) return
  busy.value = true
  error.value = ''
  try {
    const result = await api<OfferDetails>('/api/tours/' + encodeURIComponent(props.tour.id) + '/details', {
      method:'POST', query:{ provider:props.providerId },
    })
    if (disposed) return
    details.value = result
    emit('transport', result.status === 'observed' ? result.transportIncluded : undefined)
  } catch {
    error.value = 'Не удалось обновить условия. Повторите проверку или обновите поиск.'
  } finally { busy.value = false }
}

function showSummary() {
  summary.value?.focus({ preventScroll:true })
  summary.value?.scrollIntoView({
    behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block:'start',
  })
}

onMounted(() => {
  if (!actions.value || !window.IntersectionObserver) return
  observer = new IntersectionObserver(entries => {
    inView.value = entries.some(entry => entry.isIntersecting)
  }, { rootMargin:'-80px 0px -90px 0px' })
  observer.observe(actions.value)
})
onBeforeUnmount(() => { disposed = true; observer?.disconnect() })
</script>

<style scoped>
.booking-column { min-width:0; align-self:start; position:sticky; top:calc(var(--header-height) + 22px) }
.summary {
  background:var(--paper); color:var(--ink); border:1px solid var(--line-strong); border-radius:15px;
  padding:24px; scroll-margin-top:12px; max-height:calc(100dvh - var(--header-height) - 42px); overflow:auto;
}
.summary:focus-visible { outline:2px solid var(--line-strong); outline-offset:3px }
.price-row { display:grid; gap:4px; font-size:14px; font-weight:550; color:var(--ink-2) }
.price-value { font:800 clamp(29px,2.7vw,38px)/1.14 var(--font-display); color:var(--ink); letter-spacing:-.045em }
small,.verification p { display:block; font-size:12px; color:var(--ink-2); font-weight:400; line-height:1.55; margin:0 }
dl { margin:20px 0 0; border-top:1px solid var(--line) }
dl:empty { display:none }
dl div { display:flex; justify-content:space-between; gap:10px; font-size:13px; margin-top:12px }
dt { flex-shrink:0; color:var(--ink-2) }
dd { margin:0; font-weight:700; text-align:right }
.verification,.booking-actions { display:grid; gap:8px; margin-top:16px }
.verification .error,.verification [role=alert] { color:var(--danger) }
button,a { cursor:pointer; padding:0; color:inherit; border:0; background:none; font-weight:700; font-size:14px; text-decoration:none }
.refresh,.radar-toggle,.primary { display:flex; gap:9px; align-items:center; justify-content:center; min-height:44px }
.refresh { background:var(--surface); border-radius:9px }
.refresh:disabled { cursor:wait }
.primary { background:var(--journey-lime); color:var(--journey-forest)!important; border-radius:10px; padding:13px 10px; min-height:50px }
.primary:hover { background:#c9ec81 }
.radar-toggle { width:100%; margin-top:12px; padding-top:12px; border-top:1px solid var(--line); font-size:13px }
.radar-toggle svg:last-child { margin-left:auto; transition:transform .28s var(--journey-settle) }
.radar-toggle[aria-expanded=true] svg:last-child { transform:rotate(180deg) }
.mobile-booking-bar { display:none }
@media(max-width:900px) {
  .booking-column { position:static; width:100% }
  .summary { max-height:none; overflow:visible; padding:20px }
  .mobile-booking-bar {
    display:flex; align-items:center; justify-content:space-between; gap:10px; position:fixed; z-index:85;
    inset:auto 0 var(--mini-nav-height, 0px); background:var(--paper); border-top:1px solid var(--line);
    padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));
  }
  .mobile-booking-bar small { font-size:11px }
  .mobile-booking-bar strong { display:block; font-variant-numeric:tabular-nums; font-size:clamp(17px,5vw,21px); letter-spacing:-.035em; line-height:1.25 }
  .mobile-booking-bar .primary { flex:none; padding:11px 14px; min-height:46px; font-size:13px; gap:6px }
}
@media (prefers-reduced-motion:no-preference) {
  .spinning { animation:spin 1s linear infinite }
  @keyframes spin { to { transform:rotate(360deg) } }
  .primary:active,.refresh:active { transform:scale(.97) }
  .primary svg { transition:transform .3s var(--journey-settle) }
  .primary:hover svg { transform:translate(1px,-1px) }
  .dock-enter-active,.dock-leave-active { transition:opacity .2s,transform .28s var(--journey-settle) }
  .dock-enter-from,.dock-leave-to { opacity:0; transform:translateY(12px) }
}
</style>
