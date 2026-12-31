<template>
  <nav class="mini-nav" aria-label="Навигация Trove Mini App">
    <NuxtLink v-for="tab in tabs" :key="tab.key" :to="tab.to" class="mini-tab" :class="{ active: active === tab.key }" :aria-current="active === tab.key ? 'page' : undefined" @click="feedback">
      <component :is="tab.icon" :size="21" :stroke-width="active === tab.key ? 2.4 : 1.8" />
      <span>{{ tab.title }}</span>
    </NuxtLink>
  </nav>
</template>

<script setup lang="ts">
import { House, Search, Flame, TrendingDown, UserRound } from '@lucide/vue'
import { miniRoot, miniSection } from '../model/navigation'
import { selectionFeedback } from '../model/sdk'
const route = useRoute()
const root = computed(() => miniRoot(route.path) ?? '/telegram')
const active = computed(() => {
  if(route.path.startsWith(root.value+'/tours/')) {
    if (route.query.radar) return 'radar'
    if (route.query.feed) return 'hot'
  }
  return miniSection(route.path)
})
const tabs = computed(() => [
  { key: 'home', title: 'Главная', icon: House, to: root.value },
  { key: 'search', title: 'Поиск', icon: Search, to: root.value + '/search' },
  { key: 'hot', title: 'Лента', icon: Flame, to: root.value + '/hot' },
  { key: 'radar', title: 'Радар', icon: TrendingDown, to: root.value + '/radar' },
  { key: 'profile', title: 'Профиль', icon: UserRound, to: root.value + '/profile' },
])
function feedback() { selectionFeedback() }
</script>

<style scoped lang="scss">
.mini-nav{position:fixed;z-index:100;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,760px);display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-items:stretch;padding:7px max(5px,var(--tg-right)) calc(7px + var(--tg-bottom)) max(5px,var(--tg-left));border-top:1px solid var(--line);background:var(--paper);box-shadow:0 -4px 18px #1020190b}
.mini-tab{min-width:0;min-height:48px;display:grid;align-content:center;justify-items:center;gap:4px;padding:4px 1px;border-radius:10px;color:var(--muted);font-size:10px;font-weight:650;line-height:1.15;text-decoration:none;transition:background .16s, color .16s, transform .16s}
.mini-tab.active{color:var(--forest);background:var(--green-soft);font-weight:800}.mini-tab:active{transform:scale(.94)}
@media(prefers-reduced-motion:reduce){.mini-tab{transition:none}.mini-tab:active{transform:none}}
</style>
