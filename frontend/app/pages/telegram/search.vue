<template>
  <main class="mini-search-page">
    <h1>Поиск туров</h1>
    <MiniSearch />
    <NuxtLink v-if="lastCatalog" :to="{path: root + '/tours', query: lastCatalog}" class="trove-button trove-button--light">К последним результатам</NuxtLink>
  </main>
</template>
<script setup lang="ts">
import MiniSearch from '@features/telegram/ui/MiniSearch.vue'
import { miniRoot } from '@features/telegram/model/navigation'
definePageMeta({ layout: false })
const route = useRoute()
const root = computed(() => miniRoot(route.path) ?? '/telegram')
const lastCatalog = useState<Record<string, string | undefined> | null>('trove-mini-catalog-query', () => null)
</script>
<style scoped lang="scss">
.mini-search-page{width:min(640px,100%);margin:auto;padding:14px 16px 28px;display:grid;gap:16px}
h1{font-family:var(--font-display);font-size:30px;line-height:1.1;margin:0;letter-spacing:-.035em}
</style>
