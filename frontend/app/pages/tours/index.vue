<template>
  <div class="tours-page">
    <section class="results-header">
      <div class="trove-container">
        <NuxtLink class="travel-back" :to="toTravel('/')"><ArrowLeft :size="18"/> Главная</NuxtLink>
        <div class="header-row">
          <div>
            <h1 class="travel-title">{{ title }}</h1>
            <p role="status" v-if="!error">{{ loading && !tours.length ? 'Ищем предложения…' : 'Найдено вариантов — ' + total.toLocaleString('ru-RU') }}</p>
          </div>
          <div class="search-header-actions">
            <button type="button" class="change-search travel-press" :disabled="savingSearch || savedSignature === signature" @click="saveCurrentSearch">
              <Bookmark :size="17" :fill="savedSignature === signature ? 'currentColor' : 'none'" /> {{ savingSearch ? 'Сохраняем…' : savedSignature === signature ? 'Поиск сохранён' : 'Сохранить поиск' }}
            </button>

          </div>
        </div>
        <p v-if="saveMessage" class="provider-note" role="status">{{ saveMessage }}</p>
      </div>
    </section>

    <section class="trove-container search-summary">
          <div class="summary-item"><MapPin :size="18" /><div><small>Куда</small><strong>{{ selectedCountryNames.length ? selectedCountryNames.join(', ') : applied.destination || (applied.countryIds.length ? 'Выбранные страны' : 'Любое направление') }}</strong></div></div>
      <div class="summary-item"><Plane :size="18" /><div><small>Откуда</small><strong>{{ applied.departure }}</strong></div></div>
      <div class="summary-item"><CalendarDays :size="18" /><div><small>Дата</small><strong>{{ dateSummary }}</strong></div></div>
      <div class="summary-item"><Users :size="18" /><div><small>Путешественники</small><strong>{{ applied.guests }} взр.{{ applied.children ? ` · ${applied.children} дет.` : '' }}</strong></div></div>
      <NuxtLink :to="changeSearchLink" class="summary-button travel-press"><Pencil :size="16"/> Изменить поиск</NuxtLink>
    </section>

    <section class="trove-container results-layout">
      <component :is="compact ? 'dialog' : 'aside'" id="catalog-filters" ref="filters" class="filters"
        aria-label="Фильтры поиска" @cancel.prevent="dismissFilters" @click="onPanelClick">
        <div class="filters-mobile-head"><div><SlidersHorizontal :size="18" /><b>Фильтры</b><span v-if="activeFilterCount">{{ activeFilterCount }}</span></div><button type="button" aria-label="Закрыть фильтры" @click="dismissFilters"><X :size="19" /></button></div>

        <div class="filters-head"><div><SlidersHorizontal :size="18" /><b>Фильтры</b></div></div>

        <div class="filter-scroll">
          <section class="filter-block price-block">
            <div class="filter-title"><label>Цена предложения, ₽</label><span>{{ formatPrice(draft.priceFrom) }} — {{ formatPrice(draft.priceTo) }}</span></div>
            <div class="range-wrap" :style="{ '--from': `${priceFromPercent}%`, '--to': `${priceToPercent}%` }">
              <div class="range-track"></div><div class="range-fill"></div>
              <input v-model.number="draft.priceFrom" class="range-input" type="range" :min="PRICE_MIN" :max="PRICE_MAX" :step="1000" aria-label="Минимальная цена" @input="normalizePrice('from')" />
              <input v-model.number="draft.priceTo" class="range-input" type="range" :min="PRICE_MIN" :max="PRICE_MAX" :step="1000" aria-label="Максимальная цена" @input="normalizePrice('to')" />
            </div>
            <div class="price-inputs"><label><span>От</span><input v-model.number="draft.priceFrom" type="number" :min="PRICE_MIN" :max="PRICE_MAX" :step="1000" inputmode="numeric" @change="normalizePrice('from')" /></label><span class="dash">—</span><label><span>До</span><input v-model.number="draft.priceTo" type="number" :min="PRICE_MIN" :max="PRICE_MAX" :step="1000" inputmode="numeric" @change="normalizePrice('to')" /></label></div>
          </section>

          <section class="filter-block">
            <CountrySelect
              v-model="draft.countryIds"
              :countries="countries"
              placeholder="Любая страна"
              multiple
            />
          </section>

          <section class="filter-block">
            <div class="filter-title"><label>Питание</label></div>
            <Checkbox v-for="item in mealOptions" :key="item.value" :model-value="draft.meals.includes(item.value)" @update:model-value="toggleArray('meals', item.value, $event)">{{ item.label }}</Checkbox>
          </section>

          <section class="filter-block">
            <div class="filter-title"><label>Звёздность</label></div>
            <div class="star-options"><button v-for="star in 5" :key="star" type="button" :class="{ active: draft.stars.includes(star) }" @click="toggleArray('stars', star)"><Star :size="15" fill="currentColor" /> {{ star }}</button></div>
          </section>

          <section class="filter-block">
            <div class="filter-title"><label>Рейтинг</label></div>
            <div class="rating-options"><button v-for="rating in [3,3.5,4,4.5]" :key="rating" type="button" :class="{ active: draft.rating === rating }" @click="draft.rating = draft.rating === rating ? undefined : rating"><Star :size="14" fill="currentColor" /> {{ rating }}+</button></div>
          </section>

          <section class="filter-block">
            <div class="filter-title"><label>Даты поездки</label><span>Период вылета</span></div>
            <DateRangePicker v-model="dateRange" mode="range" />
            <div class="flexible-options"><button v-for="item in flexibleOptions" :key="item.value" type="button" :class="{ active: draft.flexible === item.value }" @click="draft.flexible = draft.flexible === item.value ? '' : item.value">{{ item.label }}</button></div>
          </section>

          <section class="filter-block">
            <div class="filter-title"><label>Длительность</label></div>
            <div class="duration-options"><button v-for="item in durationOptions" :key="item.value" type="button" :class="{ active: draft.duration === item.value }" @click="draft.duration = draft.duration === item.value ? '' : item.value">{{ item.label }}</button></div>
          </section>

          <section class="filter-block">
            <div class="filter-title"><label>Город вылета</label></div>
            <div class="duration-options">
              <button
                v-for="item in departureCityOptions"
                :key="item.value"
                type="button"
                :class="{ active: draft.departure === item.value }"
                @click="draft.departure = item.value"
              >{{ item.label }}</button>
            </div>
          </section>


        </div>

        <p v-if="filterError" class="filter-error" role="alert">{{ filterError }}</p>
        <div class="filters-actions"><button type="button" class="reset-button" @click="resetFilters">Сбросить</button><button type="button" class="apply-button travel-press" @click="applyFilters">Применить фильтры</button></div>
      </component>

      <div class="results-main">
        <div class="toolbar">
          <button ref="filterTrigger" class="mobile-filter-trigger" type="button" aria-controls="catalog-filters"
            :aria-expanded="filtersOpen" @click="openFilters">
            <SlidersHorizontal :size="17" /> Фильтры <span v-if="activeFilterCount">{{ activeFilterCount }}</span>
          </button>
          <div class="chips"><button v-for="item in chips" :key="item.key" :class="{active: item.active()}" :aria-pressed="item.active()" @click="quickFilter(item.key)">{{ item.label }}</button></div>
        <SortSelect v-model="sort" :options="sortOptions" /></div>
        <p v-if="unavailableProviders.length" class="provider-note" role="status">Не все источники ответили: {{ unavailableProviders.join(', ') }}.</p>
        <p v-if="limited && !loading" class="provider-note">Поставщики передали часть предложений. Уточните даты или направление, чтобы сузить поиск.</p>
        <InfiniteTours
          :tours="tours"
          :loading="loading"
          :has-more="hasMore"
          :error="error"
          @load-more="loadMore"
          @retry="retry"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useTravelNavigation } from '@composables/useTravelNavigation'
import CountrySelect from '../../../shared/ui/select/CountrySelect.vue'
import SortSelect from '../../../shared/ui/select/SortSelect.vue'
import { useCountries } from '../../../composables/useCountries'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { Bookmark, CalendarDays, ArrowLeft, MapPin, Plane, Pencil, SlidersHorizontal, Star, Users, X } from '@lucide/vue'
import { useRoute, useRouter } from 'vue-router'
import InfiniteTours from '@features/pagination/InfiniteTours.vue'
import DateRangePicker, { type DateRangeValue } from '../../../shared/ui/datePicker/DateRangePicker.vue'
import Checkbox from '../../../shared/ui/checkbox/Checkbox.vue'
import { useTours } from '../../../composables/useTours'
import { useAnalytics } from '../../../composables/useAnalytics'
import { useAuth } from '../../../composables/useAuth'
import { usePersonalization } from '../../../composables/usePersonalization'
import { buildCatalogQuery, catalogSearchParams, parseCatalogQuery, PRICE_MIN, PRICE_MAX, MAX_COUNTRIES, DEPARTURES, type CatalogFilters } from '../../../features/filters/model/catalogQuery'

const { toTravel } = useTravelNavigation()
const route = useRoute()
const router = useRouter()
const analytics = useAnalytics()
const { countries, load: loadCountriesList } = useCountries()
const { tours, total, providerStatus, limited, loading, error, search, hasMore, loadMore, retry } = useTours()
const auth = useAuth()
const personalization = usePersonalization()
const savingSearch = ref(false)
const saveMessage = ref('')
const savedSignature = ref('')
const filtersOpen = ref(false)
const compact = ref(false)
const filters = ref<HTMLElement>()
const filterTrigger = ref<HTMLButtonElement>()
let breakpoint: MediaQueryList | undefined

function openFilters() {
  if (!(filters.value instanceof HTMLDialogElement)) return
  filters.value.showModal()
  filtersOpen.value = true
}
function closeFilters() {
  if (filters.value instanceof HTMLDialogElement && filters.value.open) {
    filters.value.close()
    filterTrigger.value?.focus({ preventScroll:true })
  }
  filtersOpen.value = false
}
function dismissFilters() {
  if (!filtersOpen.value) return
  draft.value = parseCatalogQuery(route.query)
  filterError.value = ''
  closeFilters()
}
function onPanelClick(event: MouseEvent) {
  if (!filtersOpen.value || event.target !== filters.value || !filters.value) return
  if (event.clientY < filters.value.getBoundingClientRect().top) dismissFilters()
}
function syncLayout() {
  if (filtersOpen.value) dismissFilters()
  compact.value = breakpoint?.matches ?? false
}
const filterError = ref('')
const applied = computed(() => parseCatalogQuery(route.query))
const draft = ref<CatalogFilters>(parseCatalogQuery(route.query))
const dateRange = computed<DateRangeValue>({
  get: () => ({ from: draft.value.dateFrom, to: draft.value.dateTo }),
  set: value => { draft.value.dateFrom = value.from; draft.value.dateTo = value.to },
})
const sort = computed<string>({
  get: () => applied.value.sort,
  set: value => { void commit({ ...applied.value, sort: value as CatalogFilters['sort'] }) },
})
const title = computed(() => {
  const name = applied.value.destination || selectedCountryNames.value.join(', ')
  return name ? 'Туры · ' + name : 'Пакетные туры'
})
const formatDate = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'))
const dateSummary = computed(() => applied.value.dateFrom
  ? `${formatDate(applied.value.dateFrom)}${applied.value.dateTo ? ' — ' + formatDate(applied.value.dateTo) : ''}${applied.value.flexible ? ' ±' + applied.value.flexible + ' дн.' : ''}`
  : 'Любая дата')
const priceFromPercent = computed(() => ((draft.value.priceFrom - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100)
const priceToPercent = computed(() => ((draft.value.priceTo - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100)
const departureCityOptions = DEPARTURES.map(value => ({value, label: value}))
const sortOptions = [
  { value: 'recommended', label: 'Рекомендуемые' },
  { value: 'price', label: 'Сначала дешевле' },
  { value: 'price-desc', label: 'Сначала дороже' },
  { value: 'rating', label: 'По рейтингу' },
  { value: 'duration', label: 'Короткие поездки' },
]
const mealOptions = [
  { value: 'AI', label: 'Всё включено' }, { value: 'UAI', label: 'Ультра всё включено' },
  { value: 'BB', label: 'Завтрак' }, { value: 'HB', label: 'Полупансион' },
  { value: 'FB', label: 'Полный пансион' }, { value: 'RO', label: 'Без питания' },
]
const flexibleOptions = [{value:'3' as const,label:'±3 дня'},{value:'7' as const,label:'±7 дней'}]
const durationOptions = [
  {value:'week' as const,label:'До 7 ночей'}, {value:'medium' as const,label:'8–12 ночей'}, {value:'long' as const,label:'13+ ночей'},
]
const formatPrice = (value: number) => new Intl.NumberFormat('ru-RU').format(Math.round(value)) + ' ₽'
function toggleArray<K extends 'meals' | 'stars'>(key: K, value: CatalogFilters[K][number], explicit?: boolean) {
  const list = draft.value[key] as (string | number)[]
  const shouldAdd = explicit ?? !list.includes(value)
  const next = shouldAdd ? [...new Set([...list, value])] : list.filter(item => item !== value)
  draft.value = { ...draft.value, [key]: next }
}
function normalizePrice(side: 'from' | 'to') {
  if (side === 'from') draft.value.priceFrom = Math.min(Math.max(Number(draft.value.priceFrom) || PRICE_MIN, PRICE_MIN), draft.value.priceTo)
  else draft.value.priceTo = Math.max(Math.min(Number.isFinite(Number(draft.value.priceTo)) ? Number(draft.value.priceTo) : PRICE_MAX, PRICE_MAX), draft.value.priceFrom)
}
async function commit(next: CatalogFilters) {
  filterError.value = ''
  if (next.countryIds.length > MAX_COUNTRIES) {
    filterError.value = 'Выберите не более пяти стран за один поиск.'
    return
  }
  const changedCountry = next.countryIds.join(',') !== applied.value.countryIds.join(',')
  if (changedCountry) next = { ...next, destination: undefined }
  const normalized = buildCatalogQuery(next)
  if (JSON.stringify(catalogSearchParams(next)) === JSON.stringify(catalogSearchParams(applied.value))) {
    draft.value = parseCatalogQuery(route.query)
    closeFilters()
    return
  }
  await router.push({ query: { ...route.query, ...normalized } })
  closeFilters()
}
async function applyFilters() {
  if (draft.value.dateFrom && draft.value.dateTo && draft.value.dateFrom > draft.value.dateTo) { filterError.value = 'Проверьте даты поездки.'; return }
  normalizePrice('from'); normalizePrice('to')
  await commit({ ...draft.value })
}
function resetFilters() {
  draft.value = { ...parseCatalogQuery({}), departure: applied.value.departure, guests: applied.value.guests, children: applied.value.children, sort: applied.value.sort }
  void commit(draft.value)
}
function quickFilter(key: string) {
  const next = { ...applied.value, meals: [...applied.value.meals], stars: [...applied.value.stars] }
  if (key === 'price') { next.priceTo = next.priceTo === 100000 ? PRICE_MAX : 100000; next.priceFrom = Math.min(next.priceFrom, next.priceTo) }
  if (key === 'meal') next.meals = next.meals.includes('AI') ? next.meals.filter(v => v !== 'AI') : [...next.meals, 'AI']
  if (key === 'stars') next.stars = next.stars.includes(5) ? [] : [5]
  void commit(next)
}
const activeFilterCount = computed(() =>
  (applied.value.priceFrom !== PRICE_MIN || applied.value.priceTo !== PRICE_MAX ? 1 : 0)
  + applied.value.meals.length + applied.value.stars.length + applied.value.countryIds.length
  + Number(Boolean(applied.value.duration)) + Number(Boolean(applied.value.rating))
  + Number(Boolean(applied.value.flexible)) + Number(Boolean(applied.value.dateFrom || applied.value.dateTo))
)
const chips = [
  { key: 'price', label: 'До 100 000 ₽', active: () => applied.value.priceTo <= 100000 },
  { key: 'meal', label: 'Всё включено', active: () => applied.value.meals.includes('AI') },
  { key: 'stars', label: '5 звёзд', active: () => applied.value.stars.includes(5) },
]
const selectedCountryNames = computed(() => countries.value.filter(c => applied.value.countryIds.includes(c.id)).map(c => c.name))
const unavailableProviders = computed(() => providerStatus.value.filter(p => !p.ok || p.partial).map(p => p.name))
const changeSearchLink = computed(() => ({ path: toTravel('/#search') === '/#search' ? '/' : toTravel('/#search'), query: {
  departure: applied.value.departure, countryIds: applied.value.countryIds.join(',') || undefined,
  dateFrom: applied.value.dateFrom || undefined, dateTo: applied.value.dateTo || undefined,
  guests: String(applied.value.guests), children: applied.value.children ? String(applied.value.children) : undefined,
} }))
// URL is the applied source of truth; draft edits don't filter stale results.
const signature = computed(() => JSON.stringify(catalogSearchParams(applied.value)))
async function saveCurrentSearch() {
  if (savingSearch.value || savedSignature.value === signature.value) return
  savingSearch.value = true
  saveMessage.value = ''
  const current = signature.value
  const params = buildCatalogQuery(applied.value)
  const name = selectedCountryNames.value.join(', ') || applied.value.destination || 'Туры из ' + applied.value.departure
  try {
    await auth.load()
    if (!auth.user.value) {
      await navigateTo({ path: '/auth/login', query: { redirect: route.fullPath } })
      return
    }
    await personalization.saveSearch(name, params)
    savedSignature.value = current
    saveMessage.value = 'Поиск доступен в личном кабинете.'
  } catch {
    saveMessage.value = 'Не удалось сохранить поиск. Попробуйте ещё раз.'
  } finally {
    savingSearch.value = false
  }
}
const load = () => {
  void analytics.track('catalog_search_started')
  return search(catalogSearchParams(applied.value))
}
let mounted = false
watch(signature, () => {
  draft.value = parseCatalogQuery(route.query)
  filterError.value = ''
  saveMessage.value = ''
  if (mounted) void load()
})
onMounted(() => {
  breakpoint = window.matchMedia('(max-width: 760px)')
  syncLayout()
  breakpoint.addEventListener('change', syncLayout)
  mounted = true
  void loadCountriesList()
  void load()
})
onBeforeUnmount(() => {
  breakpoint?.removeEventListener('change', syncLayout)
  closeFilters()
})
</script>

<style scoped>
.filter-block{padding:18px 16px;border-bottom:1px solid var(--line)}
.filter-block:last-child{border-bottom:0}
.filter-block>.checkbox{display:flex;margin-top:11px}
.filter-title{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px}
.filter-title label{font-size:12px;font-weight:700}
.filter-title span{color:var(--muted);font-size:10px;font-weight:700}
.range-wrap{position:relative;height:34px;margin:2px 4px}
.range-track,.range-fill{position:absolute;top:15px;height:4px;border-radius:99px}
.range-track{left:0;right:0;background:var(--line)}
.range-fill{left:var(--from);right:calc(100% - var(--to));background:var(--brand)}
.range-input{position:absolute;inset:0;width:100%;height:34px;margin:0;background:transparent;pointer-events:none;appearance:none;-webkit-appearance:none}
.range-input::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:20px;height:20px;border:4px solid var(--paper);border-radius:50%;background:var(--brand);box-shadow:0 0 0 1px var(--brand),0 3px 8px rgba(16,32,25,.16);pointer-events:auto;cursor:grab}
.range-input::-moz-range-thumb{width:13px;height:13px;border:4px solid var(--paper);border-radius:50%;background:var(--brand);box-shadow:0 0 0 1px var(--brand),0 3px 8px rgba(16,32,25,.16);pointer-events:auto;cursor:grab}
.range-input:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px rgba(242,100,74,.18)}
.price-inputs{display:grid;grid-template-columns:1fr 12px 1fr;align-items:end;gap:6px;margin-top:6px}
.price-inputs label span{display:block;margin-bottom:4px;color:var(--muted);font-size:12px;font-weight:650}
.price-inputs input{width:100%;height:37px;padding:0 9px;border:1px solid var(--line);border-radius:9px;background:var(--surface);font-size:12px;font-weight:700;outline:0}
.price-inputs input:focus{border-color:var(--brand);background:var(--paper)}
.dash{padding-bottom:9px;color:var(--muted);text-align:center}
.star-options,.rating-options,.duration-options,.flexible-options{display:flex;flex-wrap:wrap;gap:6px}
.star-options button,.rating-options button,.duration-options button,.flexible-options button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:38px;padding:0 9px;border:1px solid var(--line);border-radius:9px;background:var(--paper);color:var(--ink-2);font-size:12px;font-weight:650;cursor:pointer}
.star-options button.active,.rating-options button.active,.duration-options button.active,.flexible-options button.active{border-color:var(--brand);background:var(--brand-soft);color:var(--brand-dark)}
.star-options button svg,.rating-options button svg{color:var(--yellow)}

.tours-page { min-height:100vh; padding:16px 0 64px }
.header-row,.filters-head>div,.summary-item,.toolbar,.chips,.filters-mobile-head>div,.filters-actions {
  display:flex; align-items:center; gap:10px;
}
.header-row { justify-content:space-between; margin:14px 0 22px; flex-wrap:wrap }
.header-row p,.provider-note,.filter-error { margin:8px 0 0; font-size:14px; color:var(--ink-2) }
.provider-note { margin:0 0 14px }
.filter-error { color:var(--danger); padding:0 14px 12px }
.change-search,.summary-button,.filters-mobile-head button,.mobile-filter-trigger,.chips button,.filters-actions button {
  display:inline-flex; justify-content:center; align-items:center; gap:7px; min-height:44px;
  padding:0 14px; font-size:13px; font-weight:650; color:var(--ink); background:var(--paper);
  border:1px solid var(--line-strong); border-radius:10px; text-decoration:none; cursor:pointer;
}
.change-search:disabled { color:var(--green); cursor:default }
.search-summary {
  display:grid; grid-template-columns:repeat(4,minmax(0,1fr)) auto; align-items:center;
  padding:16px; gap:16px; background:var(--paper); border:1px solid var(--line); border-radius:var(--journey-radius);
}
.summary-item svg,.change-search svg { flex:none }
.summary-item small,.summary-item strong { display:block; font-size:12px; color:var(--ink-2); overflow-wrap:anywhere }
.summary-item strong { font-size:14px; color:var(--ink) }
.summary-button { border:0; background:var(--surface) }
.results-layout { display:grid; grid-template-columns:290px minmax(0,1fr); gap:24px; padding-top:24px }
.filters,.toolbar {
  --brand:var(--green); --brand-dark:var(--journey-forest); --brand-soft:#ebf6d5;
}
.filters {
  position:sticky; top:calc(var(--header-height) + 14px); align-self:start; min-width:0;
  background:var(--paper); border:1px solid var(--line); border-radius:var(--journey-radius); color:var(--ink);
  overflow:hidden; padding:0; z-index:12;
}
.filters:has(.calendar-popover) { z-index:160 }
.filters-head,.filters-mobile-head { padding:16px; border-bottom:1px solid var(--line) }
.filters-mobile-head,.mobile-filter-trigger { display:none }
.filter-scroll { max-height:calc(100dvh - var(--header-height) - 164px); overflow:auto; overscroll-behavior:contain }
.filters-actions { padding:12px; border-top:1px solid var(--line) }
.filters-actions .apply-button { flex:1; background:var(--journey-forest); color:white; border:0; padding-inline:8px }
.filters :deep(.cs-dropdown) { min-width:0; width:100%; position:static; margin-top:6px; box-shadow:none }
.filters :deep(.calendar-popover) { position:fixed; inset:50% auto auto 50%; transform:translate(-50%,-50%); max-height:90dvh; overflow:auto }
.toolbar { justify-content:space-between; flex-wrap:wrap; margin-bottom:16px }
.chips { flex-wrap:wrap; gap:6px }
.chips button { padding:0 10px; font-size:12px; min-height:38px; border-color:var(--line-strong) }
.chips button.active { background:var(--brand-soft); color:var(--brand-dark); border-color:#9cbe65 }
.change-search:hover,.summary-button:hover,.mobile-filter-trigger:hover,.chips button:hover { border-color:var(--green) }
.toolbar :deep(.sort-select__label) { display:none }
.results-main { min-width:0 }
@media(max-width:1050px) {
  .results-layout { grid-template-columns:260px minmax(0,1fr); gap:18px }
  .search-summary { grid-template-columns:repeat(2,minmax(0,1fr)) auto }
  .summary-button { grid-column:3; grid-row:1/3 }
}
@media(max-width:760px) {
  .tours-page { padding-top:6px }
  .results-header .trove-container { position:relative }
  .header-row { margin:10px 0 16px }
  .header-row p { font-size:13px }
  .change-search { position:absolute; top:0; right:0; border:0; padding:0; background:none }
  .search-summary { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; padding:13px 14px 0 }
  .summary-item { gap:8px }
  .summary-item strong { font-size:13px }
  .summary-item small { font-size:11px }
  .summary-button { grid-area:auto / 1 / auto / -1; border-radius:0; background:none; border-top:1px solid var(--line) }
  .results-layout { display:block; padding-top:14px }
  .filters-head,.filters:not([open]) { display:none }
  .filters[open] {
    position:fixed; inset:auto 0 0; margin:0; width:100%; max-width:none;
    height:min(89dvh,780px); display:flex; flex-direction:column; border-radius:20px 20px 0 0;
  }
  .filters::backdrop { background:#09161175 }
  :global(html:has(#catalog-filters[open])) { overflow:hidden }
  .filters-mobile-head { display:flex; justify-content:space-between; padding:10px 16px }
  .filter-scroll { min-height:0; max-height:none; flex:1 }
  .filter-scroll button { min-height:42px }
  .filters-actions { padding-bottom:calc(12px + var(--tg-bottom,env(safe-area-inset-bottom,0px))) }
  .filters :deep(.calendar-popover) { inset:0; transform:none; max-height:100dvh; width:100% }
  .mobile-filter-trigger { display:inline-flex; padding:0 10px }
  .mobile-filter-trigger span { color:var(--green) }
  .toolbar { gap:9px 5px }
  .toolbar :deep(.sort-select__trigger) { font-size:12px; padding-inline:9px; gap:4px; min-height:44px }
  .chips { order:3; width:100%; flex-wrap:nowrap; overflow:auto; scrollbar-width:none }
  .chips button { flex:none; padding:0 9px }
  .chips button:focus-visible { outline-offset:-3px }
}
@media (prefers-reduced-motion:no-preference) {
  .filters[open] { animation:sheet var(--journey-reveal) var(--journey-settle) }
  .filters[open]::backdrop { animation:shade .22s ease }
  @keyframes sheet { from { transform:translateY(40px); opacity:.2 } }
  @keyframes shade { from { opacity:0 } }
  .chips button:active,.filter-block button:active { transform:scale(.97) }
}
</style>
