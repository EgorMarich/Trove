<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
import { useAnalytics } from '../composables/useAnalytics'
import { publicJourneyPath } from '../shared/analytics/journey'
import { useCommerceAttribution } from '../composables/useCommerceAttribution'
const commerceRoute = useRoute()
const commerceAttribution = useCommerceAttribution()
const analytics = useAnalytics()
const captureVisit = () => {
  commerceAttribution.capture(commerceRoute.query)
  if (publicJourneyPath(commerceRoute.path)) void analytics.track('conversion_visit')
}
onMounted(captureVisit)
watch(() => commerceRoute.fullPath, captureVisit)

useSeoMeta({
  title: 'Trove — путешествия без лишней суеты',
  description: 'Trove собирает предложения для путешествий, сравнивает цены и помогает забронировать подходящий вариант.',
  ogTitle: 'Trove — путешествия без лишней суеты',
  ogDescription: 'Сравниваем предложения и помогаем найти путешествие, которое подходит именно вам.',
  ogType: 'website',
  twitterCard: 'summary_large_image',
})
</script>
