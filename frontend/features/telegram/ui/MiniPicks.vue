<template>
  <section class="picks" aria-label="Подборки по сохранённым поискам">
    <header><span>Из сохранённых поисков</span><h2>Для вас</h2></header>
    <p v-if="failed" role="alert">Не удалось загрузить поиски. <button @click="load">Повторить</button></p>
    <p v-else-if="busy">Загружаем поиски…</p>
    <template v-else-if="selected">
      <label>Выберите поиск
        <select v-model="selectedId" :disabled="loading" @change="shown=false">
          <option v-for="item in items" :key="item.id" :value="item.id">{{ item.name }} · {{ item.params.dateFrom || item.params.departure || 'Без дат' }}</option>
        </select>
      </label>
      <p>Из {{ filters.departure }} · Туристов: {{ filters.guests + filters.children }}
        <template v-if="filters.dateFrom"> · {{ filters.dateFrom }}{{ filters.dateTo ? ' — '+filters.dateTo : '' }}</template>
        <template v-if="selected.params.priceTo"> · до {{ filters.priceTo.toLocaleString('ru-RU') }} ₽</template>
      </p>
      <p v-if="outdated">Дата вылета уже прошла. Выберите новые даты в каталоге.</p>
      <button v-else class="primary" :disabled="loading" @click="run">{{ loading ? 'Ищем варианты…' : shown ? 'Обновить подборку' : 'Подобрать туры' }}</button>
      <NuxtLink :to="{path:root+'/tours',query:catalog}">{{ outdated ? 'Изменить даты' : 'Все фильтры и результаты' }} →</NuxtLink>
      <div v-if="shown && !loading" aria-live="polite">
        <p v-if="error">{{ error }}</p>
        <p v-else-if="!picks.length">Подходящих пакетных туров пока нет. Попробуйте другие даты.</p>
        <template v-else>
          <p>До трёх разных отелей из первых результатов поиска. Проверьте стоимость перед бронированием.</p>
          <article v-for="pick in picks" :key="pick.tour.id">
            <strong>{{ pick.reason }}</strong>
            <TourCard compact :tour="pick.tour" />
          </article>
        </template>
      </div>
    </template>
    <template v-else>
      <p>Сохраните поиск в каталоге, чтобы возвращаться к своим датам и бюджету.</p>
      <NuxtLink :to="root+'/tours'">Открыть каталог →</NuxtLink>
    </template>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useApi } from '../../../composables/useApi'
import { useTours } from '../../../composables/useTours'
import type { SavedSearch } from '../../../composables/usePersonalization'
import TourCard from '../../../entities/tours/ui/cards/TourCard.vue'
import { parseCatalogQuery, buildCatalogQuery, catalogSearchParams } from '../../filters/model/catalogQuery'
import { shortlist } from '../model/shortlist'
import { selectionFeedback } from '../model/sdk'
defineProps<{root:string}>()
const api=useApi()
const { tours, loading, error, search }=useTours()
const busy=ref(true), failed=ref(false), shown=ref(false)
const items=ref<SavedSearch[]>([]), selectedId=ref('')
const selected=computed(()=>items.value.find(item=>item.id===selectedId.value))
const filters=computed(()=>parseCatalogQuery(Object.fromEntries(Object.entries(selected.value?.params ?? {}).map(([k,v])=>[k,String(v)]))))
const today=()=>new Date().toISOString().slice(0,10)
const outdated=computed(()=>Boolean(filters.value.dateFrom && filters.value.dateFrom<=today()))
const catalog=computed(()=>buildCatalogQuery(outdated.value ? {...filters.value,dateFrom:'',dateTo:''} : filters.value))
const picks=computed(()=>shortlist(tours.value,today()))
async function load(){
  busy.value=true
  failed.value=false
  try {
    items.value=(await api<{items:SavedSearch[]}>('/api/me/saved-searches')).items
    selectedId.value=items.value[0]?.id || ''
  } catch { failed.value=true }
  finally { busy.value=false }
}
async function run(){
  if (loading.value || outdated.value) return
  selectionFeedback()
  shown.value=true
  await search(catalogSearchParams(filters.value))
}
onMounted(load)
</script>
<style scoped>
.picks{display:grid;min-width:0;gap:12px;padding:20px 16px;background:#f4f7f6;color:#153b2a;border-radius:20px}
h2,p{margin:0}h2{font-size:28px;letter-spacing:-.04em}header span,p,label{font-size:14px;line-height:1.5}
label{display:grid;min-width:0;gap:6px}select,button{padding:12px;border:0;border-radius:12px;font:inherit;max-width:100%;min-width:0;cursor:pointer}
select{background:white;color:inherit;width:100%}.primary{background:#153b2a;color:white;font-weight:700}
button:disabled{opacity:.6}a{color:inherit;font-weight:600;font-size:14px}article{display:grid;gap:8px;margin-top:18px;min-width:0}strong{font-size:14px}
</style>
