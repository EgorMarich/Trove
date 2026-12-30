<template>
  <details class="admin-card inbox" @toggle="toggle">
    <summary>Заявки на подбор тура</summary>
    <button class="btn" :disabled="busy" @click="load()">Обновить</button>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="busy">Обновляем…</p>
    <p v-else-if="!items.length">Открытых заявок пока нет.</p>
    <article v-for="item in items" :key="item.id">
      <small>№{{ item.id }} · {{ new Date(item.created_at).toLocaleString('ru-RU') }} · {{ item.state === 'new' ? 'Новая' : 'В работе' }}</small>
      <h3>{{ item.snapshot.hotel || item.snapshot.title }} · {{ item.snapshot.destination }}</h3>
      <p>{{ [item.snapshot.departure,item.snapshot.departureDate,item.snapshot.duration + ' ноч.',item.snapshot.meal,item.snapshot.operator].filter(Boolean).join(' · ') }}</p>
      <p>Взрослых — {{ item.snapshot.adults ?? '—' }}, детей — {{ item.snapshot.children ?? '—' }}. В поиске — {{ item.snapshot.price }} {{ item.snapshot.currency }}</p>
      <strong>{{ item.customer_name }} · {{ item.channel === 'telegram' ? '@' : '' }}{{ item.contact }}</strong>
      <p v-if="item.note">{{ item.note }}</p>
      <div>
        <NuxtLink :to="'/tours/'+encodeURIComponent(item.offer_id)">Открыть тур</NuxtLink>
        <button class="btn" :disabled="busy" @click="advance(item)">{{ item.state === 'new' ? 'Взять в работу' : 'Закрыть заявку' }}</button>
      </div>
    </article>
    <button v-if="more" class="btn" :disabled="busy" @click="load(true)">Показать ещё</button>
  </details>
</template>
<script setup lang="ts">
import type { Tour } from '../../../types/tours'
type Inquiry = {
  id:string; offer_id:string; snapshot:Partial<Tour>; customer_name:string; contact:string
  channel:'phone'|'telegram'; note:string; state:'new'|'working'; created_at:string
}
const api = useApi()
const items = ref<Inquiry[]>([])
const more = ref(false)
const busy = ref(false)
const error = ref('')
const endpoint = '/api/admin/commerce/inquiries'
function toggle(event:Event) {
  if ((event.target as HTMLDetailsElement).open) void load()
}
async function load(append=false) {
  if (busy.value) return
  busy.value=true
  error.value=''
  try {
    const data=await api<{items:Inquiry[];more:boolean}>(endpoint, { query:append ? {before:items.value.at(-1)?.id} : {} })
    items.value=append ? [...items.value,...data.items] : data.items
    more.value=data.more
  } catch { error.value='Не удалось загрузить заявки.' }
  finally { busy.value=false }
}
async function advance(item:Inquiry) {
  if (busy.value || (item.state==='working' && !window.confirm('Закрыть заявку №'+item.id+' и убрать её из очереди?'))) return
  busy.value=true
  error.value=''
  const state=item.state==='new' ? 'working' : 'closed'
  try {
    await api(endpoint+'/'+item.id,{ method:'POST',body:{state} })
    if (state==='closed') items.value=items.value.filter(row=>row.id!==item.id)
    else item.state='working'
  } catch { error.value='Не удалось изменить статус. Обновите список.' }
  finally { busy.value=false }
}
</script>
<style scoped>
.inbox {margin-bottom:20px; overflow-wrap:anywhere; padding:16px}
summary {cursor:pointer; font-weight:650}
summary,article {padding-block:12px}
article {border-top:1px solid var(--line); margin-top:12px}
article div {display:flex; align-items:center; flex-wrap:wrap; gap:16px; margin-top:10px}
article p {margin:6px 0}
</style>
