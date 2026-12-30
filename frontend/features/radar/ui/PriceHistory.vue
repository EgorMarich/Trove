<template>
  <div v-if="chart && selected" class="price-history">
    <header>
      <h3>История цены</h3>
      <span>{{ source }} · {{ stamp(observedAt) }}</span>
    </header>
    <p v-if="last===0" class="empty-note">Пока зафиксирована одна цена. График появится, когда она изменится.</p>
    <template v-else>
      <div class="summary">
        <div><small>Последняя</small><strong>{{ format(current.amount) }}</strong></div>
        <div><small>Минимум</small><strong>{{ format(chart.minimum) }}</strong></div>
        <div><small>Средняя</small><strong>{{ format(chart.average) }}</strong></div>
      </div>
      <p v-if="chart.difference===null" class="verdict">Для оценки нужны цены за три разных дня.</p>
      <p v-else class="verdict" :class="{lower:chart.difference<0}">
        {{ chart.atMinimum ? 'Минимум за период. ' : '' }}{{ comparison }}
      </p>
      <div class="focus-price">
        <time :datetime="selected.observedAt">{{ stamp(selected.observedAt) }}</time>
        <strong>{{ format(selected.amount) }}</strong>
      </div>
      <div class="plot" role="slider" aria-label="Выберите цену по дате" tabindex="0"
        :aria-valuemin="1" :aria-valuemax="last+1" :aria-valuenow="index+1"
        :aria-valuetext="stamp(selected.observedAt)+' — '+format(selected.amount)"
        @keydown.left.prevent="active=Math.max(0,index-1)" @keydown.right.prevent="active=Math.min(last,index+1)"
        @keydown.down.prevent="active=Math.max(0,index-1)" @keydown.up.prevent="active=Math.min(last,index+1)"
        @keydown.home.prevent="active=0" @keydown.end.prevent="active=last"
        @pointermove="pick" @pointerdown="pick" @pointerleave="leave" @blur="active=null">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path :d="line+' L100 100 H0 Z'" fill="#eff7e6" />
          <line x1="0" x2="100" :y1="chart.averageY" :y2="chart.averageY" stroke="#799276" stroke-dasharray="4 4"/>
          <path class="series" :d="line" stroke="#236640" stroke-width="2.5" stroke-linejoin="round" fill="none" />
        </svg>
        <i v-for="(point,i) in chart.series" :key="i" :style="{left:point.x+'%',top:point.y+'%'}" aria-hidden="true"/>
        <div class="cursor" :style="{left:selected.x+'%'}" aria-hidden="true"><i :style="{top:selected.y+'%'}"/></div>
      </div>
      <div class="axis"><span>{{ shortDay(chart.series[0].observedAt) }}</span><span>{{ shortDay(current.observedAt) }}</span></div>
      <details>
        <summary>Все цены · {{ last+1 }}</summary>
        <p>Пунктир — среднее по показанным ценам. Учитываем первую цену и изменения, до 100 точек. Повторные проверки без изменений не влияют на среднее. Линия соединяет наблюдения.</p>
        <ol>
          <li v-for="(point,i) in chart.series" :key="i">
            <time :datetime="point.observedAt">{{ stamp(point.observedAt) }}</time>
            <b>{{ format(point.amount) }}</b>
          </li>
        </ol>
      </details>
    </template>
  </div>
</template>
<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {priceHistory,nearestPosition,type PricePoint} from '../model/priceHistory'
import {money,type Currency} from '../model/radar'
const props=defineProps<{points:PricePoint[];currency:Currency;source:string;observedAt:string}>()
const chart=computed(()=>priceHistory(props.points))
const last=computed(()=>(chart.value?.series.length??0)-1)
const active=ref<number|null>(null)
const index=computed(()=>active.value??last.value)
const selected=computed(()=>chart.value?.series[index.value])
const current=computed(()=>chart.value!.series[last.value])
const line=computed(()=>chart.value?.series.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ')||'')
const format=(n:number)=>money(n,props.currency)
const dates=new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const stamp=(date:string)=>dates.format(new Date(date))
const shortDay=(date:string)=>new Date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})
const comparison=computed(()=>{
  const diff=chart.value?.difference
  if (!diff) return 'Цена на уровне средней'
  return 'На '+Math.abs(diff).toLocaleString('ru-RU')+'% '+(diff<0?'ниже':'выше')+' средней'
})
watch(chart,()=>{active.value=null},{flush:'sync'})
function pick(event:PointerEvent) {
  const rect=(event.currentTarget as HTMLElement).getBoundingClientRect()
  if(chart.value && rect.width) active.value=nearestPosition(chart.value.series,100*(event.clientX-rect.left)/rect.width)
}
function leave(event:PointerEvent) {
  if(event.pointerType==='mouse') active.value=null
}
</script>
<style scoped>
.price-history {font-size:14px;color:#192f20;min-width:0;font-variant-numeric:tabular-nums}
header,.axis,.focus-price,li {display:flex;justify-content:space-between;align-items:baseline;gap:6px;flex-wrap:wrap}
h3 {font-size:21px;letter-spacing:-.04em;margin:0}
header span,.axis,small,time,details p,.empty-note {font-size:13px;color:#526357}
.summary {display:flex;gap:12px 26px;flex-wrap:wrap;margin:20px 0 12px}
.summary div {display:grid;gap:4px;flex:1 0 auto}
.summary strong {font-size:clamp(16px,2vw,22px);letter-spacing:-.035em}
.verdict,.empty-note {margin:10px 0;line-height:1.4}
.lower {color:#116839;font-weight:650}
.focus-price {padding-top:12px;border-top:1px solid #dfe7df;margin-top:16px}
.plot {position:relative;height:155px;touch-action:pan-y;cursor:crosshair;margin:6px 7px;border-bottom:1px solid #cad6c9}
.plot:focus-visible {outline:2px solid #35714b;outline-offset:5px}
svg {width:100%;height:100%;display:block}
svg * {vector-effect:non-scaling-stroke}
.plot i {position:absolute;width:6px;height:6px;background:#236640;border-radius:50%;transform:translate(-50%,-50%)}
.cursor {position:absolute;top:0;bottom:0;border-left:1px solid #28543788;pointer-events:none}
.cursor i {width:11px;height:11px;border:2px solid #fff;box-shadow:0 0 0 2px #236640}
details {margin-top:5px}
summary {cursor:pointer;font-weight:600;min-height:44px;line-height:44px;width:fit-content}
details p {line-height:1.55;margin:0 0 10px}
ol {max-height:230px;overflow:auto;list-style:none;padding:0;margin:0}
li {padding:8px 0;border-top:1px solid #e4e9e4}
@media(max-width:600px){.summary{gap:10px 16px}.plot{height:128px}.summary strong{font-size:17px}}
@media(prefers-reduced-motion:no-preference){.plot svg{animation:reveal .38s ease-out}@keyframes reveal{from{clip-path:inset(0 100% 0 0)}}}
</style>
