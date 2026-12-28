<template>
  <span class="travel-sticker" aria-hidden="true" @pointermove="motion.move"
    @pointerleave="motion.reset" @pointercancel="motion.reset" @pointerdown="pop">
    <img ref="art" :src="'/images/' + name + '.png'" alt="" draggable="false" />
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { createStickerMotion } from '../../motion/sticker'

defineProps<{ name: 'bagage' | 'coctail' | 'map' | 'passport' | 'sun' | 'sunglasses' }>()
const motion = createStickerMotion()
const art = ref<HTMLImageElement>()
let bounce: Animation | undefined
function pop() {
  if (!art.value?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  bounce?.cancel()
  bounce = art.value.animate([
    { transform: 'scale(1)' },
    { transform: 'scale(.9) rotate(-5deg)', offset: .19 },
    { transform: 'translateY(-9%) scale(1.05) rotate(5deg)', offset: .48 },
    { transform: 'translateY(2%) rotate(-2deg)', offset: .8 },
    { transform: 'scale(1)' },
  ], { duration: 540, easing: 'ease-out' })
}
onBeforeUnmount(() => { motion.reset(); bounce?.cancel() })
</script>

<style scoped>
.travel-sticker {
  display: block; aspect-ratio: 1; user-select: none; -webkit-touch-callout: none;
  translate: var(--sticker-x,0) var(--sticker-y,0);
  rotate: var(--sticker-rotate,0deg);
  transition: translate .38s var(--ease), rotate .38s var(--ease);
}
.travel-sticker img { display:block; width:100%; height:100%; object-fit:contain; pointer-events:none; background:none }
@media (prefers-reduced-motion:no-preference) {
  .travel-sticker img { animation: arrive .62s var(--ease-spring) both }
  @keyframes arrive { from { opacity:0; transform:translateY(12%) rotate(-9deg) scale(.93) } to { opacity:1; transform:none } }
}
</style>
