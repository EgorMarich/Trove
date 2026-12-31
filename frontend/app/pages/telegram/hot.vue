<template><main class="mini-feed"><DealFeed /></main></template>
<script setup lang="ts">
import DealFeed from '../../../features/deals/DealFeed.vue'
definePageMeta({ layout:false })
useHead({title:'Лента туров · Trove'})
</script>
<style scoped>
.mini-feed { max-width:760px; margin:auto }
.mini-feed :deep(.deals) { margin-block:18px }
.mini-feed :deep(h1) { font-size:clamp(28px,7vw,38px) }
.mini-feed :deep(.sticker) { max-width:88px }
</style>
