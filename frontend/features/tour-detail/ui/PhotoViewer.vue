<template>
  <dialog ref="dialog" class="viewer" aria-label="Фотографии отеля" @close="emit('close')" @click.self="emit('close')" @keydown.left.stop.prevent="step(-1)" @keydown.right.stop.prevent="step(1)">
    <div class="viewer-content">
      <header>
        <div><strong>{{ title }}</strong><span aria-live="polite">{{ photos.length ? index + 1 : 0 }} / {{ photos.length }}</span></div>
        <button type="button" autofocus aria-label="Закрыть галерею" @click="emit('close')"><X :size="24" /></button>
      </header>
      <div class="viewer-image" @pointerdown="start" @pointerup="end" @pointercancel="cancel">
        <img v-if="photos[index]" :key="photos[index]" :src="photos[index]" :alt="'Фото отеля, ' + (index + 1)" draggable="false" @error="failed" />
        <p v-else>Фотографии недоступны</p>
        <template v-if="photos.length > 1">
          <button type="button" class="previous" aria-label="Предыдущее фото" @click="step(-1)"><ChevronLeft :size="26" /></button>
          <button type="button" class="next" aria-label="Следующее фото" @click="step(1)"><ChevronRight :size="26" /></button>
        </template>
      </div>
      <div v-if="photos.length > 1" ref="rail" class="viewer-thumbs">
        <button v-for="(photo, i) in photos" :key="photo" type="button" :aria-label="'Фото ' + (i + 1)" :aria-pressed="index === i" @click="emit('select', i)">
          <img :src="photo" alt="" loading="lazy" @error="failed" />
        </button>
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, X } from '@lucide/vue'
import { galleryIndex, swipeDirection } from '../model/presentation'

const props = defineProps<{ open: boolean; photos: string[]; index: number; title: string }>()
const emit = defineEmits<{ close: []; select: [index: number]; failed: [url: string] }>()
const dialog = ref<HTMLDialogElement | null>(null)
const rail = ref<HTMLElement | null>(null)
function reveal() {
  const box = rail.value
  const tab = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!box || !tab) return
  const left = tab.getBoundingClientRect().left - box.getBoundingClientRect().left
  if (left < 0 || left + tab.offsetWidth > box.clientWidth) {
    box.scrollLeft += left + (tab.offsetWidth - box.clientWidth) / 2
  }
}
watch(() => [props.index, props.open, props.photos.length], () => {
  if (props.open) requestAnimationFrame(reveal)
}, { flush: 'post' })
let origin: { x: number; y: number; id: number } | null = null
const step = (delta: number) => { if (props.photos.length > 1) emit('select', galleryIndex(props.index, delta, props.photos.length)) }
const start = (event: PointerEvent) => {
  origin = event.pointerType === 'touch' && (event.target as HTMLElement).tagName === 'IMG' ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null
}
const end = (event: PointerEvent) => {
  if (origin?.id === event.pointerId) {
    const delta = swipeDirection(event.clientX - origin.x, event.clientY - origin.y)
    if (delta) step(delta)
  }
  origin = null
}
const cancel = () => { origin = null }
const failed = (event: Event) => emit('failed', (event.target as HTMLImageElement).src)
const sync = () => {
  const el = dialog.value
  if (!el) return
  if (props.open && props.photos.length && !el.open) el.showModal()
  else if ((!props.open || !props.photos.length) && el.open) el.close()
}
onMounted(sync)
watch(() => [props.open, props.photos.length], sync, { flush: 'post' })
onBeforeUnmount(() => { if (dialog.value?.open) dialog.value.close() })
</script>

<style scoped>
.viewer { position: fixed; inset: 0; margin: auto; padding: 0; border: 0; border-radius: 18px; background: #122019; color: #fff; width: min(1040px, calc(100% - 32px)); max-width: none; max-height: calc(100dvh - 32px); overflow: auto; }
.viewer::backdrop { background: #09120eeb; }
.viewer-content { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; padding:16px; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
header strong, header span { display: block; overflow-wrap: anywhere; }
header span { color: #c8d7c8; font-size: 12px; margin-top: 3px; }
button { display: grid; place-items: center; width: 44px; height: 44px; flex-shrink: 0; border: 0; border-radius: 10px; background: #102019c9; color: #fff; cursor: pointer; }
button:focus-visible { outline: 3px solid #f8a04d; outline-offset: 3px; }
.viewer-image { position: relative; display: grid; place-items: center; min-height: 150px; background: #09130e; border-radius: 11px; touch-action: pan-y pinch-zoom; overflow:hidden; }
.viewer-image img { display: block; width: 100%; height: min(65dvh, 640px); object-fit: contain; }
.previous,.next { position: absolute; top: 50%; translate: 0 -50%; }
.previous { left: 10px; }.next { right: 10px; }
.viewer-thumbs { display: flex; gap: 8px; overflow-x: auto; padding: 4px; }
.viewer-thumbs button { border: 2px solid transparent; background: transparent; width: 68px; height: 52px; padding: 2px; }
.viewer-thumbs button[aria-pressed="true"] { border-color: #d8f49b; }
.viewer-thumbs img { width: 100%; height: 100%; border-radius: 5px; object-fit: cover; }
@media(max-width: 600px) { .viewer { width: calc(100% - 16px); }.viewer-content { padding: 8px; }.viewer-image img { height: min(58dvh, 540px); } }

.viewer { overscroll-behavior:contain }
.viewer-image img,.viewer-thumbs img { background:transparent }
button:hover { color:var(--journey-lime) }
@media (prefers-reduced-motion:no-preference) {
  .viewer[open] { animation:unfold .32s var(--journey-settle) }
  .viewer-image img { animation:photo .28s var(--journey-settle) }
  @keyframes unfold { from { opacity:0; transform:translateY(12px) scale(.98) } }
  @keyframes photo { from { opacity:.4; transform:scale(.99) } }
}
@media (max-width:600px) {
  .viewer { width:100%; max-height:100dvh; border-radius:0 }
  .viewer-content { padding:12px 0 }
  header,.viewer-thumbs { padding-inline:14px }
  .viewer-image { border-radius:0 }
  .previous,.next { top:auto; bottom:10px; translate:none }
}
</style>
