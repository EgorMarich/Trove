<template>
  <component :is="preview ? 'div' : NuxtLink" ref="root" :to="preview ? undefined : link" :external="!preview && /^https?:/i.test(link)"
    class="campaign-banner" :class="['theme-' + theme, 'align-' + alignment, { 'is-wide': wide, 'is-mobile': mobilePreview }]" @click="click" @pointermove="!preview && motion.move($event)" @pointerleave="motion.reset" @pointercancel="motion.reset">
    <picture v-if="desktop || mobile" class="campaign-image">
      <source v-if="!preview && mobile" media="(max-width: 600px)" :srcset="mobile" />
      <img :src="mobilePreview ? mobile || desktop : desktop || mobile" alt="" loading="lazy" @error="hideImage" />
    </picture>
    <img v-if="sticker" class="campaign-sticker" :src="'/images/' + sticker + '.png'" alt="" loading="lazy" />
    <div class="campaign-copy">
      <span v-if="banner.badge" class="campaign-badge">{{ banner.badge }}</span>
      <h3>{{ banner.title || 'Заголовок баннера' }}</h3>
      <p v-if="banner.subtitle">{{ banner.subtitle }}</p>
      <span class="campaign-cta">{{ banner.cta || 'Подробнее' }} <ArrowRight :size="17" /></span>
    </div>
  </component>
</template>

<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { NuxtLink } from '#components'
import { useApi } from '@composables/useApi'
import { createStickerMotion } from '../../../shared/motion/sticker'
const props = defineProps<{ banner: {
  id?: string; title?: string; subtitle?: string; badge?: string; cta?: string; ctaUrl?: string; imageUrl?: string; mobileImageUrl?: string;
  presentation?: { theme?: string; size?: string; align?: string; sticker?: string; placement?: string }
}; preview?: boolean; mobilePreview?: boolean; placement?: string; viewId?: string; forceWide?: boolean }>()
const safe = (v?: string) => typeof v === 'string' && !/[\\\s\u0000-\u001f]/.test(v) && (/^https?:\/\//i.test(v) || (v.startsWith('/') && !v.startsWith('//'))) ? v : ''
const desktop = computed(() => safe(props.banner.imageUrl))
const mobile = computed(() => safe(props.banner.mobileImageUrl))
const link = computed(() => safe(props.banner.ctaUrl) || '/tours')
const theme = computed(() => ['photo','forest','cream','blue'].includes(props.banner.presentation?.theme || '') ? props.banner.presentation!.theme : 'photo')
const alignment = computed(() => ['left','center','right'].includes(props.banner.presentation?.align || '') ? props.banner.presentation!.align : 'left')
const sticker = computed(() => ['sun','passport','bagage','coctail','sunglasses','map'].includes(props.banner.presentation?.sticker || '') ? props.banner.presentation!.sticker : '')
const wide = computed(() => props.forceWide || props.banner.presentation?.size === 'wide')
const root = ref<any>(null)
const api = useApi()
const motion = createStickerMotion()
let observer: IntersectionObserver | undefined
let impressed = false
const track = (event: string) => {
  if (props.preview || !props.banner.id || !props.viewId) return
  void api('/api/events', { method: 'POST', body: { event, payload: { promotionId: props.banner.id, placement: props.placement || 'automatic', viewId: props.viewId } }, keepalive: true }).catch(() => undefined)
}
const impression = () => { if (!impressed) { impressed = true; track('banner_impression') } }
const click = () => { if (!props.preview) { impressed = true; observer?.disconnect(); track('banner_click') } }
const hideImage = (e: Event) => { (e.target as HTMLImageElement).style.visibility = 'hidden' }
watch([desktop, mobile], () => { const el = root.value?.$el || root.value; const img = el?.querySelector?.('picture img'); if (img) img.style.visibility = '' })
onMounted(() => {
  if (props.preview || typeof IntersectionObserver === 'undefined') return
  const el = root.value?.$el || root.value
  if (!(el instanceof HTMLElement)) return
  observer = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting && e.intersectionRatio >= .5)) { impression(); observer?.disconnect() }
  }, { threshold: .5 })
  observer.observe(el)
})
onBeforeUnmount(() => { observer?.disconnect(); motion.reset() })
</script>

<style scoped lang="scss">
.campaign-banner { position:relative; isolation:isolate; display:flex; align-items:flex-end; min-width:0; min-height:280px; overflow:hidden; padding:26px; border-radius:18px; background:#173c2b; color:#fff!important; text-decoration:none!important; transition:transform .25s ease, box-shadow .25s ease; }
.campaign-banner.is-wide { grid-column:1/-1; min-height:320px; }
.campaign-image,.campaign-image img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
.campaign-image { z-index:-2; }
.campaign-image img { transition:transform .5s ease; }
.campaign-banner::after { content:''; position:absolute; inset:0; z-index:-1; background:linear-gradient(0deg,rgba(10,30,22,.93),rgba(10,30,22,.12)); }
.theme-forest { background:#173c2b; }.theme-blue { background:#145b98; }.theme-cream { background:#ffebc8;color:#173c2b!important; }
.theme-forest .campaign-image,.theme-blue .campaign-image { opacity:.32; }.theme-cream .campaign-image { opacity:.10; }
.theme-cream::after { background:linear-gradient(0deg,#ffebc8,transparent); }
.campaign-copy { max-width:560px; min-width:0; overflow-wrap:anywhere; z-index:1; }
.align-center { justify-content:center; text-align:center; }.align-right { justify-content:flex-end;text-align:right; }
.campaign-badge { display:inline-block; background:#ffc56d; color:#173c2b; padding:5px 10px; border-radius:6px; font-weight:800; font-size:11px; }
h3 { font-family:var(--font-display); font-size:clamp(24px,3vw,36px); letter-spacing:-.04em; line-height:1.08; margin:10px 0; color:inherit; }
.is-wide h3 { font-size:clamp(30px,4vw,48px); } p { margin:0 0 14px; font-size:14px; line-height:1.5; }
.campaign-cta { display:inline-flex; align-items:center; gap:8px; font-weight:800; font-size:14px; background:#fff; color:#173c2b; border-radius:9px; padding:10px 14px; }
.campaign-sticker { position:absolute; top:14px; right:18px; width:min(25%,130px); max-height:120px; object-fit:contain; pointer-events:none; }
.align-right .campaign-sticker { right:auto; left:18px; }
.is-mobile { min-height:340px; padding:18px; }.is-mobile h3{font-size:28px}
@media(hover:hover) { a.campaign-banner:hover { transform:translateY(-4px); box-shadow:0 12px 25px #173c2b22; } a.campaign-banner:hover .campaign-image img { transform:scale(1.045); } }
a.campaign-banner:active { transform:scale(.99); } a.campaign-banner:focus-visible { outline:3px solid #f46a0e; outline-offset:4px; }
@media(max-width:600px) { .campaign-banner,.campaign-banner.is-wide { min-height:290px; padding:18px; } }
@media(prefers-reduced-motion:reduce) { .campaign-banner,.campaign-image img {transition:none;} a.campaign-banner:hover,a.campaign-banner:active,a.campaign-banner:hover .campaign-image img {transform:none;} }
.campaign-sticker { transform: translate(var(--sticker-x,0px),var(--sticker-y,0px)) rotate(var(--sticker-rotate,0deg)); transition: transform .32s cubic-bezier(.2,.8,.2,1); }
.campaign-cta svg { transition: transform .22s ease; }
@media(hover:hover) { a.campaign-banner:hover .campaign-cta svg { transform: translateX(4px); } }
a.campaign-banner:focus-visible .campaign-cta svg { transform: translateX(4px); }
@media(prefers-reduced-motion:reduce) { .campaign-sticker,.campaign-cta svg { transform:none!important; transition:none!important; } }
</style>
