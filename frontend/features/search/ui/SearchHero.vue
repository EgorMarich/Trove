<template>
  <section class="hero" :class="{ 'hero--mini': mini }">
    <div class="hero-inner trove-container">
      <div v-if="!mini" class="hero-copy">
        <h1>Куда <em>летим?</em></h1>
        <p>Пакетные туры с перелётом и проживанием</p>
      </div>
      <div v-if="!mini" class="hero-gallery" aria-hidden="true">
        <div class="gallery-main">
          <img ref="mainImage" v-if="!mainImageFailed" src="https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1400&q=88" alt="" fetchpriority="high" @error="mainImageFailed = true" />
          <img v-else class="gallery-fallback" src="/images/bagage.png" alt="" />
        </div>
        <div v-if="!sideImageFailed" class="gallery-side"><img ref="sideImage" src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=700&q=88" alt="" loading="lazy" @error="sideImageFailed = true" /></div>
        <TravelSticker name="sun" class="hero-sticker hero-sticker--sun" />
        <TravelSticker name="sunglasses" class="hero-sticker hero-sticker--glasses" />
      </div>

      <form class="search-shell" aria-label="Поиск туров" @submit.prevent="submit">
        <div v-if="mini" class="search-head">
          <h2>Найти тур</h2>
          <span>Перелёт и проживание</span>
        </div>

        <div class="search-grid">
          <label class="search-field departure-field">
            <Plane :size="20" class="field-icon" />
            <span class="field-content">
              <span>Откуда</span>
              <input ref="departureInput" v-model="form.departure" placeholder="Город вылета" list="trove-departure-cities" :aria-invalid="Boolean(validation && !form.departure.trim())" @input="validation = ''" />
            </span>
          </label>
          <datalist id="trove-departure-cities"><option v-for="city in DEPARTURES" :key="city" :value="city" /></datalist>
          <div ref="countryField" class="search-field country-field">
            <CountrySelect
              v-model="selectedCountryIds"
              :countries="countries"
              label="Куда"
              :placeholder="countriesLoading ? 'Загрузка…' : 'Выберите страну'"
              :multiple="initial.countryIds.length > 1"
              @update:model-value="validation = ''"
            />
          </div>
          <div class="search-field date-field">
            <DateRangePicker v-model="dateRange" mode="range" placeholder="Выберите даты" />
          </div>
          <div class="search-field guests">
            <GuestPicker v-model:adults="form.adults" v-model:children="form.children" />
          </div>
          <button class="search-submit travel-press" type="submit">
            <Search :size="20" />
            <span>Найти тур</span>
          </button>
        </div>
        <p v-if="validation" class="search-message" role="alert">{{ validation }}</p>
        <p v-if="countriesError" class="search-message" role="status">
          Не удалось загрузить страны. <button type="button" @click="loadCountriesList">Повторить</button>
        </p>
        <div class="quick-row">
          <span>Быстрый поиск</span>
          <div>
            <button v-for="item in quick" :key="item.id" type="button" @click="quickSearch(item.id)">
              {{ item.flag }} {{ item.name }}
            </button>
          </div>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'
import { Plane, Search } from '@lucide/vue'
import GuestPicker from '../../../shared/ui/guests/GuestPicker.vue'
import CountrySelect from '../../../shared/ui/select/CountrySelect.vue'
import { useCountries } from '../../../composables/useCountries'
import DateRangePicker, { type DateRangeValue } from '../../../shared/ui/datePicker/DateRangePicker.vue'
import { useAnalytics } from '@composables/useAnalytics'
import { useRoute } from 'vue-router'
import { DEPARTURES, MAX_COUNTRIES, parseCatalogQuery } from '../../filters/model/catalogQuery'

defineProps<{ mini?: boolean }>()

const emit = defineEmits<{
  search: [payload: {
    countryIds: number[]
    departure: string
    date: string
    dateTo: string
    guests: number
    children: number
  }]
}>()

const analytics = useAnalytics()
const { countries, load: loadCountriesList, loading: countriesLoading, error: countriesError } = useCountries()
const initial = parseCatalogQuery(useRoute().query)
const selectedCountryIds = ref<number[]>(initial.countryIds)
const validation = ref('')
const departureInput = ref<HTMLInputElement | null>(null)
const countryField = ref<HTMLElement | null>(null)
const mainImage = ref<HTMLImageElement | null>(null)
const sideImage = ref<HTMLImageElement | null>(null)
const mainImageFailed = ref(false)
const sideImageFailed = ref(false)

const form = reactive({
  departure: initial.departure,
  dateFrom: initial.dateFrom,
  dateTo: initial.dateTo,
  adults: initial.guests,
  children: initial.children,
})

const dateRange = computed<DateRangeValue>({
  get: () => ({ from: form.dateFrom, to: form.dateTo }),
  set: (value) => { form.dateFrom = value.from; form.dateTo = value.to },
})

// ID из GetCountries
const quick = [
  { id: 4, name: 'Турция', flag: '🇹🇷' },
  { id: 40, name: 'Египет', flag: '🇪🇬' },
  { id: 119, name: 'ОАЭ', flag: '🇦🇪' },
]

const submit = () => {
  validation.value = ''
  if (!form.departure.trim()) {
    validation.value = 'Укажите город вылета.'
    departureInput.value?.focus()
    return
  }
  if (!DEPARTURES.some(city => city === form.departure.trim())) {
    validation.value = 'Пока доступны вылеты из Москвы и Санкт-Петербурга.'
    departureInput.value?.focus()
    return
  }
  if (form.children > 0) {
    validation.value = 'Поиск с детьми пока недоступен. Для расчёта цены нужно передавать возраст каждого ребёнка.'
    return
  }
  if (selectedCountryIds.value.length > MAX_COUNTRIES) { validation.value = 'Выберите не более пяти стран.'; return }
  if (!selectedCountryIds.value.length) {
    validation.value = 'Выберите страну назначения.'
    countryField.value?.querySelector('button')?.focus()
    return
  }
  const payload = {
    countryIds: [...selectedCountryIds.value],
    departure: form.departure.trim(),
    date: form.dateFrom,
    dateTo: form.dateTo,
    guests: form.adults,
    children: form.children,
  }
  void analytics.track('search_submitted', {
    countryIds: payload.countryIds,
    departure: payload.departure,
    guests: form.adults + form.children,
  })
  emit('search', payload)
}

const quickSearch = (id: number) => {
  selectedCountryIds.value = [id]
  submit()
}

onMounted(() => {
  // SSR images can fail before Vue attaches error handlers.
  if (mainImage.value?.complete && !mainImage.value.naturalWidth) mainImageFailed.value = true
  if (sideImage.value?.complete && !sideImage.value.naturalWidth) sideImageFailed.value = true
  void loadCountriesList()
})
</script>

<style scoped lang="scss">
.hero {
  --hero-forest: var(--journey-forest);
  --hero-accent: var(--journey-lime);
  --hero-canvas: var(--journey-paper);
  background: var(--hero-forest);
  color: #fff;
}
.hero-inner {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, .85fr);
  grid-template-areas: 'copy gallery' 'search search';
  align-items: center;
  gap: 24px 52px;
  padding: 38px 0 32px;
}
.hero-copy { grid-area: copy; }
h1 {
  margin: 0 0 18px;
  font-family: var(--font-display);
  font-size: clamp(40px, 5vw, 70px);
  line-height: 1.02; font-weight: 800; letter-spacing: -.055em; color: #fff;
}
h1 em { font-style: normal; color: var(--hero-accent); }
.hero-copy > p { max-width: 560px; margin: 0; color: #d9e5d0; font-size: 17px; line-height: 1.6; }

.hero-gallery { grid-area: gallery; position: relative; height: 224px; isolation: isolate; }
.gallery-main,.gallery-side { position: absolute; overflow: hidden; }
.gallery-main { inset: 0 55px 20px 0; border-radius: 20px; background: #32482b; display:grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items:center; }
.gallery-side { right: 0; bottom: 0; width: 38%; height: 44%; border: 6px solid var(--hero-forest); border-radius: 16px; }
.gallery-main img,.gallery-side img { width: 100%; height: 100%; display: block; object-fit: cover; }
.gallery-main .gallery-fallback { width: 70%; height: 70%; object-fit: contain; background: transparent; }
.hero-sticker { position: absolute; z-index: 2; height: auto; object-fit: contain; background: transparent; }
.hero-sticker--sun { width: 100px; right: 0; top: -18px;  }
.hero-sticker--glasses { width: 108px; left: -24px; bottom: 0; transform: rotate(-13deg);  }


.search-shell {
  grid-area: search;
  position: relative; z-index: 20;
  padding: 16px;
  background: var(--hero-canvas); color: var(--ink);
  border-radius: 18px;
}
.search-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 0 2px 12px; }
.search-head h2 { margin: 0; font-size: 18px; font-weight: 800; color: var(--hero-forest); }
.search-head > span { color: var(--muted); font-size: 12px; }
.search-grid { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.12fr) minmax(0,1.15fr) minmax(0,1.15fr) minmax(136px,.77fr); gap: 6px; }
.search-field {
  position: relative; display: flex; align-items: center; gap: 10px;
  min-width: 0; min-height: 76px; padding: 11px 14px;
  border: 1px solid #dce2d5; background: #fff; border-radius: 10px;
}
.search-field:focus-within { border-color: #52783e; }
.field-icon { flex: 0 0 auto; color: var(--hero-forest); }
.field-content { min-width: 0; flex: 1; }
.field-content > span { display: block; margin-bottom: 5px; color: var(--muted); font-size: 11px; line-height: 1; font-weight: 800; }
.field-content input { width: 100%; min-width: 0; padding: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font-size: 15px; font-weight: 700; }
.field-content input::placeholder { color: var(--muted); font-weight: 600; }
.country-field,.date-field,.guests { padding: 0; }
.country-field :deep(.country-select),.date-field :deep(.date-picker),.guests :deep(.guest-picker) { width: 100%; }
.country-field :deep(.cs-trigger) { min-height: 74px; border: 0; border-radius: 10px; background: #fff; }
.country-field :deep(.cs-placeholder) { font-size: 14px; color: var(--muted); }
.country-field :deep(.cs-chip) { padding: 0; background: transparent; color: var(--ink); font-size: 15px; }
.country-field :deep(.cs-dropdown) { min-width: 260px; max-width: calc(100vw - 64px); }
.search-shell :deep(.cs-icon),.search-shell :deep(.trigger-icon) { color: var(--hero-forest); }
.date-field :deep(.date-trigger) { min-height: 74px; border-radius: 10px; }
.search-submit { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 54px; border: 1px solid #c0dd83; border-radius: 10px; background: var(--hero-accent); color: var(--hero-forest); font-size: 15px; font-weight: 800; cursor: pointer; }
.search-submit:hover { background: #c4e77b; }
.search-submit:active,.quick-row button:active { transform: scale(.98); }
.search-message { margin: 10px 0 0; color: #913e29; font-size: 13px; font-weight: 600; }
.search-message button { padding: 0 4px; border: 0; background: transparent; color: inherit; text-decoration: underline; cursor: pointer; }
.quick-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; padding: 13px 2px 0; }
.quick-row > span { color: var(--muted); font-size: 12px; font-weight: 700; }
.quick-row > div { display: flex; flex-wrap: wrap; gap: 6px; }
.quick-row button { min-height: 34px; padding: 6px 11px; border: 1px solid #dce2d5; border-radius: 8px; background: #fff; color: var(--hero-forest); font-size: 12px; font-weight: 700; cursor: pointer; }
.quick-row button:hover { background: var(--hero-accent); border-color: #c0dd83; }

@media(max-width:1120px) {
  .search-grid { grid-template-columns: repeat(4,minmax(0,1fr)); }
  .search-submit { grid-column: 1 / -1; }
  .date-field :deep(.calendar-popover) { left: auto; right: calc(-100% - 6px); transform: none; }
}
@media(max-width:800px) {
  .hero-inner { grid-template-columns: 1fr; grid-template-areas: 'copy' 'search' 'gallery'; padding: 32px 0 24px; gap: 22px; }
  .hero-gallery { height: 200px; max-width: 480px; width: 100%; justify-self: end; }
  .hero-sticker--glasses { left: -8px; }
  .hero-copy > p { font-size: 15px; }
  .search-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .date-field :deep(.calendar-popover) { left: 0; right: auto; }
}
@media(max-width:720px) {
  .date-field :deep(.calendar-popover) { left: 0; right: 0; }
}
@media(max-width:540px) {
  h1 { font-size: clamp(36px, 9.4vw, 48px); }
  .hero-inner { padding: 27px 0 20px; }
  .search-shell { padding: 12px; }
  .search-head > span { display: none; }
  .search-grid { grid-template-columns: 1fr; }
  .search-field,.country-field :deep(.cs-trigger),.date-field :deep(.date-trigger) { min-height: 64px; }
  .country-field :deep(.cs-dropdown) { min-width: 0; max-width: 100%; }
  .guests :deep(.popover) { right: 0; width: min(360px, 100%); }
  .hero-gallery { height: 160px; }
  .hero-sticker--sun { width: 75px; }
  .hero-sticker--glasses { width: 78px; }
}
@media(prefers-reduced-motion:reduce) {
  .hero-sticker { animation: none; }
  .search-submit:active,.quick-row button:active { transform: none; }
}

/* Same validated form and country dictionary, tailored only in the Mini App. */
.hero--mini{background:transparent;color:var(--ink)}
.hero--mini .hero-inner{display:block;width:100%;padding:0}
.hero--mini .search-shell{padding:13px;background:var(--paper);border:1px solid var(--line);border-radius:16px}
.hero--mini .search-grid{grid-template-columns:1fr}
.hero--mini .search-field,.hero--mini .country-field :deep(.cs-trigger),.hero--mini .date-field :deep(.date-trigger){min-height:60px}
.hero--mini .search-head>span{display:inline;font-size:10px}
.hero--mini .country-field :deep(.cs-dropdown){min-width:0;max-width:100%}
.hero--mini .date-field :deep(.calendar-popover){left:0;right:auto;transform:none;width:min(760px,calc(100vw - 32px))}
.hero--mini .search-shell:has(.calendar-popover,.cs-dropdown,.popover){z-index:160}
@media(max-width:720px){.hero--mini .date-field :deep(.calendar-popover){inset:0;width:100%;padding-top:calc(18px + var(--tg-top,0px));padding-bottom:calc(18px + var(--tg-bottom,0px))}}
.hero--mini .guests :deep(.popover){right:0;width:min(360px,100%)}
.hero--mini .search-submit{min-height:52px;font-weight:800}
.hero:not(.hero--mini) .quick-row button { border:0; background:none; padding:0 6px; min-height:36px; font-size:13px; text-decoration:underline; text-decoration-color:#bcc9b4; text-underline-offset:4px }
.hero:not(.hero--mini) .quick-row button:hover { text-decoration-color:currentColor }
@media(max-width:800px) {
  .hero:not(.hero--mini) .hero-inner { grid-template-columns:minmax(0,1fr); grid-template-areas:'copy' 'search'; gap:18px }
  .hero-gallery { grid-area:copy; width:66px; height:66px; align-self:start }
  .gallery-main,.gallery-side,.hero-sticker--glasses { display:none }
  .hero-sticker--sun { width:100%; top:-6px }
  .hero-copy { padding-right:68px }
  .hero-copy h1 { font-size:clamp(30px,8vw,42px); margin-bottom:8px }
  .hero-copy>p { font-size:14px; line-height:1.4 }
  .hero:not(.hero--mini) .quick-row { padding-top:6px }
  .hero:not(.hero--mini) .quick-row>span { display:none }
  .hero:not(.hero--mini) .quick-row>div { justify-content:space-around; width:100%; gap:0 }
}
</style>
