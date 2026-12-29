<template>
  <section class="gallery" aria-label="Фотографии отеля"
    @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
    <div v-if="photos.length" class="mosaic" :data-count="frames.length">
      <button v-for="(photo, slot) in frames" :key="slot" type="button" class="frame"
        :aria-label="'Открыть фото ' + (photo.index + 1) + ' из ' + photos.length"
        @pointerdown="start" @pointercancel="reset" @pointerup="end"
        @click="open($event, photo.index)">
        <Transition :name="direction > 0 ? 'advance' : 'back'">
          <img :key="photo.url" :src="photo.url" :alt="title + ', фото ' + (photo.index + 1)"
            :fetchpriority="slot === 0 ? 'high' : 'auto'" :loading="slot === 0 ? 'eager' : 'lazy'"
            draggable="false" @error="onPhotoError" />
        </Transition>
      </button>
      <div v-if="photos.length > 1" class="switcher">
        <button type="button" aria-label="Предыдущее фото" @click="step(-1)"><ChevronLeft :size="19"/></button>
        <span aria-live="polite">{{ current + 1 }} / {{ photos.length }}</span>
        <button type="button" aria-label="Следующее фото" @click="step(1)"><ChevronRight :size="19"/></button>
      </div>
      <button type="button" class="view-all" @click="visible = true">
        <Images :size="17"/> {{ photos.length > 1 ? 'Все фото' : 'Увеличить' }}
      </button>
    </div>
    <div v-else class="empty">
      <TravelSticker name="bagage" />
      <span>У отеля пока нет фотографий</span>
    </div>
    <PhotoViewer :open="visible" :photos="photos" :index="current" :title="title"
      @select="current = $event" @close="visible = false" @failed="failed" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, Images } from '@lucide/vue'
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'
import { galleryIndex, swipeDirection } from '../model/presentation'
import PhotoViewer from './PhotoViewer.vue'

const props = defineProps<{ photos: string[]; title: string }>()
const visible = defineModel<boolean>('open', { required: true })
const current = ref(0)
const direction = ref(1)
const broken = ref<string[]>([])
const photos = computed(() => props.photos.filter(url => !broken.value.includes(url)))
const frames = computed(() => Array.from({ length: Math.min(4, photos.value.length) }, (_, slot) => {
  const index = galleryIndex(current.value, slot, photos.value.length)
  return { index, url: photos.value[index] }
}))

function onPhotoError(event: Event) {
  // Hide the broken image during the outgoing frame's transition.
  const image = event.target as HTMLImageElement
  image.style.visibility = 'hidden'
  failed(image.src)
}

function failed(url: string) {
  if (!photos.value.includes(url)) return
  const active = photos.value[current.value]
  broken.value.push(url)
  const index = photos.value.indexOf(active)
  current.value = index < 0 ? Math.max(0, Math.min(current.value, photos.value.length - 1)) : index
  if (!photos.value.length) visible.value = false
}

watch(() => props.photos, () => {
  current.value = 0
  broken.value = []
  visible.value = false
})

function step(delta: number) {
  direction.value = delta
  current.value = galleryIndex(current.value, delta, photos.value.length)
}

let gesture: { x: number; y: number; id: number } | null = null
let swipe = false
function start(e: PointerEvent) {
  swipe = false
  if (e.isPrimary && e.pointerType === 'touch') gesture = { x: e.clientX, y: e.clientY, id: e.pointerId }
}
function reset() { gesture = null }
function end(e: PointerEvent) {
  if (!gesture || gesture.id !== e.pointerId) return
  const delta = swipeDirection(e.clientX - gesture.x, e.clientY - gesture.y)
  swipe = Math.abs(e.clientX - gesture.x) > 10 || Math.abs(e.clientY - gesture.y) > 10
  if (delta) step(delta)
  reset()
}
function open(e: MouseEvent, index: number) {
  if (swipe && e.detail) return
  current.value = index
  visible.value = true
}
</script>

<style scoped>
.gallery { min-width:0 }
.mosaic {
  position:relative; isolation:isolate; display:grid; overflow:hidden; border-radius:16px;
  grid-template-columns:2fr 1fr 1fr; grid-template-rows:repeat(2,minmax(0,1fr));
  height:clamp(335px,33vw,445px); gap:6px;
}
.mosaic[data-count="3"] { grid-template-columns:2fr 1fr }
.mosaic[data-count="2"] { grid-template-columns:1.45fr 1fr }
.mosaic[data-count="1"] { grid-template-columns:1fr }
button { padding:0; border:0; cursor:pointer }
.frame { background:var(--surface-2); overflow:hidden; position:relative; cursor:zoom-in; touch-action:pan-y pinch-zoom }
.frame:first-child,.mosaic:is([data-count="2"],[data-count="4"]) .frame:nth-child(2) { grid-row:1 / -1 }
.frame img { position:absolute; inset:0; height:100%; width:100%; object-fit:cover; pointer-events:none }
.frame:focus-visible { outline-offset:-5px!important }
.switcher,.view-all,.switcher button { display:flex; align-items:center; justify-content:center }
.switcher,.view-all {
  position:absolute; bottom:18px; border-radius:9px; font-size:13px; font-weight:700; line-height:1;
  background:#102019d9; color:white; backdrop-filter:blur(8px);
}
.switcher { left:18px; font-variant-numeric:tabular-nums }
.switcher span { min-width:44px; text-align:center; font-size:12px }
.switcher button { width:42px; height:42px; background:none; color:inherit; border-radius:9px }
.view-all { right:18px; gap:8px; padding:0 15px; min-height:42px; background:#fff; color:#152a11 }
.empty { display:flex; align-items:center; justify-content:center; padding:18px; gap:12px; color:var(--ink-2); font-size:14px; background:var(--surface); border-radius:12px }
.empty .travel-sticker { width:74px }
@media(hover:hover) {
  .view-all:hover { background:var(--journey-lime) }
  .switcher button:hover { color:var(--journey-lime) }
}
@media (prefers-reduced-motion:no-preference) {
  .advance-enter-active,.back-enter-active { transition:opacity .32s, transform .55s var(--journey-settle) }
  .advance-leave-active,.back-leave-active { transition:opacity .38s }
  .advance-leave-to,.back-leave-to { opacity:0 }
  .advance-enter-from { opacity:0; transform:translateX(4%) scale(1.05) }
  .back-enter-from { opacity:0; transform:translateX(-4%) scale(1.05) }
  .view-all:active,.switcher button:active { transform:scale(.94) }
}
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  .frame img:not(.advance-enter-active,.advance-leave-active,.back-enter-active,.back-leave-active) { transition:scale .55s var(--journey-settle) }
  .frame:hover img { scale:1.035 }
}
@media(max-width:740px) {
  .gallery { margin-inline:-16px }
  .gallery .mosaic[data-count] { grid-template-columns:1fr; height:auto; aspect-ratio:1.42; border-radius:0 }
  .frame:not(:first-child) { display:none }
  .switcher,.view-all { bottom:12px }
  .switcher { left:14px }
  .view-all { right:14px; padding-inline:12px; min-height:44px }
  .switcher button { width:44px; height:44px }
  .empty { border-radius:0 }
}
</style>
