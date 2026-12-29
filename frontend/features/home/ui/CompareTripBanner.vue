<template>
  <section class="compare-banner" aria-labelledby="compare-banner-title">
    <div class="copy">
      <h2 id="compare-banner-title">Сравнение туров</h2>
      <p>Добавьте до трёх туров и оставьте только различия в цене, питании и перелёте.</p>
      <NuxtLink class="cta travel-link travel-press" :to="comparison.count.value ? '/compare' : '/tours'">
        {{ comparison.count.value ? 'К сравнению (' + comparison.count.value + ')' : 'Выбрать туры' }} <ArrowRight :size="20" />
      </NuxtLink>
    </div>
    <div class="art" aria-hidden="true">
      <div class="illustration"><TravelSticker class="map" name="map" /><TravelSticker class="case" name="bagage" /></div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'
import { useComparison } from '../../../composables/useComparison'
const comparison = useComparison()

</script>
<style scoped>
.compare-banner { isolation: isolate; overflow: hidden; display: grid; grid-template-columns: minmax(0,1.1fr) minmax(0,.9fr); align-items: center; gap: 24px; padding: clamp(24px,3vw,40px); background: var(--journey-forest); border-radius: 18px; color: #fff; margin: 38px 0; }
.copy { position: relative; z-index: 1; }.copy h2 { margin: 0 0 12px; font-family: var(--font-display); color: var(--journey-lime); font-size: var(--journey-section); line-height: 1.04; letter-spacing: -.05em; }.copy p { margin: 0 0 24px; color: #e1ecd9; line-height: 1.6; max-width: 430px; }
.cta { display: inline-flex; align-items: center; gap: 12px; background: var(--journey-lime); color: var(--journey-forest) !important; font-weight: 800; padding: 14px 20px; border-radius: 10px; text-decoration: none !important; transition: background .2s, transform .2s; }.cta:hover { background: #ecffbe; }.cta:active { transform: scale(.97); }.cta:focus-visible { outline: 3px solid #ffb46b; outline-offset: 4px; }
.art { display: grid; place-items: center; min-width: 0; }.illustration { position: relative; width: min(100%,245px); aspect-ratio: 1.35; }.illustration::before { content: ''; position: absolute; inset: 4% 0; border: 1px dashed #a1c7a0; border-radius: 50%; transform: rotate(-12deg); }.illustration .travel-sticker { position: absolute;  }.map { width: 63%; left: 0; top: 3%; transform: rotate(-9deg); }.case { width: 55%; right: 0; bottom: 0; transform: rotate(9deg); }
@media(max-width: 650px) { .compare-banner { grid-template-columns: 1fr; gap: 8px; margin: 24px 0; }.illustration { width: min(58%,160px); }.cta { justify-content: center; } }
@media(prefers-reduced-motion: reduce) { .illustration .travel-sticker,.cta { transition: none; }.map { transform: rotate(-9deg); }.case { transform: rotate(9deg); }.cta:active { transform: none; } }
</style>
