<template>
  <section class="crm">
    <div class="tools">
      <select aria-label="Статус заявки" v-model="filter" :disabled="loading" @change="load()">
        <option v-for="(label,key) in labels" :key="key" :value="key">{{ label }}</option>
      </select>
      <label class="mine"><input type="checkbox" v-model="mine" :disabled="loading" @change="load()"> Мои заявки</label>
      <button :disabled="loading" @click="load()">Обновить</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="loading" role="status">Загружаем заявки…</p>
    <p v-else-if="notice" role="status">{{ notice }}</p>
    <p v-if="!items.length && !loading && !error">Заявок с такими условиями пока нет.</p>
    <div class="list">
      <button class="row" v-for="row in items" :key="row.id" @click="open(row)">
        <span><b>№{{ row.id }}</b><small>{{ date(row.created_at) }}</small></span>
        <span>{{ row.customer_name }}<small>{{ row.snapshot.hotel || row.snapshot.title }} · {{ row.snapshot.destination }}</small></span>
        <span>{{ row.owner_name || 'Без ответственного' }}<small>{{ row.agency }}</small></span>
        <b>{{ labels[row.outcome || row.state] }} →</b>
      </button>
    </div>
    <button v-if="more" :disabled="loading" @click="load(true)">Показать ещё</button>
    <dialog ref="panel" aria-labelledby="case-title" @cancel="saving && $event.preventDefault()">
      <template v-if="current">
        <header><h2 id="case-title">Заявка №{{ current.id }}</h2>
          <button type="button" aria-label="Закрыть" :disabled="saving" @click="panel?.close()">×</button>
        </header>
        <b>{{ current.customer_name }} · {{ current.channel==='telegram' ? '@' : '' }}{{ current.contact }}</b>
        <p v-if="current.note">{{ current.note }}</p>
        <div class="trip">
          <NuxtLink :to="'/tours/'+encodeURIComponent(current.offer_id)">{{ trip.hotel || trip.title }} · {{ trip.destination }} ↗</NuxtLink>
          <p>{{ [trip.departure,trip.departureDate,trip.duration && trip.duration+' ноч.',trip.meal,trip.operator].filter(Boolean).join(' · ') }}</p>
          Взрослых — {{ trip.adults ?? '—' }}, детей — {{ trip.children ?? '—' }}. В поиске — {{ money(trip.price,trip.currency) }}
        </div>
        <form v-if="current.state!=='closed'" @submit.prevent="save">
          <fieldset :disabled="saving">
            <label>Ответственный
              <select v-model="draft.owner" required>
                <option v-for="person in staff" :value="person.id" :key="person.id">{{ person.name }}{{ person.id===me ? ' (вы)' : '' }}</option>
              </select>
            </label>
            <label>Агентство<input v-model.trim="draft.agency" maxlength="120" placeholder="Если выбрано" list="agencies"></label>
            <datalist id="agencies"><option v-for="agency in agencies" :key="agency" :value="agency"/></datalist>
            <label class="wide">Комментарий для команды
              <textarea v-model.trim="draft.note" maxlength="1000" rows="2" placeholder="Что обсудили, когда связаться снова"/>
            </label>
            <template v-if="current.state==='working'">
              <label class="wide">Результат
                <select v-model="draft.outcome" name="outcome">
                  <option :value="null">Продолжить работу</option>
                  <option value="sold">Закрыть с продажей</option>
                  <option value="lost">Закрыть без продажи</option>
                </select>
              </label>
              <label class="wide" v-if="draft.outcome==='lost'">Причина отказа<input v-model.trim="draft.reason" required maxlength="300"></label>
              <template v-if="draft.outcome==='sold'">
                <label>Стоимость продажи<input v-model="draft.sale" required inputmode="decimal" placeholder="0,00"></label>
                <label>Комиссия Trove<input v-model="draft.commission" required inputmode="decimal" placeholder="0,00"></label>
                <label>Валюта<select v-model="draft.currency"><option>RUB</option><option>EUR</option><option>USD</option></select></label>
              </template>
            </template>
            <small class="wide" v-if="draft.outcome">После закрытия заявка останется в архиве без возможности редактирования.</small>
            <p class="wide" v-if="problem" role="alert">{{ problem }}</p>
            <button type="submit" class="wide primary" :disabled="!changed">
              {{ saving ? 'Сохраняем…' : current.state==='new' ? 'Взять в работу' : draft.outcome ? 'Закрыть заявку' : 'Сохранить' }}
            </button>
          </fieldset>
        </form>
        <p v-else>{{ labels[current.outcome || 'closed'] }} · {{ current.owner_name }} {{ current.agency }}<br>
          <template v-if="current.outcome==='sold'">Продажа {{ money(current.sale,current.currency) }} · комиссия {{ money(current.commission,current.currency) }}</template>
          {{ current.reason }}
        </p>
        <h3>История</h3>
        <p v-if="historyError" role="alert">Не удалось загрузить историю. Откройте заявку повторно.</p>
        <article v-for="event in history" :key="event.revision">
          <small>{{ date(event.created_at) }} · {{ event.actor_name }}</small>
          <b v-if="event.changes.state">{{ labels[event.changes.state] }}</b>
          <div v-if="event.changes.owner">Ответственный — {{ event.changes.owner }}</div>
          <div v-if="'agency' in event.changes">Агентство — {{ event.changes.agency || 'не выбрано' }}</div>
          <p v-if="event.changes.note">{{ event.changes.note }}</p>
        </article>
        <article><small>{{ date(current.created_at) }}</small>Заявка получена</article>
      </template>
    </dialog>
  </section>
</template>
<script setup lang="ts">
import type { Tour } from '../../../types/tours'
const labels:Record<string,string> = {open:'Все открытые',new:'Новые',working:'В работе',closed:'Архив',sold:'С продажей',lost:'Без продажи'}
type Item = {
  id:string; revision:number; offer_id:string; snapshot:Partial<Tour>; customer_name:string; contact:string
  channel:string; note:string; state:string; created_at:string; owner_id:string|null; owner_name:string|null
  agency:string|null; outcome:string|null; reason:string|null; currency:string; sale:string; commission:string
}
type Entry = {revision:number; actor_name:string; created_at:string; changes:Record<string,string>}
type Queue = {items:Item[]; more:boolean; me:string; staff:{id:string;name:string}[]}
const api=useApi()
const endpoint='/api/admin/commerce/inquiries'
const date=(v:string)=>new Date(v).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})
const money=(value?:string|number,currency?:string)=>value==null?'—':Number(value).toLocaleString('ru-RU')+' '+(currency||'')
const items=ref<Item[]>([])
const me=ref('')
const staff=ref<Queue['staff']>([])
const agencies=computed(()=>[...new Set(items.value.flatMap(i=>i.agency?[i.agency]:[]))])
const current=ref<Item>()
const trip=computed<Partial<Tour>>(()=>current.value?.snapshot||{})
const filter=ref('open'), mine=ref(false), loading=ref(false), more=ref(false)
const panel=ref<HTMLDialogElement>()
const error=ref(''), notice=ref(''), problem=ref(''), saving=ref(false)
const history=ref<Entry[]>([]), historyError=ref(false)
const draft=reactive({owner:'', agency:'', note:'', outcome:null as string|null, reason:'', sale:'', commission:'', currency:'RUB'})
const changed=computed(()=>current.value?.state==='new'||draft.note||draft.outcome||draft.owner!==current.value?.owner_id||draft.agency!==(current.value?.agency||''))
onMounted(()=>load())
async function load(append=false) {
  loading.value=true
  error.value=notice.value=''
  if (!append) { items.value=[]; more.value=false }
  try {
    const data=await api<Queue>(endpoint,{query:{filter:filter.value,mine:mine.value?'1':'0',before:items.value.at(-1)?.id}})
    items.value.push(...data.items)
    more.value=data.more
    staff.value=data.staff
    me.value=data.me
  } catch { error.value='Не удалось загрузить заявки. Проверьте права доступа и повторите попытку.' }
  finally {loading.value=false}
}
async function open(item:Item) {
  current.value=item
  problem.value=''
  Object.assign(draft,{owner:staff.value.some(p=>p.id===item.owner_id)?item.owner_id:me.value, agency:item.agency||'',
    note:'',outcome:null,reason:'',sale:'',commission:'',currency:item.snapshot.currency||'RUB'})
  history.value=[]
  historyError.value=false
  await nextTick()
  panel.value?.showModal()
  panel.value?.scrollTo(0,0)
  try {
    const data=await api<{items:Entry[]}>(endpoint+'/'+item.id+'/history')
    if(current.value===item) history.value=data.items
  } catch { if(current.value===item) historyError.value=true }
}
async function save() {
  const item=current.value
  if(!item||saving.value||!changed.value) return
  const sale=draft.sale.replace(',','.'), commission=draft.commission.replace(',','.')
  const decimal=/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/
  if(draft.outcome==='sold' && (!decimal.test(sale)||!decimal.test(commission)||Number(sale)<=0||Number(commission)>Number(sale))) {
    problem.value='Проверьте суммы. Комиссия не может превышать стоимость продажи.'
    return
  }
  if(draft.outcome==='lost'&&!draft.reason) { problem.value='Укажите причину отказа.'; return }
  saving.value=true
  problem.value=''
  try {
    await api(endpoint+'/'+item.id,{method:'POST',body:{...draft,sale,commission,revision:item.revision}})
    panel.value?.close()
    await load()
    notice.value='Заявка №'+item.id+(draft.outcome?' перенесена в архив.':' сохранена.')
  } catch (e:any) {
    problem.value=e?.response?.status===409?'Заявка изменилась. Скопируйте комментарий и обновите список.':'Не удалось сохранить изменения. Проверьте поля и повторите попытку.'
  } finally { saving.value=false }
}
</script>
<style scoped>
.crm {color:#192c24;font-size:15px;line-height:1.45;overflow-wrap:anywhere}
.tools,.mine,header {display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.tools {margin-bottom:20px}
.tools button {margin-left:auto}
button,select,input,textarea {box-sizing:border-box;font:inherit;color:inherit;min-width:0;background:white;border:1px solid #cdd7d2;border-radius:9px;padding:10px 12px}
button,select {cursor:pointer;min-height:44px}
button:disabled {opacity:.55;cursor:default}
.mine input {width:18px;height:18px;accent-color:#15452c}
.list {border-radius:12px;overflow:hidden;margin-bottom:12px}
.row {display:grid;align-items:center;grid-template-columns:1fr 2fr 1.4fr 1fr;width:100%;text-align:left;gap:16px;border:0;border-bottom:1px solid #e6ebe7;border-radius:0;padding:18px}
.row:hover,.row:focus-visible {background:#e8f4ec}
.row b:last-child {color:#176037;text-align:right}
small {display:block;color:#54685e;font-size:13px}
dialog {width:min(580px,100%);box-sizing:border-box;max-width:100%;height:100dvh;max-height:100dvh;margin:0 0 0 auto;overflow-y:auto;overscroll-behavior:contain;border:0;color:inherit;padding:0 24px calc(30px + env(safe-area-inset-bottom))}
dialog::backdrop {background:#10231970}
header {position:sticky;top:0;background:white;justify-content:space-between;padding:14px 0;z-index:1}
header button {font-size:24px;padding:0;width:44px}
h2,h3,p {margin:8px 0}
h2 {font-size:22px}
p {white-space:pre-wrap}
.trip {background:#f1f5f2;padding:14px;border-radius:10px;margin:16px 0;font-size:14px}
.trip a {font-weight:650;text-decoration:underline;color:inherit}
fieldset {display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:0;border:none;min-width:0;margin:0 0 24px}
fieldset label {display:grid;gap:6px;min-width:0;font-size:14px}
fieldset input,fieldset select,textarea {width:100%;font-size:16px}
.wide {grid-column:1/-1}
.primary {background:#17442d;color:white;font-weight:650}
article {border-top:1px solid #e1e9e4;padding:12px 0}
[role=alert] {color:#982a20}
@media(max-width:600px){
  .row {grid-template-columns:1fr 1fr;padding:12px;gap:8px;font-size:14px}
  .row span:nth-child(2) {grid-row:2;grid-column:1/-1}
  .row span:nth-child(3) {grid-row:3;grid-column:1/-1}
  dialog {padding-inline:16px}
  fieldset {grid-template-columns:1fr}
  .tools button {margin:0}
}
@media(prefers-reduced-motion:no-preference){
  dialog[open] {animation:slide .2s ease-out}
  @keyframes slide {from{transform:translateX(32px);opacity:0}}
}
</style>
