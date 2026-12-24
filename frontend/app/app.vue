<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
import { useCommerceAttribution } from '../composables/useCommerceAttribution'
const commerceRoute = useRoute()
const commerceAttribution = useCommerceAttribution()
onMounted(() => commerceAttribution.capture(commerceRoute.query))
watch(() => commerceRoute.query, query => commerceAttribution.capture(query))

useSeoMeta({
  title: 'Trove — путешествия без лишней суеты',
  description: 'Trove собирает предложения для путешествий, сравнивает цены и помогает забронировать подходящий вариант.',
  ogTitle: 'Trove — путешествия без лишней суеты',
  ogDescription: 'Сравниваем предложения и помогаем найти путешествие, которое подходит именно вам.',
  ogType: 'website',
  twitterCard: 'summary_large_image',
})
</script>
