<template>
  <section class="compare-banner" aria-labelledby="compare-banner-title" @pointermove="motion.move" @pointerleave="motion.reset" @pointercancel="motion.reset">
    <div class="copy">
      <h2 id="compare-banner-title">Не гадай. Сравни.</h2>
      <p>Выбери до {{ comparison.max }} пакетных туров и посмотри их цены, питание, отели и перелёты рядом. Без регистрации.</p>
      <NuxtLink class="cta" :to="comparison.count.value ? '/compare' : '/tours'">
        {{ comparison.count.value ? 'К сравнению (' + comparison.count.value + ')' : 'Выбрать туры' }} <ArrowRight :size="20" />
      </NuxtLink>
    </div>
    <div class="art" aria-hidden="true">
      <div class="illustration"><img class="map" src="/images/map.png" alt="" loading="lazy" /><img class="case" src="/images/bagage.png" alt="" loading="lazy" /></div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { onBeforeUnmount } from 'vue'
import { useComparison } from '../../../composables/useComparison'
import { createStickerMotion } from '../../../shared/motion/sticker'
const comparison = useComparison()
const motion = createStickerMotion()
onBeforeUnmount(motion.reset)
</script>
<style scoped>
.compare-banner { isolation: isolate; overflow: hidden; display: grid; grid-template-columns: minmax(0,1.1fr) minmax(0,.9fr); align-items: center; gap: 24px; padding: clamp(24px,4vw,52px); background: #173c2b; border-radius: 18px; color: #fff; margin: 38px 0; }
.copy { position: relative; z-index: 1; }.copy h2 { margin: 0 0 12px; font-family: var(--font-display); color: #d8f49b; font-size: clamp(32px,5vw,56px); line-height: 1.04; letter-spacing: -.05em; }.copy p { margin: 0 0 24px; color: #e1ecd9; line-height: 1.6; max-width: 430px; }
.cta { display: inline-flex; align-items: center; gap: 12px; background: #d8f49b; color: #173c2b !important; font-weight: 800; padding: 14px 20px; border-radius: 10px; text-decoration: none !important; transition: background .2s, transform .2s; }.cta:hover { background: #ecffbe; }.cta:active { transform: scale(.97); }.cta:focus-visible { outline: 3px solid #ffb46b; outline-offset: 4px; }
.art { display: grid; place-items: center; min-width: 0; }.illustration { position: relative; width: min(100%,340px); aspect-ratio: 1.35; }.illustration::before { content: ''; position: absolute; inset: 4% 0; border: 1px dashed #a1c7a0; border-radius: 50%; transform: rotate(-12deg); }.illustration img { position: absolute; object-fit: contain; pointer-events: none; transition: transform .34s cubic-bezier(.2,.8,.2,1); }.map { width: 63%; left: 0; top: 3%; transform: translate(var(--sticker-x,0px),var(--sticker-y,0px)) rotate(calc(-9deg + var(--sticker-rotate,0deg))); }.case { width: 55%; right: 0; bottom: 0; transform: translate(var(--sticker-x,0px),var(--sticker-y,0px)) rotate(calc(9deg + var(--sticker-rotate,0deg))); }
@media(max-width: 650px) { .compare-banner { grid-template-columns: 1fr; gap: 8px; margin: 24px 0; }.illustration { width: min(64%,230px); }.cta { justify-content: center; } }
@media(prefers-reduced-motion: reduce) { .illustration img,.cta { transition: none; }.map { transform: rotate(-9deg); }.case { transform: rotate(9deg); }.cta:active { transform: none; } }
</style>
