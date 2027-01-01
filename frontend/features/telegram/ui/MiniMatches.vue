<template>
  <section v-if="matches.length" class="matches" aria-labelledby="matches-title">
    <header>
      <h2 id="matches-title">По вашим подпискам</h2>
      <NuxtLink :to="root+'/radar'">Все в Радаре</NuxtLink>
    </header>
    <NuxtLink v-for="match in matches" :key="match.id" class="match"
      :to="{path:root+'/tours/'+match.offer.offerId,query:{radar:match.id}}" @click="selectionFeedback">
      <div>
        <span>{{ match.offer.country }} · {{ day(match.offer.date) }} · {{ match.offer.nights }} ноч.</span>
        <strong>{{ match.offer.hotel }} {{ match.offer.stars }}★</strong>
        <span>{{ match.departure }} · {{ match.adults }} взр. · {{ match.offer.meal }}</span>
      </div>
      <div class="price">
        <b v-if="match.offer.drop">↓ {{ match.offer.drop.toLocaleString('ru-RU') }}%</b>
        <b v-else-if="match.offer.low">Минимум</b>
        <strong>{{ money(match.offer.amount,'RUB') }}</strong>
        <span>за всех</span>
      </div>
    </NuxtLink>
    <p>Цены за последние сутки. При открытии проверим тур ещё раз.</p>
  </section>
</template>
<script setup lang="ts">
import { useApi } from '../../../composables/useApi'
import { day, money } from '../../radar/model/radar'
import { selectionFeedback } from '../model/sdk'
defineProps<{root:string}>()
type Hit={id:string;unread:boolean;found_at:string;offer:{
  offerId?:string;hotel:string;country:string;date:string;stars:number;nights:number
  meal:string;amount:number;drop?:number;low?:boolean
}}
type Search={criteria:{adults:number;departure:string};hits:Hit[]}
const api=useApi()
const items=ref<Search[]>([])
const now=ref(Date.now())
const matches=computed(()=>{
  const seen=new Set<string>()
  return items.value.flatMap(s=>s.hits.map(hit=>({...hit,...s.criteria})))
    .filter(h=>h.offer.offerId && h.offer.date>new Date(now.value).toISOString().slice(0,10) &&
      Date.parse(h.found_at)>now.value-86400000)
    .sort((a,b)=>Number(b.unread)-Number(a.unread) || Date.parse(b.found_at)-Date.parse(a.found_at))
    .filter(h=>{
      if (seen.has(h.id)) return false
      seen.add(h.id)
      return true
    }).slice(0,3)
})
let timer:ReturnType<typeof setInterval>
onMounted(async()=>{
  timer=setInterval(()=>{now.value=Date.now()},60000)
  try { items.value=(await api<{items:Search[]}>('/api/me/smart-searches')).items }
  catch { /* Optional preview. Full Radar provides its own retry. */ }
})
onBeforeUnmount(()=>clearInterval(timer))
</script>
<style scoped>
.matches { margin:8px 0; min-width:0 }
header,.match { display:flex; justify-content:space-between; align-items:center; gap:10px }
header { margin-bottom:8px; flex-wrap:wrap }
header a { font-size:13px; font-weight:700; color:inherit; text-underline-offset:3px }
h2 { font:800 21px/1.15 var(--font-display); letter-spacing:-.04em; margin:0 }
.match { padding:14px 0; border-top:1px solid var(--line); text-decoration:none; color:var(--ink); overflow-wrap:anywhere }
.match div { display:grid; gap:5px; min-width:0 }
span,p { font-size:12px; line-height:1.4; color:var(--muted) }
p { margin:0 }
strong { font-size:16px; line-height:1.15; letter-spacing:-.025em }
.price { text-align:right; font-variant-numeric:tabular-nums; flex:none; max-width:44% }
.price b { justify-self:end; padding:3px 6px; border-radius:5px; color:#214417; background:#e4f6cd; font-size:12px }
@media(prefers-reduced-motion:no-preference) {
  .match { transition:transform .18s ease }
  .match:active { transform:scale(.982) }
}
</style>
