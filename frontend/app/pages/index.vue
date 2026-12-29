<template>
  <div class="home">

    <SearchHero @search="goToSearch" />
    <nav class="shortcuts trove-container" aria-label="Разделы путешествий">
      <NuxtLink to="/hot" class="travel-link">Горящие туры <ArrowRight :size="16"/></NuxtLink>
      <NuxtLink to="/compare" class="travel-link">Сравнение <ArrowRight :size="16"/></NuxtLink>
      <NuxtLink to="/guides" class="travel-link">Гид <ArrowRight :size="16"/></NuxtLink>
    </nav>

    <section v-if="automaticPromotions.length" class="home-section promotion-section">
      <div class="trove-container">
        <div class="section-head"><div><h2 class="travel-heading">{{ t('promotions') }}</h2></div></div>
        <div class="promotion-grid">
          <CampaignBanner v-for="promo in automaticPromotions" :key="promo.id" :banner="promo" :view-id="viewId" />
        </div>
      </div>
    </section>

    <template v-for="block in content.blocks" :key="block.id">
      <section v-if="block.type === 'hero' || block.type === 'text'" class="home-section managed-text-section"><div class="trove-container managed-text"><span class="section-kicker">{{ block.data?.eyebrow }}</span><h2 class="travel-heading">{{ block.title }}</h2><p class="section-lead">{{ block.subtitle }}</p><NuxtLink v-if="block.data?.ctaUrl" :to="block.data.ctaUrl" class="trove-button trove-button--brand">{{ block.data?.ctaLabel || t('learnMore') }} <ArrowRight :size="18" /></NuxtLink></div></section>
      <section v-else-if="block.type === 'image'" class="home-section managed-image-section"><div class="trove-container"><NuxtLink :to="block.data?.url || '/tours'" class="managed-image"><img :src="block.data?.imageUrl" :alt="block.title || 'Trove'" loading="lazy" @error="fallbackImage" /><div><span class="section-kicker">{{ block.data?.eyebrow }}</span><h2>{{ block.title }}</h2><p>{{ block.subtitle }}</p></div></NuxtLink></div></section>
      <section v-else-if="block.type === 'promotion' && promotionFor(block.data?.promotionId)" class="home-section promotion-section">
        <div class="trove-container"><CampaignBanner :banner="promotionFor(block.data.promotionId)" :placement="block.id" :view-id="viewId" force-wide /></div>
      </section>
      <div v-else-if="block.type === 'tours'" class="trove-container">
        <FeaturedTours :items="tours" :loading="loading" :title="block.title || t('featured')"
          :subtitle="block.subtitle" :limit="Number(block.data?.limit || 3)" @retry="loadFeatured"/>
      </div>
      <section v-else-if="block.type === 'guides'" class="home-section guide-section"><div class="trove-container"><div class="section-head"><div><h2 class="travel-heading">{{ block.title || t('inspiration') }}</h2><p class="section-lead">{{ block.subtitle }}</p></div></div><div class="guide-grid"><article v-for="article in guides.slice(0, Number(block.data?.limit || 3))" :key="article.slug" class="guide-card"><img :src="article.image" :alt="article.title" loading="lazy" @error="fallbackImage" /><div><span>{{ article.tag }} · {{ article.time }}</span><h3>{{ article.title }}</h3><p>{{ article.text }}</p><NuxtLink :to="`/guides/${article.slug}`" class="article-link">{{ t('learnMore') }} <ArrowRight :size="15" /></NuxtLink></div></article></div></div></section>
      <section v-else-if="block.type === 'destinations' && Array.isArray(block.data?.items) && block.data.items.length" class="home-section destinations-section"><div class="trove-container"><div class="section-head"><div><h2 class="travel-heading">{{ block.title || t('destinations') }}</h2><p class="section-lead">{{ block.subtitle }}</p></div></div><div class="destination-grid"><NuxtLink v-for="item in block.data.items" :key="item.name" :to="{path:'/tours',query:{destination:item.name}}" class="destination-card" :class="item.size || 'small'"><img :src="item.image" :alt="item.name" loading="lazy" @error="fallbackImage"/><div class="destination-overlay"></div><div class="destination-copy"><span>{{ item.flag }} {{ item.country }}</span><h3>{{ item.name }}</h3></div></NuxtLink></div></div></section>
    </template>

    <section v-if="!hasBlock('destinations')" class="home-section destinations-section">
      <div class="trove-container">
        <div class="section-head"><h2 class="travel-heading">Куда поехать</h2><NuxtLink to="/tours" class="text-link travel-link">Все направления <ArrowRight :size="17" /></NuxtLink></div>
        <div class="destination-grid">
          <NuxtLink v-for="item in destinations" :key="item.name" :to="{ path:'/tours', query:{ destination:item.name } }" class="destination-card" :class="item.size">
            <img :src="item.image" :alt="item.name" loading="lazy" @error="fallbackImage" /><div class="destination-overlay"></div><div class="destination-copy"><span>{{ item.flag }} {{ item.country }}</span><h3>{{ item.name }}</h3></div><span class="destination-arrow"><ArrowUpRight :size="18" /></span>
          </NuxtLink>
        </div>
      </div>
    </section>

    <div v-if="!hasBlock('tours')" class="trove-container">
      <FeaturedTours :items="tours" :loading="loading" @retry="loadFeatured" />
    </div>

    <section v-if="personalizedTours.length" class="home-section personalized-section">
      <div class="trove-container">
        <div class="section-head"><div><h2 class="travel-heading">Туры для вас</h2></div><NuxtLink to="/tours" class="text-link travel-link">Все туры <ArrowRight :size="17" /></NuxtLink></div>
        <div class="tour-grid"><TourCard v-for="tour in personalizedTours" :key="tour.id" :tour="tour" /></div>
      </div>
    </section>

    <div class="trove-container">
      <CompareTripBanner />
    </div>

    <section v-if="!hasBlock('guides')" class="home-section guide-section">
      <div class="trove-container"><div class="section-head"><div><h2 class="travel-heading">Гид по направлениям</h2></div><NuxtLink to="/guides" class="text-link travel-link">Открыть гид <ArrowRight :size="17" /></NuxtLink></div><div class="guide-grid"><article v-for="article in guides" :key="article.title" class="guide-card"><img :src="article.image" :alt="article.title" loading="lazy" @error="fallbackImage" /><div><span>{{ article.tag }} · {{ article.time }}</span><h3>{{ article.title }}</h3><p>{{ article.text }}</p><NuxtLink :to="`/guides/${article.slug}`" class="article-link">Читать <ArrowRight :size="15" /></NuxtLink></div></article></div></div>
    </section>

  </div>
</template>
<script setup lang="ts">
import { ArrowRight, ArrowUpRight } from '@lucide/vue'
import CampaignBanner from '../../features/home/ui/CampaignBanner.vue'
import CompareTripBanner from '../../features/home/ui/CompareTripBanner.vue'
import SearchHero from '@features/search/ui/SearchHero.vue'
import FeaturedTours from '../../features/recommended/ui/FeaturedTours.vue'
import TourCard from '@entities/tours/ui/cards/TourCard.vue'
import { useTours } from '@composables/useTours'
import { usePersonalizedTours } from '@composables/usePersonalizedTours'
import { useHomepageContent } from '../../composables/useHomepageContent'
import { navigateTo } from 'nuxt/app'


const { t } = useI18n()
const { content } = useHomepageContent()
const automaticPromotions = computed(() => (content.value.promotions || []).filter((p:any) => p.presentation?.placement !== 'block'))
const promotionFor = (id:string) => content.value.promotions?.find((p:any) => p.id === id)
const viewId = ref('')
onBeforeMount(() => { viewId.value = globalThis.crypto?.randomUUID?.() || 'view_' + Date.now() + '_' + Math.random().toString(36).slice(2) })
const { tours, loading, search } = useTours()
const loadFeatured = () => search({ sort:'recommended', page:1, limit:12 })
onMounted(loadFeatured)
const { items: personalizedTours, load: loadPersonalized, trackImpression } = usePersonalizedTours()
const hasBlock = (type:string) => content.value.blocks?.some((block:any) =>
  block.type === type && (type !== 'destinations' || block.data?.items?.length))
function fallbackImage(event:Event) {
  const img = event.target as HTMLImageElement
  if (img.classList.contains('fallback')) return
  img.classList.add('fallback')
  img.src = '/images/map.png'
}
const goToSearch = (payload: {
  countryIds: number[]
  departure: string
  date: string
  dateTo: string
  guests: number
  children: number
}) => {
  const query: Record<string, string> = {
    departure: payload.departure,
    guests: String(payload.guests),
  }
  if (payload.countryIds.length) query.countryIds = payload.countryIds.join(',')
  if (payload.date) query.dateFrom = payload.date
  if (payload.dateTo) query.dateTo = payload.dateTo
  if (payload.children) query.children = String(payload.children)

  return navigateTo({ path: '/tours', query })
}
onMounted(async()=>{ const items=await loadPersonalized({limit:3}); await Promise.all(items.map((item)=>trackImpression(item.id,'home_for_you'))) })
const destinations=[
 {name:'Анталья',country:'Турция',flag:'🇹🇷',size:'large',image:'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1300&q=88'},
 {name:'Дубай',country:'ОАЭ',flag:'🇦🇪',size:'small',image:'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=900&q=88'},
 {name:'Пхукет',country:'Таиланд',flag:'🇹🇭',size:'small',image:'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=88'},
 {name:'Стамбул',country:'Турция',flag:'🇹🇷',size:'wide',image:'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1300&q=88'}
]
const guides=[
 {slug:'warm-sea-autumn',tag:'Направления',time:'7 мин',title:'Куда поехать за тёплым морем осенью?',text:'Погода, пляжи и идеи для спокойного отпуска.',image:'https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=900&q=88'},
 {slug:'istanbul-five-days',tag:'Города',time:'5 мин',title:'Стамбул на пять дней без гонки',text:'Районы, Босфор, кофе и прогулки по городу.',image:'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=900&q=88'},
 {slug:'choose-hotel',tag:'Советы',time:'6 мин',title:'Как выбрать отель и не пожалеть',text:'Что смотреть кроме звёзд и красивой фотографии.',image:'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=88'}
]

</script>

<style scoped>
.home-section { margin-block:var(--journey-gap) }
.section-head { display:flex; flex-wrap:wrap; gap:8px 18px; margin-bottom:20px }
.shortcuts { display:flex; align-items:center; gap:clamp(16px,4vw,48px); border-bottom:1px solid var(--line-strong); padding-block:8px }
.shortcuts a,.article-link { display:inline-flex; align-items:center; gap:8px; min-height:44px; font-size:14px; color:var(--ink); text-decoration:none; font-weight:650 }
.shortcuts a:hover,.article-link:hover { text-decoration:underline; text-underline-offset:4px }
.promotion-grid,.tour-grid,.guide-grid,.destination-grid { display:grid; gap:20px; grid-template-columns:repeat(3,minmax(0,1fr)) }
.destination-grid { grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px }
.destination-card,.managed-image {
  display:block; position:relative; isolation:isolate; overflow:hidden; color:white; background:var(--journey-forest);
  text-decoration:none; border-radius:var(--journey-radius); min-height:220px; aspect-ratio:1.04;
}
.destination-card img,.managed-image img,.destination-overlay,.managed-image::after { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:-2 }
.destination-overlay,.managed-image::after { content:''; background:linear-gradient(transparent 25%,#07140cbe); z-index:-1 }
.destination-copy,.managed-image>div { position:absolute; bottom:0; padding:20px; overflow-wrap:anywhere; color:white }
.destination-copy span,.guide-card span { font-size:13px }
.destination-copy h3,.managed-image h2 { font:750 clamp(22px,2vw,28px)/1.15 var(--font-display); margin:4px 0 0; letter-spacing:-.03em }
.destination-arrow { position:absolute; right:14px; top:14px; color:white; filter:drop-shadow(0 1px 3px #0006) }
.managed-image { aspect-ratio:auto; min-height:310px }
.managed-image .section-kicker { color:white }
.managed-text a { margin-top:14px }
.guide-card { min-width:0; position:relative }
.guide-card img { width:100%; aspect-ratio:1.65; object-fit:cover; display:block; margin-bottom:14px; border-radius:var(--journey-radius) }
.guide-card p,.guide-card span { color:var(--ink-2) }
.guide-card h3 { font:750 21px/1.22 var(--font-display); margin:6px 0; letter-spacing:-.025em }
.guide-card p { margin:0; font-size:14px }
.article-link::after { content:''; position:absolute; inset:0 }
.home-section img.fallback { object-fit:contain; padding:12% 16% 22%; background:var(--journey-forest) }
.guide-card img.fallback { padding:6%; background:var(--surface-2) }
@media(hover:hover) and (prefers-reduced-motion:no-preference) {
  .destination-card img,.managed-image img { transition:transform .55s var(--journey-settle) }
  .destination-card:hover img,.managed-image:hover img { transform:scale(1.045) }
}
@media(max-width:980px) {
  .tour-grid,.destination-grid,.promotion-grid { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .destination-card { aspect-ratio:1.65; min-height:160px }
}
@media(max-width:700px) {
  .tour-grid,.promotion-grid,.guide-grid { grid-template-columns:minmax(0,1fr) }
  .destination-grid { gap:9px }
  .destination-card { aspect-ratio:.96; min-height:140px }
  .destination-copy { padding:12px }
  .destination-copy h3 { font-size:20px }
  .destination-copy span { font-size:12px }
  .shortcuts { justify-content:space-between; gap:6px }
  .shortcuts a { font-size:13px }
  .shortcuts svg { display:none }
  .guide-card { display:grid; grid-template-columns:30% minmax(0,1fr); align-items:start; gap:14px }
  .guide-card img { aspect-ratio:1; margin:0; border-radius:10px }
  .guide-card h3 { font-size:17px }
  .guide-card span { font-size:12px }
  .guide-card p { display:none }
  .article-link { min-height:24px; font-size:13px }
}
</style>
