<template>
  <section v-if="!preview || items.length" class="deals trove-container" :class="{preview}" aria-labelledby="deal-title">
    <div v-if="preview" class="title">
      <h2 id="deal-title" class="travel-heading">Выгодные туры</h2>
      <NuxtLink class="travel-link" :to="toTravel('/hot')">Вся лента <ArrowRight :size="17" /></NuxtLink>
    </div>
    <template v-else>
      <div class="title">
        <div>
          <h1 id="deal-title">Горящие туры</h1>
          <p>Туры со снижением цены, ближайшие вылеты и совпадения с вашим Радаром.</p>
        </div>
        <TravelSticker name="sunglasses" class="sticker" />
      </div>
      <div class="filters" role="group" aria-label="Отбор туров">
        <button v-for="tab in tabs" :key="tab.key" type="button" :aria-pressed="filter===tab.key"
          @click="choose(tab.key)">{{ tab.label }} <span>{{ counts[tab.key] }}</span></button>
      </div>
      <div class="tools">
        <details>
          <summary>Как мы выбираем туры</summary>
          <p>Сравниваем полные цены за всех туристов для одного предложения с теми же датами, номером и питанием.
            Берём до 100 точек за последние 30 дней. Снижение считаем от предыдущей цены, если она упала на 5% или больше за последние 7 дней.</p>
          <p>Минимум показываем, когда цена менялась и у нас есть данные за три разные даты.
            Ближайшие вылеты — в течение семи дней, начиная с завтрашнего дня. В разделе «Для меня» — туры из Радара и совпадения с вашими подписками.</p>
        </details>
        <button class="reload" type="button" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> {{ loading ? 'Ищем…' : 'Обновить' }}
        </button>
      </div>
    </template>
    <p v-if="!preview && unavailable" role="alert">Не удалось обновить выдачу у поставщика. Попробуйте позже.</p>
    <div v-if="!preview && !selected.length" class="empty" role="status">
      <template v-if="loading">Проверяем предложения…</template>
      <template v-else-if="filter==='mine'">Пока нет совпадений. Добавьте тур в Радар или задайте условия поездки.</template>
      <template v-else-if="!unavailable">Сейчас подходящих туров нет. Попробуйте другой фильтр или посмотрите <NuxtLink :to="travelLink('/tours')">все туры</NuxtLink>.</template>
      <NuxtLink v-else :to="travelLink('/tours')">Перейти к поиску туров</NuxtLink>
    </div>
    <div v-else :key="filter" class="rows" aria-live="polite">
      <NuxtLink v-for="deal in selected" :key="deal.id" :to="offerLink(deal.id)" class="deal">
        <div class="photo">
          <img v-if="deal.image" :src="deal.image" alt="" loading="lazy" @error="deal.image=undefined">
          <Plane v-else :size="26" aria-hidden="true" />
        </div>
        <div class="place">
          <span>{{ [deal.destination,deal.city].filter(Boolean).join(' · ') }}</span>
          <h3>{{ deal.hotel }}</h3>
          <span>{{ deal.departure }} → {{ day(deal.departureDate) }} · {{ deal.duration }} ноч. · {{ deal.meal }}</span>
        </div>
        <div class="why">
          <b v-if="deal.drop">↓ {{ deal.drop.toLocaleString('ru-RU') }}% <s>{{ money(deal.previous) }}</s></b>
          <span v-if="deal.low">Минимум за период</span>
          <span v-if="deal.soon">Вылет в течение недели</span>
          <span v-if="deal.reason">{{ deal.reason==='watch' ? 'В вашем Радаре' : 'По вашей подписке' }}</span>
        </div>
        <div class="cost">
          <strong>{{ money(deal.amount) }}</strong>
          <span>{{ deal.adults }} взр. · цена в {{ time(deal.observedAt) }}</span>
        </div>
        <ArrowRight class="arrow" :size="20" aria-hidden="true" />
      </NuxtLink>
    </div>
    <p v-if="selected.length" class="caption">Цена за всех на момент поиска. Перед бронированием проверьте стоимость и наличие у партнёра.</p>
    <aside v-if="!preview">
      <div><h2>Поймать свой тур</h2>
        <p>Укажите бюджет и даты в Радаре. Там же можно включить уведомления о новых турах в Telegram и по почте.</p></div>
      <NuxtLink :to="toTravel('/account/radar')+'#smart-title'" class="travel-link">Настроить Радар <ArrowRight :size="17" /></NuxtLink>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight, Plane, RefreshCw } from '@lucide/vue'
import { feedFilter } from '../telegram/model/navigation'
import { selectionFeedback } from '../telegram/model/sdk'
import { useApi } from '../../composables/useApi'
import { useAuth } from '../../composables/useAuth'
import { useTravelNavigation } from '../../composables/useTravelNavigation'
import TravelSticker from '../../shared/ui/motion/TravelSticker.vue'

type Deal = {
  id:string; hotel:string; city:string; destination:string; departure:string; departureDate:string
  adults:number; duration:number; meal:string; image?:string; amount:number; observedAt:string
  drop:number; previous?:number; low:boolean; soon:boolean; reason:'watch'|'search'|null
}
const props=defineProps<{preview?:boolean}>()
const tabs=[
  {key:'all',label:'Все'}, {key:'drop',label:'Подешевели'}, {key:'low',label:'Минимум'},
  {key:'soon',label:'Скоро вылет'}, {key:'mine',label:'Для меня'},
] as const
type Filter=typeof tabs[number]['key']
const filter=ref<Filter>(props.preview ? 'all' : feedFilter(useRoute().query.filter))
const api=useApi()
const {user}=useAuth()
const {toTravel,travelLink,inMiniApp}=useTravelNavigation()
function choose(key:Filter) {
  filter.value=key
  if (inMiniApp()) selectionFeedback()
}
function offerLink(id:string) {
  const path=toTravel('/tours/'+id)
  return inMiniApp() ? {path,query:{feed:filter.value}} : path
}
const items=ref<Deal[]>([])
const loading=ref(true)
const unavailable=ref(false)
const filtered=computed(()=>({
  all:items.value,
  drop:items.value.filter(d=>d.drop).sort((a,b)=>b.drop-a.drop),
  low:items.value.filter(d=>d.low),
  soon:items.value.filter(d=>d.soon).sort((a,b)=>a.departureDate.localeCompare(b.departureDate)),
  mine:items.value.filter(d=>d.reason),
}))
const selected=computed(()=>filtered.value[filter.value])
const counts=computed(()=>Object.fromEntries(tabs.map(t=>[t.key,filtered.value[t.key].length])))
const rub=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0})
const money=(n?:number)=>n===undefined ? '' : rub.format(n)
const day=(iso:string)=>new Date(iso).toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'})
const time=(iso:string)=>new Date(iso).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
let request:AbortController|undefined
let timer:ReturnType<typeof setTimeout>|undefined
function expire() {
  const cutoff=Date.now()-15*60000
  items.value=items.value.filter(d=>Date.parse(d.observedAt)>cutoff && d.departureDate>new Date().toISOString().slice(0,10))
  if (items.value.length) {
    const next=Math.min(...items.value.map(d=>Date.parse(d.observedAt)-cutoff))
    timer=setTimeout(expire,Math.min(next+50,60000))
  }
}
async function load() {
  request?.abort()
  const controller=request=new AbortController()
  loading.value=true
  unavailable.value=false
  try {
    const data=await api<{items:Deal[];unavailable:boolean}>('/api/deals',{
      query:props.preview ? {preview:'1'} : {},signal:controller.signal,retry:0,
    })
    if (controller.signal.aborted) return
    clearTimeout(timer)
    items.value=data.items
    expire()
    unavailable.value=data.unavailable
  } catch {
    if (!controller.signal.aborted) unavailable.value=true
  } finally {
    if (!controller.signal.aborted) loading.value=false
  }
}
onMounted(load)
watch(()=>user.value?.id,()=>{ items.value=[]; filter.value='all'; void load() })
onBeforeUnmount(()=>{request?.abort();clearTimeout(timer)})
</script>

<style scoped>
.deals { margin-block:clamp(28px,5vw,68px); color:var(--ink); overflow-wrap:anywhere }
.title,aside,.tools { display:flex; align-items:center; justify-content:space-between; gap:18px }
.title { margin-bottom:22px }
h1,h2,h3,p { margin:0 }
h1,h2,h3 { font-family:var(--font-display); letter-spacing:-.04em; line-height:1.1 }
h1 { font-size:clamp(34px,5vw,62px) }
p { line-height:1.55; max-width:640px; color:var(--muted); font-size:15px; margin-top:10px }
.sticker { width:clamp(86px,12vw,150px); flex:none; margin-right:24px; transform:rotate(9deg) }
.travel-link,.reload { display:inline-flex; align-items:center; gap:8px; flex:none; font-weight:700; font-size:14px; min-height:40px }
.filters { display:flex; gap:7px; flex-wrap:wrap }
button,summary { font:inherit; cursor:pointer; color:inherit }
button { border:0; background:transparent; padding:0 }
.filters button { border-radius:9px; background:var(--surface); padding:10px 14px; min-height:42px; font-size:14px; font-weight:650; border:1px solid var(--line) }
.filters span { margin-left:4px; font-variant-numeric:tabular-nums; opacity:.78 }
.filters [aria-pressed=true] { color:var(--journey-lime); background:var(--journey-forest); border-color:transparent }
.tools { margin:14px 0; align-items:start; font-size:14px }
summary { line-height:40px }
button:disabled { opacity:.65; cursor:wait }
.rows { border-top:1px solid var(--line-strong) }
.deal { color:inherit; text-decoration:none; padding:18px 0; display:grid; grid-template-columns:110px minmax(0,1.6fr) minmax(0,1fr) auto 26px; align-items:center; gap:20px; border-bottom:1px solid var(--line) }
.photo { display:grid; place-items:center; background:var(--surface); height:86px; border-radius:10px; overflow:hidden; color:var(--muted) }
.photo img { width:100%; height:100%; min-height:0; object-fit:cover }
.place,.why,.cost { display:grid; gap:5px }
.place span,.cost span,.caption { color:var(--muted); font-size:13px }
h3 { font-size:clamp(18px,2vw,24px); margin:1px 0 3px }
.why { font-size:13px; font-weight:600 }
.why b { font-size:15px; color:var(--journey-forest); background:#e4f6cd; width:fit-content; padding:4px 7px; border-radius:5px }
.why s { font-size:12px; font-weight:500; margin-left:4px }
.cost { text-align:right; font-variant-numeric:tabular-nums }
.cost strong { font-size:clamp(20px,2.1vw,28px); letter-spacing:-.045em }
aside { padding:26px 0; border-top:1px solid var(--line); margin-top:34px }
.empty { padding:32px 0; border-top:1px solid var(--line); line-height:1.6 }
:where(button,summary,a):focus-visible { outline:3px solid var(--brand); outline-offset:3px }
@media(max-width:850px) {
  .deal { grid-template-columns:92px 1fr auto; gap:12px }
  .why { grid-column:2; grid-row:2 }
  .arrow { display:none }
  .cost { grid-column:3; grid-row:1/3 }
}
@media(max-width:640px) {
  .title { gap:8px; position:relative }
  h1 { width:calc(100% - 78px); font-size:32px }
  .sticker { position:absolute; right:10px; top:-15px; width:60px; margin-right:0 }
  p,.filters button,.tools,.travel-link,.reload { font-size:13px }
  .filters button { padding:9px 10px }
  .deal { grid-template-columns:1fr 1fr; gap:12px 8px; padding:18px 0 }
  .photo { grid-column:1; grid-row:1; width:70px; height:76px; align-self:start }
  .place { grid-column:1/3; grid-row:1; padding-left:82px }
  .why,.cost { grid-row:2; align-self:center }
  .why { grid-column:1; font-size:12px }
  .cost { grid-column:2 }
  .place span,.cost span,.caption { font-size:12px }
  .why b { font-size:13px }
  .why s { display:block; margin:2px 0 0 }
  aside { display:block }
  aside a { margin-top:10px }
  .tools { gap:8px }
  summary { line-height:1.4; padding-block:11px }
}
@media(prefers-reduced-motion:no-preference) {
  .deal img,.arrow,button { transition:transform .23s ease,background .2s ease }
  .deal:hover img { transform:scale(1.055) }
  .deal:hover .arrow { transform:translateX(5px) }
  button:active { transform:scale(.97) }
  .rows { animation:show .23s ease-out }
  @keyframes show { from { opacity:.4; transform:translateY(5px) } }
}
</style>
