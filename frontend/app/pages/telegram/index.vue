<template>
  <main class="mini-home">
    <header class="mini-welcome">
      <div>
        <p>{{ firstName ? 'Привет, ' + firstName + '!' : 'Привет, путешественник!' }}</p>
        <h1>Куда<br />летим?</h1>
        <p>Перелёт, отель и отдых — в одном туре.</p>
      </div>
      <img class="welcome-sun" src="/images/sun.png" alt="" aria-hidden="true" />
      <img class="welcome-bag" src="/images/bagage.png" alt="" aria-hidden="true" />
    </header>
    <MiniSearch />
    <MiniMatches v-if="auth.user.value" :key="auth.user.value.id" :root="root" />
    <NuxtLink class="feed-entry" :to="root+'/hot'" @click="selectionFeedback">
      <Flame :size="21"/><span>Горящие туры и снижение цен</span><ArrowUpRight :size="18"/>
    </NuxtLink>
    <div class="mini-banners">
      <NuxtLink :to="root + '/radar'" class="mini-banner radar-banner" @click="selectionFeedback">
        <span><span class="banner-kicker">Trove Radar</span><strong>Цена может стать ниже</strong><small>Следи за выбранным туром</small></span>
        <TravelSticker name="sunglasses" class="banner-art" />
        <ArrowUpRight :size="20" class="banner-arrow" />
      </NuxtLink>
      <NuxtLink :to="root + '/compare'" class="mini-banner compare-banner" @click="selectionFeedback">
        <span><span class="banner-kicker">Сравнение</span><strong>Найди свой вариант</strong><small>Сравни до трёх предложений</small></span>
        <TravelSticker name="passport" class="banner-art" />
        <ArrowUpRight :size="20" class="banner-arrow" />
      </NuxtLink>
    </div>
    <MiniPicks v-if="auth.user.value" :key="auth.user.value.id" :root="root" />
  </main>
</template>

<script setup lang="ts">
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'
import MiniMatches from '@features/telegram/ui/MiniMatches.vue'
import { ArrowUpRight, Flame } from '@lucide/vue'
import { useAuth } from '@composables/useAuth'
import MiniPicks from '@features/telegram/ui/MiniPicks.vue'
import MiniSearch from '@features/telegram/ui/MiniSearch.vue'
import { miniRoot } from '@features/telegram/model/navigation'
import { selectionFeedback } from '@features/telegram/model/sdk'
definePageMeta({ layout: false })
const auth = useAuth(), route = useRoute()
const root = computed(() => miniRoot(route.path) ?? '/telegram')
const firstName = computed(() => auth.user.value?.firstName)
</script>

<style scoped lang="scss">
.feed-entry{display:flex;align-items:center;gap:10px;padding:14px 12px;color:var(--ink);font-weight:750;font-size:15px;text-decoration:none;border-block:1px solid var(--line)}.feed-entry span{flex:1}
.mini-home{width:min(640px,100%);margin:0 auto;padding:10px 16px 24px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.mini-welcome{position:relative;isolation:isolate;min-height:218px;display:flex;align-items:flex-start;overflow:hidden;padding:22px;border-radius:18px;background:#d8f49b;color:#152a11}
.mini-welcome > div{position:relative;z-index:2;max-width:67%;min-width:0}.mini-welcome p{margin:0;font-size:13px;font-weight:650;line-height:1.45;overflow-wrap:anywhere}.mini-welcome h1{margin:10px 0 12px;font-family:var(--font-display);font-size:clamp(38px,12vw,62px);font-weight:850;line-height:.96;letter-spacing:-.06em}
.welcome-bag,.welcome-sun{position:absolute;background:transparent;object-fit:contain;pointer-events:none;filter:drop-shadow(0 6px 6px #152a1120)}.welcome-bag{width:44%;max-width:180px;right:-5px;bottom:1px;transform:rotate(8deg);animation:mini-float 5s ease-in-out infinite}.welcome-sun{width:23%;max-width:90px;right:9px;top:8px;animation:mini-float 6s ease-in-out -1s infinite}
.mini-banners{display:grid;grid-template-columns:1fr;gap:10px}.mini-banner{position:relative;overflow:hidden;isolation:isolate;min-height:122px;display:flex;align-items:center;padding:17px;border-radius:15px;text-decoration:none;transition:transform .18s,background .18s}.mini-banner>span{display:grid;gap:4px;position:relative;z-index:1;max-width:72%}.mini-banner strong{font-family:var(--font-display);font-size:19px;font-weight:800;line-height:1.1;letter-spacing:-.035em}.mini-banner small{font-size:11px;line-height:1.25;color:inherit;opacity:.85}.banner-kicker{font-size:10px;font-weight:800}.mini-banner .banner-art{position:absolute;width:27%;max-width:110px;right:12px;bottom:-2px;background:none;object-fit:contain;transform:rotate(-8deg)}.banner-arrow{position:absolute;top:12px;right:12px;z-index:2}.mini-banner:active{transform:scale(.985)}.mini-banner:active .banner-art,.mini-banner:hover .banner-art{transform:translateY(-5px) rotate(3deg)}.radar-banner{background:#e8f6f0;color:#153b2a}.compare-banner{background:#fff0ec;color:#733a25}
@keyframes mini-float{0%,100%{translate:0 0}50%{translate:0 -5px}}
@media(min-width:550px){.mini-banners{grid-template-columns:1fr 1fr}.mini-banner{min-height:148px}}
@media(prefers-reduced-motion:reduce){.welcome-bag,.welcome-sun{animation:none}.mini-banner,.mini-banner .banner-art{transition:none}.mini-banner:active{transform:none}}
</style>
