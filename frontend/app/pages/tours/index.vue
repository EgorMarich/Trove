<template>
  <div class="tours-page">
    <section class="results-header">
      <div class="trove-container">
        <div class="crumbs"><NuxtLink :to="toTravel('/')">Главная</NuxtLink><ChevronRight :size="14" /><span>Туры</span></div>
        <div class="header-row">
          <div><span class="section-kicker">Результаты поиска</span><h1>{{ title }}</h1><p>{{ loading && !tours.length ? 'Ищем предложения…' : `Найдено: ${total} · источников: ${providers}/${requestedProviders}` }}</p></div>
          <div class="search-header-actions">
            <button type="button" class="change-search" :disabled="savingSearch || savedSignature === signature" @click="saveCurrentSearch">
              <Bookmark :size="17" /> {{ savingSearch ? 'Сохраняем…' : savedSignature === signature ? 'Поиск сохранён' : 'Сохранить поиск' }}
            </button>
            <NuxtLink :to="changeSearchLink" class="change-search"><Search :size="17" /> Изменить поиск</NuxtLink>
          </div>
        </div>
        <p v-if="saveMessage" class="provider-note" role="status">{{ saveMessage }}</p>
      </div>
    </section>

    <section class="trove-container search-summary">
    <div class="summary-item"><MapPin :size="18" /><div><small>Куда</small><strong>{{ selectedCountryNames.length ? selectedCountryNames.join(', ') : applied.destination || (applied.countryIds.length ? 'Выбранные страны' : 'Любое направление') }}</strong></div>
</div>
      <div class="summary-item"><Plane :size="18" /><div><small>Откуда</small><strong>{{ applied.departure }}</strong></div></div>
      <div class="summary-item"><CalendarDays :size="18" /><div><small>Дата</small><strong>{{ dateSummary }}</strong></div></div>
      <div class="summary-item"><Users :size="18" /><div><small>Путешественники</small><strong>{{ applied.guests }} взр.{{ applied.children ? ` · ${applied.children} дет.` : '' }}</strong></div></div>
      <NuxtLink :to="changeSearchLink" class="summary-button">Изменить</NuxtLink>
    </section>

    <div class="mobile-filter-bar trove-container">
      <button class="mobile-filter-trigger" type="button" @click="filtersOpen=true"><SlidersHorizontal :size="17" /> Фильтры <span v-if="activeFilterCount">{{ activeFilterCount }}</span></button>
      <span>{{ total }} вариантов</span>
    </div>

    <div v-if="filtersOpen" class="filter-backdrop" @click="filtersOpen=false"></div>
    <section class="trove-container results-layout">
      <aside class="filters" :class="{ open: filtersOpen }" aria-label="Фильтры поиска">
        <div class="filters-mobile-head"><div><SlidersHorizontal :size="18" /><b>Фильтры</b><span v-if="activeFilterCount">{{ activeFilterCount }}</span></div><button type="button" aria-label="Закрыть фильтры" @click="filtersOpen=false"><X :size="19" /></button></div>

        <div class="filters-head"><div><SlidersHorizontal :size="18" /><b>Настроить поиск</b></div><button type="button" @click="resetFilters">Сбросить всё</button></div>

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
        <div class="filters-actions"><button type="button" class="reset-button" @click="resetFilters">Сбросить</button><button type="button" class="apply-button" @click="applyFilters">Применить фильтры</button></div>
      </aside>

      <div class="results-main">
        <div class="toolbar"><div class="chips"><button v-for="item in chips" :key="item.key" :class="{active: item.active()}" @click="quickFilter(item.key)">{{ item.label }}</button></div>
        <SortSelect v-model="sort" :options="sortOptions" /></div>
        <p v-if="unavailableProviders.length" class="provider-note" role="status">Не все источники ответили: {{ unavailableProviders.join(', ') }}.</p>
        <p v-if="limited && !loading" class="provider-note">Показана доступная выборка поставщиков, а не весь их каталог.</p>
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
import { computed, onMounted, ref, watch } from 'vue'
import { Bookmark, CalendarDays, ChevronRight, MapPin, Plane, Search, SlidersHorizontal, Star, Users, X } from '@lucide/vue'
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
const { tours, total, providers, requestedProviders, providerStatus, limited, loading, error, search, hasMore, loadMore, retry } = useTours()
const auth = useAuth()
const personalization = usePersonalization()
const savingSearch = ref(false)
const saveMessage = ref('')
const savedSignature = ref('')
const filtersOpen = ref(false)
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
const title = computed(() => applied.value.destination ? `Туры в ${applied.value.destination}` : 'Подберём подходящее путешествие')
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
    filtersOpen.value = false
    return
  }
  await router.push({ query: { ...route.query, ...normalized } })
  filtersOpen.value = false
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
  mounted = true
  void loadCountriesList()
  void load()
})
</script>

<style lang="scss">
.tours-page .search-header-actions { display:flex; flex-wrap:wrap; gap:8px; }
.tours-page .search-header-actions button:disabled { opacity:.65; cursor:default; }
.tours-page .provider-note,.tours-page .filter-error { padding: 10px 12px; color: var(--muted); background: var(--paper); border: 1px solid var(--line); border-radius: 9px; font-size: 13px; }
.tours-page .filter-error { color: var(--danger); margin: 0 12px 8px; }
.tours-page{min-height:100vh;background:var(--canvas)}.results-header{padding:30px 0 24px;background:var(--paper);border-bottom:1px solid var(--line)}.crumbs{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:12px}.crumbs a{color:var(--muted)!important;text-decoration:none!important}.header-row{display:flex;align-items:end;justify-content:space-between;gap:30px;margin-top:18px}.header-row h1{margin:7px 0 5px;font-family:var(--font-display);font-size:clamp(38px,4.5vw,58px);line-height:1;font-weight:800;letter-spacing:-.055em}.header-row p{margin:0;color:var(--muted);font-size:13px}.change-search{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border:1px solid var(--line-strong);border-radius:11px;background:var(--paper);color:var(--ink)!important;text-decoration:none!important;font-size:12px;font-weight:800}.search-summary{display:grid;grid-template-columns:1.2fr 1fr 1fr 1.2fr auto;align-items:stretch;margin-top:18px;background:var(--paper);border:1px solid var(--line-strong);border-radius:16px;box-shadow:var(--shadow-sm);overflow:hidden}.summary-item{display:flex;align-items:center;gap:10px;padding:15px 17px;border-right:1px solid var(--line)}.summary-item>svg{color:var(--green);flex:0 0 auto}.summary-item small,.summary-item strong{display:block}.summary-item small{color:var(--muted);font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.06em}.summary-item strong{margin-top:3px;overflow:hidden;font-size:13px;white-space:nowrap;text-overflow:ellipsis}.summary-button{display:grid;place-items:center;padding:0 20px;background:var(--ink);color:#fff!important;text-decoration:none!important;font-size:12px;font-weight:800}.mobile-filter-bar{display:none}.results-layout{display:grid;grid-template-columns:290px minmax(0,1fr);gap:24px;padding-top:22px;padding-bottom:60px}.filters{position:sticky;top:86px;height:max-content;background:var(--paper);border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-xs);overflow:hidden}.filters-head{display:flex;align-items:center;justify-content:space-between;padding:16px;border-bottom:1px solid var(--line)}.filters-head>div{display:flex;align-items:center;gap:8px}.filters-head button{border:0;background:transparent;color:var(--brand-dark);font-size:10px;font-weight:800;cursor:pointer}.filters-mobile-head{display:none}.filter-scroll{max-height:calc(100vh - 180px);overflow:auto}.filter-block{padding:18px 16px;border-bottom:1px solid var(--line)}.filter-block:last-child{border-bottom:0}.filter-block>.checkbox{display:flex;margin-top:11px}.filter-title{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px}.filter-title label{font-size:12px;font-weight:900}.filter-title span{color:var(--muted);font-size:10px;font-weight:700}.range-wrap{position:relative;height:34px;margin:2px 4px}.range-track,.range-fill{position:absolute;top:15px;height:4px;border-radius:99px}.range-track{left:0;right:0;background:var(--line)}.range-fill{left:var(--from);right:calc(100% - var(--to));background:var(--brand)}.range-input{position:absolute;inset:0;width:100%;height:34px;margin:0;background:transparent;pointer-events:none;appearance:none;-webkit-appearance:none}.range-input::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:20px;height:20px;border:4px solid var(--paper);border-radius:50%;background:var(--brand);box-shadow:0 0 0 1px var(--brand),0 3px 8px rgba(16,32,25,.16);pointer-events:auto;cursor:grab}.range-input::-moz-range-thumb{width:13px;height:13px;border:4px solid var(--paper);border-radius:50%;background:var(--brand);box-shadow:0 0 0 1px var(--brand),0 3px 8px rgba(16,32,25,.16);pointer-events:auto;cursor:grab}.range-input:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px rgba(242,100,74,.18)}.price-inputs{display:grid;grid-template-columns:1fr 12px 1fr;align-items:end;gap:6px;margin-top:6px}.price-inputs label span{display:block;margin-bottom:4px;color:var(--muted);font-size:9px;font-weight:800}.price-inputs input{width:100%;height:37px;padding:0 9px;border:1px solid var(--line);border-radius:9px;background:var(--surface);font-size:12px;font-weight:700;outline:0}.price-inputs input:focus{border-color:var(--brand);background:var(--paper)}.dash{padding-bottom:9px;color:var(--muted);text-align:center}.star-options,.rating-options,.duration-options,.flexible-options{display:flex;flex-wrap:wrap;gap:6px}.star-options button,.rating-options button,.duration-options button,.flexible-options button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:34px;padding:0 9px;border:1px solid var(--line);border-radius:9px;background:var(--paper);color:var(--ink-2);font-size:11px;font-weight:800;cursor:pointer}.star-options button.active,.rating-options button.active,.duration-options button.active,.flexible-options button.active{border-color:var(--brand);background:var(--brand-soft);color:var(--brand-dark)}.star-options button svg,.rating-options button svg{color:var(--yellow)}.search-filter-input{display:flex;align-items:center;gap:7px;height:36px;margin-bottom:9px;padding:0 9px;border:1px solid var(--line);border-radius:9px;background:var(--surface);color:var(--muted)}.search-filter-input input{width:100%;border:0;outline:0;background:transparent;font-size:11px}.amenity-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}.amenity-grid button{display:flex;align-items:center;gap:7px;min-height:42px;padding:7px 8px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink-2);text-align:left;font-size:10px;font-weight:700;cursor:pointer}.amenity-grid button.active{border-color:var(--brand);background:var(--brand-soft);color:var(--brand-dark)}.filters-actions{display:flex;gap:7px;padding:12px;border-top:1px solid var(--line);background:color-mix(in srgb,var(--paper) 96%,var(--surface))}.reset-button{min-height:42px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--ink-2);font-size:11px;font-weight:800;cursor:pointer}.apply-button{flex:1;min-height:42px;border:0;border-radius:10px;background:var(--brand);color:#fff;font-size:11px;font-weight:900;cursor:pointer}.toolbar{display:flex;align-items:center;justify-content:space-between;gap:15px;margin-bottom:15px}.chips{display:flex;flex-wrap:wrap;gap:7px}.chips button{min-height:34px;padding:0 11px;border:1px solid var(--line);border-radius:999px;background:var(--paper);color:var(--ink-2);font-size:11px;font-weight:800;cursor:pointer}.chips button.active{border-color:var(--brand);background:var(--brand-soft);color:var(--brand-dark)}.sort{display:flex;align-items:center;gap:8px;white-space:nowrap}.sort span{color:var(--muted);font-size:14px;font-weight:700}.sort select{height:36px;padding:0 30px 0 10px;border:1px solid var(--line);border-radius:9px;background:var(--paper);color:var(--ink);font-size:11px;font-weight:800}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.skeleton{overflow:hidden;background:var(--paper);border:1px solid var(--line);border-radius:16px}.skeleton-image{height:220px;background:linear-gradient(90deg,var(--surface) 25%,var(--surface-2) 50%,var(--surface) 75%);background-size:200% 100%;animation:skeleton 1.3s infinite}.skeleton-body{display:grid;gap:9px;padding:16px}.skeleton-body i,.skeleton-body b,.skeleton-body span{display:block;border-radius:5px;background:var(--surface);height:10px}.skeleton-body i{width:35%}.skeleton-body b{width:78%;height:17px}.skeleton-body span{width:55%}.skeleton-body span:last-child{width:40%}@keyframes skeleton{to{background-position:-200% 0}}.state{display:grid;place-items:center;min-height:430px;padding:50px;text-align:center;background:var(--paper);border:1px solid var(--line);border-radius:18px}.state-icon{display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:var(--surface);font-weight:900}.state h2{margin:14px 0 5px;font-family:var(--font-display);font-size:25px}.state p{max-width:450px;margin:0 0 18px;color:var(--muted);font-size:13px}.result-note{display:flex;justify-content:space-between;gap:12px;margin-top:15px;padding:13px 2px;color:var(--muted);font-size:10px}.result-note span{display:flex;align-items:center;gap:6px}.result-note svg{color:var(--green)}
@media(max-width:1050px){.results-layout{grid-template-columns:260px 1fr}.grid{grid-template-columns:1fr 1fr}.search-summary{grid-template-columns:1fr 1fr}.summary-button{min-height:52px}.summary-item:nth-child(2){border-right:0}.summary-item:nth-child(3),.summary-item:nth-child(4){border-top:1px solid var(--line)}}
@media(max-width:760px){.header-row{display:block}.change-search{margin-top:15px}.search-summary{grid-template-columns:1fr 1fr}.results-layout{display:block;padding-top:12px}.mobile-filter-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:14px}.mobile-filter-bar>span{color:var(--muted);font-size:11px}.mobile-filter-trigger{display:inline-flex;align-items:center;gap:7px;min-height:42px;padding:0 13px;border:1px solid var(--line-strong);border-radius:11px;background:var(--paper);color:var(--ink);font-size:12px;font-weight:800}.mobile-filter-trigger span{display:grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:var(--brand);color:#fff;font-size:10px}.filter-backdrop{position:fixed;inset:0;z-index:140;background:rgba(8,18,13,.35);backdrop-filter:blur(2px)}.filters{position:fixed;z-index:150;left:0;right:0;bottom:0;top:auto;width:100%;height:min(88dvh,760px);border:0;border-radius:22px 22px 0 0;box-shadow:0 -20px 50px rgba(16,32,25,.18);transform:translateY(105%);transition:transform .3s var(--ease);display:flex;flex-direction:column}.filters.open{transform:translateY(0)}.filters-mobile-head{display:flex;align-items:center;justify-content:space-between;padding:15px 16px;border-bottom:1px solid var(--line)}.filters-mobile-head>div{display:flex;align-items:center;gap:8px}.filters-mobile-head span{display:grid;place-items:center;min-width:20px;height:20px;border-radius:999px;background:var(--brand-soft);color:var(--brand-dark);font-size:10px;font-weight:900}.filters-mobile-head button{display:grid;place-items:center;width:34px;height:34px;border:0;border-radius:9px;background:var(--surface);color:var(--ink)}.filters-head{display:none}.filter-scroll{max-height:none;flex:1;overflow:auto}.filters-actions{margin-top:auto}.toolbar{display:block}.sort {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;

  > span {
    font-size: 13px;
    font-weight: 700;
    color: var(--muted);
    white-space: nowrap;
  }

  select {
    appearance: none;
    -webkit-appearance: none;
    min-height: 42px;
    padding: 0 38px 0 14px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: border-color .18s var(--ease), background .18s var(--ease), box-shadow .18s var(--ease);

    /* стрелка */
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%237c8a83' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>");
    background-repeat: no-repeat;
    background-position: right 12px center;
    background-size: 16px 16px;

    &:hover {
      border-color: color-mix(in srgb, var(--brand) 40%, var(--line));
      background-color: var(--surface);
    }

    &:focus-visible {
      outline: none;
      border-color: var(--brand);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 22%, transparent);
    }

    option {
      font-size: 14px;
      padding: 8px;
    }
  }
}.grid{grid-template-columns:1fr}.result-note{display:block}.result-note span+span{margin-top:5px}}
@media(max-width:500px){.search-summary{grid-template-columns:1fr}.summary-item{border-right:0!important;border-top:1px solid var(--line)}.summary-item:first-child{border-top:0}.summary-button{min-height:46px}.results-header{padding-top:20px}.header-row h1{font-size:40px}.chips{overflow:auto;flex-wrap:nowrap;padding-bottom:3px}.chips button{flex:0 0 auto}.amenity-grid{grid-template-columns:1fr}.price-inputs{grid-template-columns:1fr 8px 1fr}}
</style>

