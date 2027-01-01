<template>
  <section class="catch" aria-labelledby="smart-title">
    <div class="top">
      <div>
        <h2 id="smart-title">Поймать тур</h2>
        <p>Задайте условия поездки. Подходящие туры появятся здесь.</p>
      </div>
      <button class="create" @click="open" :disabled="busy || items.length>=5">Создать подписку</button>
    </div>
    <p v-if="enabled===false" class="info">Фоновый поиск выключен. Условия можно сохранить заранее.</p>
    <p v-if="items.length>=5">Сохранено 5 из 5 подписок. Чтобы добавить новую, удалите одну из прежних.</p>
    <p role="status" v-if="notice">{{ notice }}</p>
    <p role="alert" v-if="error">{{ error }} <button @click="load">Обновить</button></p>
    <article v-for="item in items" :key="item.id">
      <div class="top">
        <h3>{{ item.criteria.countries.join(' · ') }}</h3>
        <strong>до {{ money(item.criteria.budget,'RUB') }}</strong>
      </div>
      <p>{{ item.criteria.departure }} · {{ day(item.criteria.from) }} — {{ day(item.criteria.to) }}</p>
      <p>{{ item.criteria.adults }} взр. · {{ item.criteria.min }}–{{ item.criteria.max }} ноч. · от {{ item.criteria.stars }}★ · {{ item.criteria.allInclusive ? 'Всё включено' : 'Любое питание' }}</p>
      <small v-if="item.expired">Даты вылета прошли</small>
      <template v-else>
        <small v-for="job in item.jobs" :key="job.country">{{ job.country }} · {{ job.checked ? timestamp(job.checked)+' · '+states[job.result] : enabled ? 'В очереди' : 'На паузе' }}</small>
      </template>
      <div v-for="hit in item.hits" :key="hit.id" class="hit">
        <div>
          <b v-if="hit.unread" class="fresh">Новое</b>
          <strong>{{ hit.offer.hotel }} {{ hit.offer.stars }}★</strong>
          <p>{{ hit.offer.country }} · {{ hit.offer.city }} · {{ day(hit.offer.date) }} · {{ hit.offer.nights }} ноч. · {{ hit.offer.meal }}</p>
          <small>{{ hit.offer.room }} · Найдено {{ timestamp(hit.found_at) }}</small>
        </div>
        <div><strong>{{ money(hit.offer.amount,'RUB') }}</strong>
          <small v-if="hit.offer.drop">На {{ hit.offer.drop.toLocaleString('ru-RU') }}% ниже прошлой цены</small>
          <small v-if="hit.offer.low">Минимум за период наблюдений (до 30 дней)</small>
          <NuxtLink v-if="hit.offer.offerId" :to="{path:toTravel('/tours/'+hit.offer.offerId),query:{radar:hit.id}}">Открыть тур →</NuxtLink>
          <NuxtLink v-else :to="searchLink(item.criteria,hit.offer)">Повторить поиск →</NuxtLink>
        </div>
      </div>
      <p v-if="item.hits.length">Цена при поиске за всех. Проверьте стоимость и наличие перед поездкой.</p>
      <SmartChannels :id="item.id" />
      <div class="actions">
        <button v-if="item.hits.some(h=>h.unread)" :disabled="busy" @click="change(item.id,false)">Отметить прочитанным</button>
        <button :disabled="busy" @click="change(item.id,true)">Удалить подписку</button>
      </div>
    </article>
    <dialog ref="panel" @cancel="busy && $event.preventDefault()" aria-labelledby="create-title">
      <header><h2 id="create-title">Поймать тур</h2><button aria-label="Закрыть" :disabled="busy" @click="panel?.close()">×</button></header>
      <form @submit.prevent="submit">
        <fieldset :disabled="busy">
          <label class="wide">Вылет из
            <select v-model="draft.departure"><option>Москва</option><option>Санкт-Петербург</option></select>
          </label>
          <div class="wide">
            <label>Куда · до трёх стран
              <select aria-label="Добавить страну" @change="add" :disabled="draft.countries.length===3">
                <option value="">{{ loading ? 'Загрузка…' : 'Выберите страну' }}</option>
                <option v-for="c in countries" :key="c.id" :disabled="draft.countries.includes(c.name)">{{ c.name }}</option>
              </select>
            </label>
            <button type="button" v-if="countryError" @click="loadCountries">Загрузить страны ещё раз</button>
            <button type="button" class="chip" v-for="(c,i) in draft.countries" :key="c" @click="draft.countries.splice(i,1)">{{ c }} ×</button>
          </div>
          <label>Вылет с<input name="from" type="date" v-model="draft.from" required :min="tomorrow" :max="last"></label>
          <label>Вылет по<input name="to" type="date" v-model="draft.to" required :min="draft.from||tomorrow" :max="end"></label>
          <small class="wide">Период вылета до 31 дня включительно</small>
          <label>Ночей от<input type="number" v-model.number="draft.min" min="1" max="30" required></label>
          <label>Ночей до<input type="number" v-model.number="draft.max" :min="draft.min" max="30" required></label>
          <label>Взрослых<select v-model="draft.adults"><option v-for="n in 6" :key="n" :value="n">{{n}}</option></select></label>
          <label>Отель<select v-model="draft.stars"><option v-for="n in 5" :key="n" :value="n">от {{n}}★</option></select></label>
          <label class="wide">Бюджет на всех, ₽<input type="number" v-model.number="draft.budget" min="1" max="500000" required></label>
          <label class="wide meal"><input type="checkbox" v-model="draft.allInclusive">Только «Всё включено» и «Ультра»</label>
          <small class="wide">Пока ищем туры без детей с полной ценой в рублях. После сохранения можно настроить уведомления.</small>
          <p class="wide" role="alert" v-if="problem">{{ problem }}</p>
          <button type="submit" class="wide create" :disabled="!draft.countries.length">{{ busy ? 'Сохраняем…' : 'Сохранить подписку' }}</button>
        </fieldset>
      </form>
    </dialog>
  </section>
</template>
<script setup lang="ts">
import SmartChannels from "./SmartChannels.vue"
import { useApi } from '../../../composables/useApi'
import { useCountries } from '../../../composables/useCountries'
import { useTravelNavigation } from '../../../composables/useTravelNavigation'
import { day, timestamp, money } from '../model/radar'
const api=useApi()
const {toTravel}=useTravelNavigation()
const {countries,loading,error:countryError,load:loadCountries}=useCountries()
const states:Record<string,string>={found:'Есть совпадения',empty:'Совпадений нет',error:'Ошибка поиска',partial:'Неполный ответ'}
const date=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10)
const tomorrow=date(1),last=date(366)
const draft=reactive({countries:[] as string[],departure:'Москва',from:'',to:'',adults:2,min:7,max:12,stars:4,budget:120000,allInclusive:false})
const end=computed(()=>draft.from ? [last,new Date(Date.parse(draft.from)+30*86400000).toISOString().slice(0,10)].sort()[0] : last)
type Offer={offerId?:string;country:string;city:string;hotel:string;date:string;stars:number;nights:number;meal:string;room:string;amount:number;drop?:number;low?:boolean}
type Item={id:string;criteria:typeof draft;expired:boolean;jobs:{country:string;checked:string;result:string}[]
  hits:{id:string;offer:Offer;found_at:string;unread:boolean}[]}
const items=ref<Item[]>([])
const enabled=ref<boolean>()
const panel=ref<HTMLDialogElement>()
const busy=ref(false),notice=ref(''),error=ref(''),problem=ref('')
const endpoint='/api/me/smart-searches'
const emit=defineEmits(['changed'])
function searchLink(c:typeof draft,o:Offer) {
  const country=countries.value.find(x=>x.name===o.country)
  return {path:toTravel('/tours'),query:{countryIds:country?.id,destination:country?undefined:o.country,departure:c.departure,
    guests:c.adults,dateFrom:o.date,dateTo:o.date,priceTo:c.budget,stars:o.stars,meal:c.allInclusive?'AI,UAI':undefined}}
}
function open(){
  problem.value=''
  panel.value?.showModal()
  void loadCountries()
}
function add(event:Event){
  const target=event.target as HTMLSelectElement
  if(target.value && !draft.countries.includes(target.value) && draft.countries.length<3) draft.countries.push(target.value)
  target.value=''
}
async function load(){
  error.value=''
  try {
    const data=await api<{items:Item[];enabled:boolean}>(endpoint)
    items.value=data.items
    enabled.value=data.enabled
    if(items.value.some(i=>i.hits.some(h=>!h.offer.offerId))) void loadCountries()
  } catch {error.value='Не удалось загрузить подписки.'}
}
onMounted(load)
async function submit(){
  if(busy.value) return
  busy.value=true
  problem.value=''
  try {
    const result=await api<{created:boolean}>(endpoint,{method:'POST',body:{...draft}})
    panel.value?.close()
    notice.value=result.created?'Подписка сохранена.':'Такая подписка уже есть.'
    await load()
  } catch(e:any){
    problem.value=e?.response?.status===409?'Можно сохранить до пяти подписок.':'Не удалось сохранить. Проверьте даты и параметры поездки.'
  } finally {busy.value=false}
}
async function change(id:string,remove:boolean){
  if(busy.value || (remove && !window.confirm('Удалить подписку и найденные для неё туры?'))) return
  busy.value=true
  notice.value=''
  try {
    await api(endpoint+'/'+id,{method:remove?'DELETE':'POST'})
    await load()
    emit('changed')
  } catch {error.value='Изменения не сохранены.'}
  finally {busy.value=false}
}
</script>
<style scoped>
.catch {background:white;border:1px solid #dfe7df;border-radius:16px;padding:22px;margin:20px 0;color:#183125;font-size:15px;line-height:1.45;overflow-wrap:anywhere}
.top,header,.actions {display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
h2,h3,p {margin:0}
h2 {font-size:23px;letter-spacing:-.04em}
h3 {font-size:18px}
p,small {display:block;color:#4f6257;margin-top:5px}
button,input,select {font:inherit;color:inherit;min-height:44px;background:white;border:1px solid #cdd9ce;border-radius:10px;padding:10px;box-sizing:border-box}
button {cursor:pointer;font-weight:600;transition:background .15s}
button:hover {background:#f4f8ed}
button:disabled {opacity:.55;cursor:default}
.create {background:#d7f694;border-color:#c3e883;padding-inline:16px}
.create:hover {background:#c9ee7e}
.chip {margin:6px 6px 0 0;background:#f0f8dc}
.info {margin-top:16px;font-size:14px}
article {border-top:1px solid #e1e9e4;padding-top:18px;margin-top:18px}
.hit {display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;background:#f5f8f2;padding:14px;border-radius:12px;margin:12px 0}
.hit a {display:block;margin-top:6px;text-decoration:underline;color:inherit}
.fresh {display:inline-block;margin-right:8px;color:#22663a;font-size:13px}
.actions {margin-top:12px}
.actions button {font-size:14px}
dialog {width:min(496px,100%);max-width:100%;margin:auto;border:0;padding:0 22px 22px;border-radius:18px;color:inherit;max-height:92dvh;box-sizing:border-box;overscroll-behavior:contain}
dialog::backdrop {background:#10241570}
header {position:sticky;top:0;background:white;z-index:1;padding:12px 0}
header button {padding:0;width:44px;font-size:24px}
fieldset {border:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));min-width:0;margin:0;padding:0;gap:12px}
label {display:grid;gap:4px;min-width:0;font-size:14px}
input,select {width:100%;min-width:0;font-size:16px}
.wide {grid-column:1/-1}
.meal {display:flex;align-items:center;gap:8px;min-height:40px}
.meal input {width:18px;min-height:18px;accent-color:#163f25;flex-shrink:0}
[role=alert] {color:#963518}
@media(max-width:600px){
  .catch {padding:15px}
  .create {width:100%}
  dialog {margin:auto 0 0;border-radius:18px 18px 0 0;padding:0 14px calc(14px + env(safe-area-inset-bottom))}
  fieldset {gap:9px}
  input,select {padding:7px}
}
@media(max-width:370px){label:has(input[type=date]) {grid-column:1/-1}}
@media(prefers-reduced-motion:no-preference){dialog[open]{animation:lift .2s ease-out}@keyframes lift{from{transform:translateY(12px);opacity:0}}}
</style>
