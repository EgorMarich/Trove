<template>
  <div class="itinerary journey-ui" :class="{ opened, pulling }">
    <div class="paper">
      <div class="face">
        <header class="band">
          <span><Plane :size="17" aria-hidden="true" /> Перелёт</span>
          <span>{{ day || 'Дата уточняется' }}</span>
        </header>
        <div class="body">
          <div class="legs">
            <div>
              <small>Откуда</small>
              <strong>{{ tour.departure || 'Уточняется' }}</strong>
              <span v-if="origin">{{ origin }}</span>
            </div>
            <div class="airway" aria-hidden="true">
              <svg viewBox="0 0 120 36" preserveAspectRatio="none">
                <path d="M3 32 Q60 -17 117 32" stroke="currentColor" fill="none" stroke-width="1.5" stroke-dasharray="4 4"/>
                <circle cx="4" cy="31" r="3" fill="currentColor"/><circle cx="116" cy="31" r="3" fill="currentColor"/>
              </svg>
              <Plane :size="23" />
            </div>
            <div>
              <small>Куда</small>
              <strong>{{ tour.destination || tour.city || 'Уточняется' }}</strong>
              <span v-if="arrival">{{ arrival }}</span>
            </div>
          </div>
          <div class="fineprint">
            <span>{{ flight?.direct ? 'Прямой перелёт' : 'Маршрут уточняется' }}</span>
            <span>Не для посадки</span>
          </div>
        </div>
      </div>
      <button ref="handle" type="button" class="handle" :aria-expanded="opened" aria-controls="flight-notes"
        :aria-label="opened ? 'Вернуть корешок и скрыть детали' : 'Оторвать корешок и показать детали перелёта'"
        @pointerdown="start" @pointermove="move" @pointerup="end"
        @pointercancel="cancel" @lostpointercapture="cancel" @click="toggle">
        <span class="return" aria-hidden="true"><RotateCcw :size="21"/> Вернуть</span>
        <span class="stub" aria-hidden="true">
          <span class="code"></span>
          <span class="tear-label"><Scissors :size="17"/> Оторвать</span>
          <span class="hint">Детали рейса</span>
        </span>
      </button>
    </div>
    <div id="flight-notes" class="fold" :aria-hidden="!opened" :inert="!opened">
      <div>
        <div class="inside">
          <dl>
            <div><dt>Вылет</dt><dd>{{ departureTime || 'Уточняется' }}</dd></div>
            <div><dt>Прилёт</dt><dd>{{ arrivalTime || 'Уточняется' }}</dd></div>
            <div v-if="tour.operator"><dt>Туроператор</dt><dd>{{ tour.operator }}</dd></div>
          </dl>
          <p>Перед бронированием уточните у оператора расписание, аэропорты и условия провоза багажа.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plane, RotateCcw, Scissors } from '@lucide/vue'
import type { Tour } from '../../../types/tours'
import { flightClock, flightDay, tearDistance } from '../model/boarding'

const props = defineProps<{tour: Tour}>()
const flight = computed(() => props.tour.flight)
const day = computed(() => flightDay(props.tour.departureDate))
const departureTime = computed(() => flightClock(flight.value?.departureTime))
const arrivalTime = computed(() => flightClock(flight.value?.arrivalTime))
const origin = computed(() => flight.value?.departureAirport?.trim())
const arrival = computed(() => [props.tour.city !== props.tour.destination && props.tour.city,
  flight.value?.arrivalAirport?.trim()].filter(Boolean).join(' · '))
const handle = ref<HTMLButtonElement>()
const opened = ref(false)
const pulling = ref(false)
let drag: { id:number; x:number; y:number; travel:number; progress:number } | undefined
let swallowClick = false

function start(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0 || !handle.value) return
  swallowClick = false
  if (opened.value) return
  drag = { id:e.pointerId, x:e.clientX, y:e.clientY, travel:tearDistance(handle.value.offsetWidth), progress:0 }
  handle.value.setPointerCapture(e.pointerId)
}

function move(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId || !handle.value) return
  const dx = e.clientX - drag.x
  if (!pulling.value && Math.abs(e.clientY - drag.y) > Math.max(8, Math.abs(dx))) {
    swallowClick = true
    cancel()
    return
  }
  if (!pulling.value && Math.abs(dx) < 6) return
  pulling.value = true
  drag.progress = Math.min(1, Math.max(0, dx / drag.travel))
  handle.value.style.setProperty('--pull', String(drag.progress))
}

function end(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  if (pulling.value) {
    swallowClick = true
    opened.value = drag.progress >= .62
  }
  cancel()
}

function cancel() {
  drag = undefined
  pulling.value = false
  handle.value?.style.removeProperty('--pull')
}

function toggle(e: MouseEvent) {
  if (!e.detail || !swallowClick) opened.value = !opened.value
  swallowClick = false
}
</script>

<style scoped>
.itinerary { container-type:inline-size; color:var(--journey-forest); min-width:0 }
.paper {
  --stub: 124px;
  position:relative; isolation:isolate; display:grid; grid-template-columns:minmax(0,1fr) var(--stub);
  background:var(--journey-forest); border-radius:18px; overflow:hidden;
  mask:radial-gradient(circle at calc(100% - var(--stub)) 0,transparent 9px,#000 10px) top/100% 51% no-repeat,
       radial-gradient(circle at calc(100% - var(--stub)) 100%,transparent 9px,#000 10px) bottom/100% 51% no-repeat;
}
.face { display:flex; flex-direction:column; min-width:0 }
.band,.band span,.fineprint,.tear-label,.return { display:flex; align-items:center; gap:8px }
.band,.fineprint { justify-content:space-between; flex-wrap:wrap }
.band { padding:15px 24px; color:var(--journey-lime); font-weight:750; font-size:14px }
.band span:last-child { color:white; font-variant-numeric:tabular-nums }
.body { flex:1; padding:24px; background:var(--paper); color:var(--ink); border:1px solid var(--line); border-top:none; border-right:none; border-radius:0 0 0 18px }
.legs { display:grid; grid-template-columns:minmax(0,1fr) 21% minmax(0,1fr); align-items:center; gap:14px }
.legs>div:last-child { text-align:right }
.legs strong,.legs span,.legs small { display:block }
.legs small,.inside dt { font-size:12px; color:var(--ink-2) }
.legs strong { margin:5px 0; font:800 clamp(19px,4cqi,30px)/1.1 var(--font-display); letter-spacing:-.04em }
.legs span { font-size:13px; color:var(--ink-2) }
.airway { position:relative; color:#7c9178 }
.airway svg:first-child { width:100%; display:block; height:36px }
.airway svg:last-child { position:absolute; top:-4px; left:50%; translate:-50%; rotate:45deg; background:var(--paper); color:var(--ink); transition:transform .65s var(--journey-settle) }
.opened .airway svg:last-child { transform:translate(12px,-12px) }
.fineprint { margin-top:23px; padding-top:14px; border-top:1px solid var(--line); color:var(--ink-2); font-size:12px }
.handle { position:relative; display:grid; min-height:100%; padding:0; border:0; background:#243d20; color:inherit; cursor:grab; touch-action:pan-y pinch-zoom; user-select:none; -webkit-user-select:none }
.handle:focus-visible { outline-offset:-6px!important }
.stub,.return { grid-area:1/1; justify-content:center; flex-direction:column }
.return { color:#fff; font-size:13px; font-weight:700 }
.stub { position:relative; display:flex; color:var(--journey-forest); background:var(--journey-lime); padding:22px 10px; transform-origin:0 95%; transition:transform .46s var(--journey-settle), opacity .3s; }
.stub::before { content:''; position:absolute; inset:0 auto 0 0; width:2px; background:repeating-linear-gradient(#29402066 0 5px, transparent 5px 10px) }
.code { width:52px; height:90px; margin:0 auto 19px; background:repeating-linear-gradient(0deg,currentColor 0 1px,transparent 1px 3px,currentColor 3px 6px, transparent 6px 7px,currentColor 7px 9px,transparent 9px 13px) }
.tear-label { font-size:14px; font-weight:800; justify-content:center }
.hint { font-size:11px; margin-top:4px }
.pulling .stub { transition:none; transform:translateX(calc(var(--pull,0) * 44px)) rotate(calc(var(--pull,0) * 9deg)) }
.pulling .handle { cursor:grabbing }
.opened .stub { transform:translateX(120%) rotate(16deg); opacity:0 }
.opened .handle { cursor:pointer }
.fold { display:grid; grid-template-rows:0fr; transition:grid-template-rows .44s var(--journey-settle) }
.fold>div { overflow:hidden }
.opened .fold { grid-template-rows:1fr }
.inside { margin-top:8px; padding:18px 22px; border-radius:14px; background:var(--surface); color:var(--ink); opacity:0; transform:translateY(-8px); transition:opacity .25s,transform .32s }
.opened .inside { transform:none; opacity:1; transition-delay:.1s }
.inside dl { display:flex; flex-wrap:wrap; gap:12px 30px; margin:0 }
.inside dd { font-weight:750; margin:2px 0 0; font-size:14px }
.inside p { margin:12px 0 0; font-size:13px; color:var(--ink-2) }
@media(hover:hover) and (prefers-reduced-motion:no-preference) {
  .itinerary:not(.opened,.pulling) .handle:hover .stub { transform:rotate(2deg) translateX(3px) }
}
@container(max-width: 555px) {
  .paper {
    --stub:74px;
    grid-template-columns:100%; grid-template-rows:auto var(--stub);
    mask:radial-gradient(circle at 0 calc(100% - var(--stub)),transparent 9px,#000 10px) left/51% 100% no-repeat,
         radial-gradient(circle at 100% calc(100% - var(--stub)),transparent 9px,#000 10px) right/51% 100% no-repeat;
  }
  .band { padding:13px 15px; font-size:13px }
  .body { padding:18px 15px; border-radius:0; border:1px solid var(--line); border-block:0 }
  .legs { gap:8px; grid-template-columns:minmax(0,1fr) 15% minmax(0,1fr) }
  .legs strong { font-size:clamp(16px,5.1cqi,21px); hyphens:auto }
  .fineprint { margin-top:16px; font-size:11px }
  .stub,.return { flex-direction:row; gap:10px; padding:10px 18px }
  .stub { justify-content:space-between; transform-origin:0 0 }
  .stub::before { inset:0 0 auto; width:100%; height:2px; background:repeating-linear-gradient(90deg,#29402066 0 5px,transparent 5px 10px) }
  .code { height:32px; width:38%; margin:0; background:repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px 3px,currentColor 3px 6px,transparent 6px 7px,currentColor 7px 9px,transparent 9px 13px) }
  .hint { display:none }
  .tear-label::after { content:'→'; font-size:18px }
  .pulling .stub { transform:translateX(calc(var(--pull,0) * 80px)) rotate(calc(var(--pull,0) * 4deg)) }
  .opened .stub { transform:translateX(120%) rotate(8deg) }
}
@media(prefers-reduced-motion:reduce) {
  .pulling .stub,.opened .airway svg:last-child { transform:none }
  .opened .stub { visibility:hidden; transform:none }
}
</style>
