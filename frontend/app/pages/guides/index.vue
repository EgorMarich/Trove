<template>
  <div class="guides-page">
    <section class="guide-hero">
      <div class="trove-container guide-hero-grid">
        <div>
          <span class="section-kicker">Trove Гид</span>
          <h1>Сначала вдохновение.<br /><em>Потом билеты.</em></h1>
          <p>Гайды по направлениям, районам, сезонам и отелям — коротко, красиво и без туристического шума.</p>
          <div class="guide-pills">
            <span>Направления</span><span>Города</span><span>Отели</span><span>Советы</span>
          </div>
        </div>
        <div class="hero-photo">
          <img
            src="https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=1200&q=85"
            alt="Путешествие"
            @error="fallbackImage"
          />
          <div class="floating-note">
            <Sparkles :size="16" />
            <div><b>Новые материалы</b><small>каждую неделю</small></div>
          </div>
        </div>
      </div>
    </section>

    <section class="page-section">
      <div class="trove-container">
        <div class="section-head">
          <div>
            <span class="section-kicker">Избранное</span>
            <h2 class="section-title">С чего начать</h2>
          </div>
          <span class="count">12 материалов</span>
        </div>
        <div class="featured-grid">
          <article class="featured">
            <img
              src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1400&q=85"
              alt="Море"
              @error="fallbackImage"
            />
            <div>
              <span>Направления · 7 мин</span>
              <h2>Куда поехать за тёплым морем осенью?</h2>
              <p>Погода, пляжи и идеи для спокойного отпуска — без длинного списка достопримечательностей.</p>
              <NuxtLink to="/guides/warm-sea-autumn">Читать статью <ArrowRight :size="15" /></NuxtLink>
            </div>
          </article>
          <article class="secondary">
            <img
              src="https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=900&q=85"
              alt="Стамбул"
              @error="fallbackImage"
            />
            <div>
              <span>Города · 5 мин</span>
              <h3>Стамбул на пять дней без гонки</h3>
              <p>Районы, Босфор, кофе и прогулки.</p>
              <NuxtLink to="/guides/istanbul-five-days">Читать <ArrowRight :size="15" /></NuxtLink>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="page-section articles-section">
      <div class="trove-container">
        <div class="section-head">
          <div>
            <span class="section-kicker">Рекомендованные</span>
            <h2 class="section-title">Ещё идеи для поездки</h2>
            <p class="section-lead">Подобрали материалы, которые помогают выбрать направление до покупки.</p>
          </div>
          <div v-if="articles.length > visibleCount" class="carousel-controls">
            <button
              type="button"
              aria-label="Предыдущий материал"
              :disabled="activeIndex <= 0"
              @click="moveCarousel(-1)"
            >
              <ArrowLeft :size="17" />
            </button>
            <button
              type="button"
              aria-label="Следующий материал"
              :disabled="activeIndex >= pageCount - 1"
              @click="moveCarousel(1)"
            >
              <ArrowRight :size="17" />
            </button>
          </div>
        </div>

        <div
          v-if="articles.length > visibleCount"
          ref="carousel"
          class="article-carousel"
          @scroll="onScroll"
        >
          <article v-for="article in articles" :key="article.title" class="carousel-card">
            <img :src="article.image" :alt="article.title" @error="fallbackImage" />
            <div>
              <span>{{ article.tag }} · {{ article.time }}</span>
              <h3>{{ article.title }}</h3>
              <p>{{ article.text }}</p>
              <NuxtLink :to="`/guides/${article.slug}`" class="card-link">
                Открыть <ArrowRight :size="15" />
              </NuxtLink>
            </div>
          </article>
        </div>

        <div v-else class="article-grid">
          <article v-for="article in articles" :key="article.title">
            <img :src="article.image" :alt="article.title" @error="fallbackImage" />
            <div>
              <span>{{ article.tag }} · {{ article.time }}</span>
              <h3>{{ article.title }}</h3>
              <p>{{ article.text }}</p>
              <NuxtLink :to="`/guides/${article.slug}`" class="card-link">
                Открыть <ArrowRight :size="15" />
              </NuxtLink>
            </div>
          </article>
        </div>

        <div
          v-if="articles.length > visibleCount"
          class="carousel-dots"
          aria-label="Навигация по материалам"
        >
          <button
            v-for="(_, index) in pageCount"
            :key="index"
            type="button"
            :class="{ active: index === activeIndex }"
            :aria-label="`Страница ${index + 1}`"
            :aria-current="index === activeIndex ? 'true' : undefined"
            @click="goTo(index)"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ArrowRight, Sparkles } from '@lucide/vue'
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useApi } from '../../../composables/useApi'

const fallback = '/images/trove-landscape.svg'
const fallbackImage = (event: Event) => {
  const image = event.target as HTMLImageElement
  if (image.src !== fallback) image.src = fallback
}

const carousel = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
const pageCount = ref(1)
const visibleCount = ref(3)

let rafId = 0
let resizeTimer: ReturnType<typeof setTimeout> | undefined
let programmatic = false
let programmaticTimer: ReturnType<typeof setTimeout> | undefined

const recalcCarousel = () => {
  if (!carousel.value) return
  const cards = Array.from(carousel.value.children) as HTMLElement[]
  if (!cards.length) { pageCount.value = 1; return }

  const style = getComputedStyle(carousel.value)
  const gap = parseFloat(style.columnGap || style.gap || '18') || 18
  const cardWidth = cards[0].getBoundingClientRect().width
  const containerWidth = carousel.value.clientWidth

  const visible = Math.max(1, Math.floor((containerWidth + gap) / (cardWidth + gap)))
  visibleCount.value = visible
  pageCount.value = Math.max(1, Math.ceil(cards.length / visible))
  activeIndex.value = Math.min(activeIndex.value, pageCount.value - 1)
}

const goTo = (page: number) => {
  if (!carousel.value) return
  recalcCarousel()
  const cards = Array.from(carousel.value.children) as HTMLElement[]
  const index = Math.min(page * visibleCount.value, cards.length - 1)
  const target = cards[index]
  if (!target) return

  programmatic = true
  clearTimeout(programmaticTimer)
  activeIndex.value = page
  carousel.value.scrollTo({
    left: target.offsetLeft - carousel.value.offsetLeft,
    behavior: 'smooth',
  })
  programmaticTimer = setTimeout(() => { programmatic = false }, 500)
}

const moveCarousel = (delta: number) => {
  goTo(Math.min(Math.max(activeIndex.value + delta, 0), pageCount.value - 1))
}

const updateActive = () => {
  if (!carousel.value) return
  if (programmatic) return

  const left = carousel.value.scrollLeft
  const cards = Array.from(carousel.value.children) as HTMLElement[]
  if (!cards.length) return

  let nearest = 0
  let minDist = Infinity
  cards.forEach((card, i) => {
    const dist = Math.abs(card.offsetLeft - carousel.value!.offsetLeft - left)
    if (dist < minDist) { minDist = dist; nearest = i }
  })

  const page = Math.floor(nearest / visibleCount.value)
  activeIndex.value = Math.min(page, pageCount.value - 1)
}

const onScroll = () => {
  cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(updateActive)
}

const onResize = () => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => { recalcCarousel(); updateActive() }, 150)
}

onMounted(() => {
  window.addEventListener('resize', onResize)
  nextTick(() => { recalcCarousel(); updateActive() })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  cancelAnimationFrame(rafId)
  clearTimeout(resizeTimer)
  clearTimeout(programmaticTimer)
})

const articles = ref([
  {
    slug: 'choose-hotel',
    tag: 'Советы',
    time: '6 мин',
    title: 'Как выбрать отель и не пожалеть',
    text: 'Что смотреть кроме звёзд и красивой фотографии.',
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=85',
  },
  {
    slug: 'warm-sea-autumn',
    tag: 'Направления',
    time: '8 мин',
    title: 'Турция: море, которое не надоедает',
    text: 'Когда ехать, какой регион выбрать и кому что подойдёт.',
    image: 'https://images.unsplash.com/photo-1534777367038-9404f45b8693?auto=format&fit=crop&w=900&q=85',
  },
  {
    slug: 'dubai-without-rush',
    tag: 'Города',
    time: '5 мин',
    title: 'Дубай без гонки за достопримечательностями',
    text: 'Как совместить море, город и пару красивых вечеров.',
    image: 'https://images.unsplash.com/photo-1642577784769-527a61364162?auto=format&fit=crop&w=900&q=85',
  },
  {
    slug: 'hotel-by-the-sea',
    tag: 'Советы',
    time: '4 мин',
    title: 'Как понять, что отель действительно у моря',
    text: 'Разбираемся с первой линией, пляжем и тем, что скрывается за красивым видом.',
    image: 'https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=900&q=85',
  },
])

const api = useApi()
try {
  const remote = await api<{ items: any[] }>('/api/guides')
  const existing = new Set(articles.value.map((item) => item.slug))
  for (const item of remote.items) {
    if (existing.has(item.slug)) continue
    articles.value.push({
      slug: item.slug,
      tag: 'Trove Гид',
      time: '6 мин',
      title: item.title,
      text: item.excerpt || '',
      image: item.cover_url || fallback,
    })
  }
} catch {}

onMounted(() => {
  nextTick(() => { recalcCarousel(); updateActive() })
})
</script>

<style scoped lang="scss">
.guide-hero{background:#eef2ee;border-bottom:1px solid var(--line);padding:58px 0 46px}
.guide-hero-grid{display:grid;grid-template-columns:1fr .88fr;gap:54px;align-items:center}
.guide-hero h1{margin:14px 0 18px;font-family:var(--font-display);font-size:clamp(48px,5.5vw,74px);line-height:.98;font-weight:800;letter-spacing:-.06em}
.guide-hero h1 em{font-style:normal;color:var(--brand)}
.guide-hero p{max-width:610px;margin:0;color:var(--ink-2);font-size:17px;line-height:1.65}
.guide-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:25px}
.guide-pills span{padding:9px 12px;border:1px solid var(--line);border-radius:9px;background:#fff;color:var(--ink-2);font-size:12px;font-weight:800}
.hero-photo{height:410px;position:relative;overflow:hidden;border-radius:22px}
.hero-photo img{width:100%;height:100%;display:block;object-fit:cover}
.floating-note{position:absolute;left:16px;bottom:16px;display:flex;align-items:center;gap:8px;padding:11px 13px;background:#fff;border:1px solid var(--line);border-radius:11px;box-shadow:var(--shadow-md)}
.floating-note svg{color:var(--brand)}
.floating-note b,.floating-note small{display:block}
.floating-note b{font-size:12px}
.floating-note small{margin-top:2px;color:var(--muted);font-size:10px}
.count{color:var(--muted);font-size:12px}
.featured-grid{display:grid;grid-template-columns:1.35fr .8fr;gap:18px}
.featured,.secondary{overflow:hidden;background:#fff;border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-sm)}
.featured>img{width:100%;height:360px;display:block;object-fit:cover}
.featured>div{padding:24px}
.featured span,.secondary span,.article-grid span,.carousel-card span{color:var(--green);font-size:11px;font-weight:800}
.featured h2{margin:9px 0 8px;font-family:var(--font-display);font-size:32px;line-height:1.08;letter-spacing:-.04em}
.featured p,.secondary p,.article-grid p,.carousel-card p{margin:0 0 14px;color:var(--muted);font-size:14px;line-height:1.6}
.featured a,.secondary a,.article-grid a,.carousel-card a{
  display:inline-flex;align-items:center;gap:6px;
  margin-top:8px;padding:9px 14px;
  border-radius:10px;border:1px solid var(--line-strong);
  background:var(--paper);color:var(--ink)!important;text-decoration:none!important;
  font-size:12px;font-weight:800;
  transition:background .2s,border-color .2s,color .2s;
}
.featured a:hover,.secondary a:hover,.article-grid a:hover,.carousel-card a:hover{
  background:var(--brand);border-color:var(--brand);color:#fff!important;
}
.featured a{padding:10px 16px;font-size:13px}
.secondary img{width:100%;height:220px;display:block;object-fit:cover}
.secondary>div{padding:21px}
.secondary h3{margin:8px 0 7px;font-family:var(--font-display);font-size:24px;line-height:1.1;letter-spacing:-.035em}
.articles-section{background:#eef2ee}
.article-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.article-grid article,.carousel-card{overflow:hidden;background:#fff;border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-sm)}
.article-grid img,.carousel-card img{width:100%;height:210px;display:block;object-fit:cover}
.article-grid article>div,.carousel-card>div{padding:19px}
.article-grid h3,.carousel-card h3{margin:8px 0 6px;font-family:var(--font-display);font-size:21px;line-height:1.12;letter-spacing:-.035em}
.article-grid p,.carousel-card p{min-height:44px}
.carousel-controls{display:flex;gap:7px}
.carousel-controls button{
  display:grid;place-items:center;width:40px;height:40px;
  border:1px solid var(--line-strong);border-radius:10px;
  background:#fff;color:var(--ink);cursor:pointer;
  transition:background .2s,opacity .2s;
}
.carousel-controls button:hover:not(:disabled){background:var(--surface)}
.carousel-controls button:disabled{opacity:.35;cursor:not-allowed}
.article-carousel{
  display:grid;
  grid-auto-flow:column;
  grid-auto-columns:calc((100% - 36px)/3);
  gap:18px;
  overflow-x:auto;
  padding:3px 0 12px;
  scroll-snap-type:x mandatory;
  scroll-padding-inline:0;
  scrollbar-width:none;
  -ms-overflow-style:none;
}
.article-carousel::-webkit-scrollbar{display:none}
.carousel-card{scroll-snap-align:start;min-width:0}
.carousel-dots{display:flex;justify-content:center;gap:6px;margin-top:14px}
.carousel-dots button{
  width:7px;height:7px;padding:0;border:0;border-radius:50%;
  background:var(--line-strong);cursor:pointer;
  transition:width .22s var(--ease),background-color .22s var(--ease);
}
.carousel-dots button.active{width:20px;border-radius:999px;background:var(--brand)}
@media(max-width:850px){
  .guide-hero-grid{grid-template-columns:1fr;gap:35px}
  .hero-photo{height:350px}
  .featured-grid{grid-template-columns:1fr}
  .article-grid{grid-template-columns:1fr 1fr}
  .article-carousel{grid-auto-columns:calc((100% - 18px)/2)}
}
@media(max-width:600px){
  .guide-hero h1{font-size:49px}
  .article-grid{grid-template-columns:1fr}
  .article-carousel{grid-auto-columns:86%}
  .featured>img{height:260px}
  .carousel-controls{margin-top:14px}
}
</style>