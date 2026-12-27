<template><SearchHero mini @search="submit" /></template>
<script setup lang="ts">
import SearchHero from '../../search/ui/SearchHero.vue'
import { miniRoot } from '../model/navigation'
import { selectionFeedback } from '../model/sdk'
import { buildCatalogQuery, parseCatalogQuery } from '../../filters/model/catalogQuery'
const route = useRoute()
function submit(payload: {countryIds: number[]; departure: string; date: string; dateTo: string; guests: number; children: number}) {
  const filters = parseCatalogQuery({
    countryIds: payload.countryIds.join(','), departure: payload.departure,
    dateFrom: payload.date, dateTo: payload.dateTo, guests: String(payload.guests), children: String(payload.children),
  })
  selectionFeedback()
  return navigateTo({ path: (miniRoot(route.path) ?? '/telegram') + '/tours', query: buildCatalogQuery(filters) })
}
</script>
