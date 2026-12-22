<template>
  <div class="home">

    <SearchHero @search="goToSearch" />

    <section v-if="automaticPromotions.length" class="page-section promotion-section">
      <div class="trove-container">
        <div class="section-head"><div><span class="section-kicker">{{ t('promotions') }}</span><h2 class="section-title">{{ t('promotion') }}</h2><p class="section-lead">Специальные предложения Trove, которые сейчас доступны.</p></div></div>
        <div class="promotion-grid">
          <CampaignBanner v-for="promo in automaticPromotions" :key="promo.id" :banner="promo" :view-id="viewId" />
        </div>
      </div>
    </section>

    <section class="brand-discovery" aria-label="Идеи для путешествий">
      <div class="trove-container brand-discovery-inner">
        <div class="brand-discovery-copy">
          <span class="brand-eyebrow"><span></span> Путешествия начинаются с идеи</span>
          <h2>Собери впечатления,<br /><em>а не просто чемодан.</em></h2>
          <p>Пляж, новый город или спонтанный маршрут — найди поездку под своё настроение.</p>
          <NuxtLink to="/tours" class="brand-discovery-link">Найти своё направление <ArrowRight :size="17" /></NuxtLink>
        </div>
        <div class="brand-discovery-art" aria-hidden="true">
          <div class="brand-art-orbit brand-art-orbit--one"></div>
          <div class="brand-art-orbit brand-art-orbit--two"></div>
          <img class="brand-art-sun" src="/images/sun.png" alt="" loading="lazy" />
          <img class="brand-art-passport" src="/images/passport.png" alt="" loading="lazy" />
          <img class="brand-art-cocktail" src="/images/coctail.png" alt="" loading="lazy" />
          <span class="brand-art-caption">GO<br />SOMEWHERE</span>
        </div>
      </div>
    </section>

    <template v-for="block in content.blocks" :key="block.id">
      <section v-if="block.type === 'hero' || block.type === 'text'" class="page-section managed-text-section"><div class="trove-container managed-text"><span class="section-kicker">{{ block.data?.eyebrow || 'Trove' }}</span><h2 class="section-title">{{ block.title }}</h2><p class="section-lead">{{ block.subtitle }}</p><NuxtLink v-if="block.data?.ctaUrl" :to="block.data.ctaUrl" class="trove-button trove-button--brand">{{ block.data?.ctaLabel || t('learnMore') }} <ArrowRight :size="18" /></NuxtLink></div></section>
      <section v-else-if="block.type === 'image'" class="page-section managed-image-section"><div class="trove-container"><NuxtLink :to="block.data?.url || '/tours'" class="managed-image"><img :src="block.data?.imageUrl" :alt="block.title || 'Trove'" loading="lazy" @error="fallbackImage" /><div><span class="section-kicker">{{ block.data?.eyebrow || 'Trove' }}</span><h2>{{ block.title }}</h2><p>{{ block.subtitle }}</p></div></NuxtLink></div></section>
      <section v-else-if="block.type === 'promotion' && promotionFor(block.data?.promotionId)" class="page-section promotion-section">
        <div class="trove-container"><CampaignBanner :banner="promotionFor(block.data.promotionId)" :placement="block.id" :view-id="viewId" force-wide /></div>
      </section>
      <section v-else-if="block.type === 'tours'" class="page-section offers-section"><div class="trove-container"><div class="section-head"><div><span class="section-kicker">Trove</span><h2 class="section-title">{{ block.title || t('featured') }}</h2><p class="section-lead">{{ block.subtitle }}</p></div></div><div class="tour-grid"><TourCard v-for="tour in featuredTours.slice(0, Number(block.data?.limit || 3))" :key="tour.id" :tour="tour" /></div></div></section>
      <section v-else-if="block.type === 'guides'" class="page-section guide-section"><div class="trove-container"><div class="section-head"><div><span class="section-kicker">Trove Гид</span><h2 class="section-title">{{ block.title || t('inspiration') }}</h2><p class="section-lead">{{ block.subtitle }}</p></div></div><div class="guide-grid"><article v-for="article in guides.slice(0, Number(block.data?.limit || 3))" :key="article.slug" class="guide-card"><img :src="article.image" :alt="article.title" loading="lazy" @error="fallbackImage" /><div><span>{{ article.tag }} · {{ article.time }}</span><h3>{{ article.title }}</h3><p>{{ article.text }}</p><NuxtLink :to="`/guides/${article.slug}`" class="article-link">{{ t('learnMore') }} <ArrowRight :size="15" /></NuxtLink></div></article></div></div></section>
      <section v-else-if="block.type === 'destinations' && Array.isArray(block.data?.items)" class="page-section destinations-section"><div class="trove-container"><div class="section-head"><div><span class="section-kicker">Trove</span><h2 class="section-title">{{ block.title || t('destinations') }}</h2><p class="section-lead">{{ block.subtitle }}</p></div></div><div class="destination-grid"><NuxtLink v-for="item in block.data.items" :key="item.name" :to="{path:'/tours',query:{destination:item.name}}" class="destination-card" :class="item.size || 'small'"><img :src="item.image" :alt="item.name" loading="lazy" @error="fallbackImage"/><div class="destination-overlay"></div><div class="destination-copy"><span>{{ item.flag }} {{ item.country }}</span><h3>{{ item.name }}</h3><small v-if="item.price">{{ t('from') }} {{ item.price }} ₽</small></div></NuxtLink></div></div></section>
    </template>

    <section class="trust-strip" aria-label="Преимущества Trove">
      <div class="trove-container trust-grid">
        <div><strong>Сравнивай</strong><span>важные условия в одном месте</span></div>
        <div><strong>Выбирай</strong><span>направление и даты под себя</span></div>
        <div><strong>Проверяй</strong><span>цену перед бронированием</span></div>
        <div><strong>Планируй</strong><span>сохраняй понравившиеся поездки</span></div>
      </div>
    </section>

    <section class="page-section destinations-section">
      <div class="trove-container">
        <div class="section-head"><div><span class="section-kicker">Выберите настроение</span><h2 class="section-title">Куда хочется прямо сейчас?</h2><p class="section-lead">Несколько направлений, с которых удобно начать поиск.</p></div><NuxtLink to="/tours" class="text-link">Все направления <ArrowRight :size="17" /></NuxtLink></div>
        <div class="destination-grid">
          <NuxtLink v-for="item in destinations" :key="item.name" :to="{ path:'/tours', query:{ destination:item.name } }" class="destination-card" :class="item.size">
            <img :src="item.image" :alt="item.name" loading="lazy" @error="fallbackImage" /><div class="destination-overlay"></div><div class="destination-copy"><span>{{ item.flag }} {{ item.country }}</span><h3>{{ item.name }}</h3><small>от {{ item.price }} ₽</small></div><span class="destination-arrow"><ArrowUpRight :size="18" /></span>
          </NuxtLink>
        </div>
      </div>
    </section>

    <div class="trove-container featured-tours-shell">
      <FeaturedTours />
    </div>

    <section class="page-section offers-section">
      <div class="trove-container">
        <div class="section-head"><div><span class="section-kicker">Trove подборка</span><h2 class="section-title">Туры, которые стоит открыть</h2><p class="section-lead">Не только цена: рядом рейтинг, питание, перелёт и Trove Score.</p></div><NuxtLink to="/tours" class="text-link">Смотреть все <ArrowRight :size="17" /></NuxtLink></div>
        <div class="tour-grid"><TourCard v-for="tour in featuredTours" :key="tour.id" :tour="tour" /></div>
      </div>
    </section>

    <section v-if="personalizedTours.length" class="page-section personalized-section">
      <div class="trove-container">
        <div class="section-head"><div><span class="section-kicker">Для вас</span><h2 class="section-title">Подобрали с учётом ваших интересов</h2><p class="section-lead">Trove учитывает направления, бюджет и привычную длительность поездок.</p></div><NuxtLink to="/tours" class="text-link">Все туры <ArrowRight :size="17" /></NuxtLink></div>
        <div class="tour-grid"><TourCard v-for="tour in personalizedTours" :key="tour.id" :tour="tour" /></div>
      </div>
    </section>

    <div class="trove-container">
      <SubscribePromo />
    </div>

    <section class="page-section why-section">
      <div class="trove-container why-layout">
        <div class="why-photo"><img src="https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=1200&q=88" alt="Путешествие" loading="lazy" @error="fallbackImage" /><div class="photo-note"><ShieldCheck :size="16" /><span>Проверяем цену<br />перед оплатой</span></div></div>
        <div class="why-copy"><span class="section-kicker">Зачем Trove</span><h2 class="section-title">Меньше сайтов.<br /><em>Больше уверенности.</em></h2><p class="section-lead">Мы собираем предложения в одном интерфейсе, чтобы вы сравнивали то, что действительно влияет на поездку.</p><div class="benefits"><div><b>01</b><section><strong>Сравнение рядом</strong><p>Цена, отель, питание, перелёт и рейтинг — в одной карточке.</p></section></div><div><b>02</b><section><strong>Trove Score</strong><p>Быстрая оценка предложения на основе цены и важных параметров.</p></section></div><div><b>03</b><section><strong>Повторная проверка</strong><p>Перед бронированием ещё раз проверяем цену и доступность.</p></section></div></div><NuxtLink to="/tours" class="trove-button trove-button--brand">Начать поиск <ArrowRight :size="18" /></NuxtLink></div>
      </div>
    </section>

    <section class="page-section hot-section">
      <div class="trove-container hot-panel"><div class="hot-copy"><span class="section-kicker">Горящие предложения</span><h2 class="section-title">Иногда хорошая поездка находится внезапно.</h2><p class="section-lead">Собираем предложения с заметным снижением цены и ограниченной доступностью.</p><NuxtLink to="/hot" class="trove-button trove-button--brand">Смотреть горящие <ArrowRight :size="18" /></NuxtLink></div><div class="hot-photo"><img src="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=88" alt="Пляж" loading="lazy" @error="fallbackImage" /><div><Flame :size="15" /> Обновляем предложения</div></div></div>
    </section>

    <section class="page-section guide-section">
      <div class="trove-container"><div class="section-head"><div><span class="section-kicker">Trove Гид</span><h2 class="section-title">Вдохновение до покупки</h2><p class="section-lead">Короткие материалы о направлениях, районах, сезонах и отелях.</p></div><NuxtLink to="/guides" class="text-link">Открыть гид <ArrowRight :size="17" /></NuxtLink></div><div class="guide-grid"><article v-for="article in guides" :key="article.title" class="guide-card"><img :src="article.image" :alt="article.title" loading="lazy" @error="fallbackImage" /><div><span>{{ article.tag }} · {{ article.time }}</span><h3>{{ article.title }}</h3><p>{{ article.text }}</p><NuxtLink :to="`/guides/${article.slug}`" class="article-link">Читать <ArrowRight :size="15" /></NuxtLink></div></article></div></div>
    </section>

    <section class="final-cta trove-container"><div><span class="section-kicker">Следующая поездка</span><h2>Пусть поиск займёт<br /><em>несколько минут.</em></h2><p>Выберите направление — остальное сравним за вас.</p></div><NuxtLink to="/tours" class="trove-button trove-button--brand">Найти путешествие <ArrowRight :size="18" /></NuxtLink></section>
  </div>
</template>
<script setup lang="ts">
import { ArrowRight, ArrowUpRight, Flame, ShieldCheck } from '@lucide/vue'
import CampaignBanner from '../../features/home/ui/CampaignBanner.vue'
import SubscribePromo from '../../features/home/ui/SubscribePromo.vue'
import SearchHero from '@features/search/ui/SearchHero.vue'
import FeaturedTours from '../../features/recommended/ui/FeaturedTours.vue'
import TourCard from '@entities/tours/ui/cards/TourCard.vue'
import { useTours } from '@composables/useTours'
import { useAuth } from '../../composables/useAuth'
import { usePersonalizedTours } from '@composables/usePersonalizedTours'
import { useHomepageContent } from '../../composables/useHomepageContent'
import { navigateTo } from 'nuxt/app'


const { t } = useI18n()
const { content } = useHomepageContent()
const automaticPromotions = computed(() => (content.value.promotions || []).filter((p:any) => p.presentation?.placement !== 'block'))
const promotionFor = (id:string) => content.value.promotions?.find((p:any) => p.id === id)
const viewId = ref('')
onBeforeMount(() => { viewId.value = globalThis.crypto?.randomUUID?.() || 'view_' + Date.now() + '_' + Math.random().toString(36).slice(2) })
const { featuredTours }=useTours(); const { items: personalizedTours, load: loadPersonalized, trackImpression } = usePersonalizedTours(); const fallback='/images/trove-landscape.svg'; const fallbackImage=(event:Event)=>{const image=event.target as HTMLImageElement;if(!image.src.endsWith(fallback))image.src=fallback}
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
 {name:'Анталья',country:'Турция',flag:'🇹🇷',price:'43 900',size:'large',image:'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1300&q=88'},
 {name:'Дубай',country:'ОАЭ',flag:'🇦🇪',price:'59 800',size:'small',image:'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=900&q=88'},
 {name:'Пхукет',country:'Таиланд',flag:'🇹🇭',price:'68 500',size:'small',image:'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=88'},
 {name:'Стамбул',country:'Турция',flag:'🇹🇷',price:'29 900',size:'wide',image:'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1300&q=88'}
]
const guides=[
 {slug:'warm-sea-autumn',tag:'Направления',time:'7 мин',title:'Куда поехать за тёплым морем осенью?',text:'Погода, пляжи и идеи для спокойного отпуска.',image:'https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=900&q=88'},
 {slug:'istanbul-five-days',tag:'Города',time:'5 мин',title:'Стамбул на пять дней без гонки',text:'Районы, Босфор, кофе и прогулки по городу.',image:'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=900&q=88'},
 {slug:'choose-hotel',tag:'Советы',time:'6 мин',title:'Как выбрать отель и не пожалеть',text:'Что смотреть кроме звёзд и красивой фотографии.',image:'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=88'}
]

</script>
<style scoped lang="scss">
.brand-discovery { position: relative; overflow: hidden; background: #fff8ed; }
.brand-discovery-inner { position: relative; display: grid; grid-template-columns: 1fr .9fr; align-items: center; min-height: 340px; padding-top: 42px; padding-bottom: 42px; }
.brand-discovery-copy { position: relative; z-index: 2; max-width: 600px; }
.brand-eyebrow { display: inline-flex; align-items: center; gap: 9px; color: #536b5c; font-size: 11px; font-weight: 850; letter-spacing: .08em; text-transform: uppercase; }
.brand-eyebrow span { width: 8px; height: 8px; border-radius: 50%; background: #f46a0e; box-shadow: 0 0 0 5px rgba(244,106,14,.13); }
.brand-discovery h2 { margin: 15px 0 12px; color: #183b2b; font-family: var(--font-display); font-size: clamp(34px,4.2vw,56px); line-height: .98; letter-spacing: -.055em; }
.brand-discovery h2 em { color: #f46a0e; font-style: normal; }
.brand-discovery-copy p { max-width: 440px; margin: 0; color: #65756a; font-size: 14px; line-height: 1.65; }
.brand-discovery-link { display: inline-flex; align-items: center; gap: 9px; margin-top: 22px; color: #173c2b!important; text-decoration: none!important; font-size: 13px; font-weight: 900; transition: gap .2s ease, color .2s ease; }
.brand-discovery-link:hover { gap: 14px; color: #f46a0e!important; }
.brand-discovery-art { position: relative; min-height: 260px; }
.brand-art-orbit { position: absolute; left: 50%; top: 50%; border: 1px dashed rgba(23,60,43,.2); border-radius: 50%; transform: translate(-50%,-50%) rotate(-12deg); }
.brand-art-orbit--one { width: 350px; height: 210px; }
.brand-art-orbit--two { width: 270px; height: 290px; transform: translate(-50%,-50%) rotate(28deg); }
.brand-art-sun { position: absolute; width: 142px; left: 14%; top: 1%; transform: rotate(-12deg); filter: drop-shadow(0 14px 18px rgba(35,75,48,.15)); animation: discovery-float 6s ease-in-out infinite; }
.brand-art-passport { position: absolute; width: 128px; right: 15%; top: 12%; transform: rotate(12deg); filter: drop-shadow(0 14px 18px rgba(35,75,48,.17)); animation: discovery-float 7s ease-in-out -2s infinite; }
.brand-art-cocktail { position: absolute; width: 138px; left: 39%; bottom: -3%; transform: rotate(-8deg); filter: drop-shadow(0 14px 18px rgba(35,75,48,.17)); animation: discovery-float 6.5s ease-in-out -1s infinite; }
.brand-art-caption { position: absolute; right: 0; bottom: 10%; display: grid; place-items: center; width: 72px; height: 72px; border-radius: 50%; background: #1d7bc9; color: #fff; font-size: 10px; font-weight: 950; line-height: 1.1; letter-spacing: .12em; text-align: center; transform: rotate(12deg); box-shadow: 0 10px 24px rgba(29,123,201,.24); }
@keyframes discovery-float { 0%,100% { translate: 0 0; } 50% { translate: 0 -10px; } }
.promotion-section{background:#f7f3ed}.promotion-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.promotion-card{position:relative;min-height:300px;overflow:hidden;border-radius:20px;background:var(--forest);color:#fff!important;text-decoration:none!important}.promotion-card{isolation:isolate;transform:translateY(0);transition:transform .28s ease,box-shadow .28s ease}.promotion-card img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .65s cubic-bezier(.2,.7,.2,1)}.promotion-card:hover{transform:translateY(-5px);box-shadow:0 18px 36px rgba(20,45,31,.16)}.promotion-card:hover img{transform:scale(1.055)}.promotion-card:focus-visible{outline:3px solid var(--brand);outline-offset:4px}.promotion-card:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,18,13,.05),rgba(8,18,13,.88))}.promotion-copy{position:absolute;z-index:1;left:22px;right:22px;bottom:22px}.promotion-badge{display:inline-flex;padding:6px 9px;border-radius:999px;background:var(--brand);font-size:10px;font-weight:900;color:#153025}.promotion-copy h3{margin:10px 0 5px;font-family:var(--font-display);font-size:25px;line-height:1.05;letter-spacing:-.04em}.promotion-copy p{margin:0 0 14px;color:#e0e9e3;font-size:12px;line-height:1.5}.promotion-cta{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:900}.managed-text-section{background:#eef2ee}.managed-text{max-width:820px;text-align:center;padding-top:20px;padding-bottom:20px}.managed-text .section-kicker{display:block}.managed-text .section-lead{margin-left:auto;margin-right:auto}.managed-text .trove-button{margin-top:18px}.managed-image-section{background:#fff}.managed-image{position:relative;display:block;min-height:300px;overflow:hidden;border-radius:22px;color:#fff!important;text-decoration:none!important}.managed-image img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.managed-image:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,18,13,.78),rgba(8,18,13,.08))}.managed-image>div{position:relative;z-index:1;max-width:540px;padding:54px}.managed-image h2{margin:8px 0;font-family:var(--font-display);font-size:38px;letter-spacing:-.04em}.managed-image p{color:#e0e9e3;line-height:1.6}

.personalized-section{background:#f7faf7}.personalized-section .tour-grid{margin-top:4px}.trust-strip{background:#fff;border-bottom:1px solid var(--line)}.trust-grid{display:grid;grid-template-columns:repeat(4,1fr)}.trust-grid>div{display:flex;align-items:center;gap:10px;min-height:78px;padding:14px 20px;border-right:1px solid var(--line)}.trust-grid>div:first-child{padding-left:0}.trust-grid>div:last-child{border-right:0}.trust-grid strong{font-family:var(--font-display);font-size:20px;font-weight:800;letter-spacing:-.04em;white-space:nowrap}.trust-grid span{color:var(--muted);font-size:12px;line-height:1.25}.destinations-section{background:#fff}.destination-grid{display:grid;grid-template-columns:1.18fr .82fr .82fr;grid-template-rows:215px 215px;gap:14px}.destination-card{position:relative;overflow:hidden;color:#fff!important;text-decoration:none!important;border-radius:18px;background:#203c30}.destination-card.large{grid-row:span 2}.destination-card.wide{grid-column:span 2}.destination-card img{width:100%;height:100%;display:block;object-fit:cover;transition:transform .5s ease}.destination-card:hover img{transform:scale(1.04)}.destination-overlay{position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,18,13,.03) 25%,rgba(8,18,13,.8) 100%)}.destination-copy{position:absolute;left:20px;right:20px;bottom:18px}.destination-copy>span{font-size:12px;font-weight:700}.destination-copy h3{margin:4px 0 2px;font-family:var(--font-display);font-size:29px;line-height:1;font-weight:800;letter-spacing:-.04em}.destination-copy small{font-size:12px;opacity:.9}.destination-arrow{position:absolute;right:14px;top:14px;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.18);backdrop-filter:blur(8px)}.offers-section{background:#eef2ee}.tour-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.why-section{background:#f7f3ed}.why-layout{display:grid;grid-template-columns:.9fr 1.1fr;gap:48px;align-items:center}.why-photo{position:relative;height:520px;overflow:hidden;border-radius:22px}.why-photo img{width:100%;height:100%;object-fit:cover}.photo-note{position:absolute;left:16px;bottom:16px;display:flex;align-items:flex-start;gap:9px;padding:12px 14px;border-radius:12px;background:#fff;color:var(--ink);box-shadow:var(--shadow-md);font-size:12px;font-weight:800;line-height:1.35}.photo-note svg{color:var(--green);margin-top:1px}.why-copy em,.final-cta em{font-style:normal;color:var(--brand)}.benefits{margin:24px 0}.benefits>div{display:grid;grid-template-columns:35px 1fr;gap:12px;padding:15px 0;border-top:1px solid var(--line)}.benefits>div:last-child{border-bottom:1px solid var(--line)}.benefits b{color:var(--brand);font-family:var(--font-display);font-size:12px}.benefits strong{font-size:14px}.benefits p{margin:3px 0 0;color:var(--muted);font-size:13px;line-height:1.55}.hot-section{background:#fff}.hot-panel{display:grid;grid-template-columns:1fr .92fr;gap:44px;align-items:center;padding:20px;background:var(--forest);color:#fff;border-radius:22px}.hot-copy{padding:26px 26px 26px 28px}.hot-copy .section-kicker{color:#a9d4bc}.hot-copy .section-title{color:#fff;max-width:560px}.hot-copy .section-lead{color:#d4e0d9;margin-bottom:24px}.hot-photo{position:relative;height:360px;overflow:hidden;border-radius:16px}.hot-photo img{width:100%;height:100%;object-fit:cover}.hot-photo>div{position:absolute;left:14px;bottom:14px;display:flex;align-items:center;gap:6px;padding:8px 10px;background:rgba(255,255,255,.92);color:var(--ink);border-radius:9px;font-size:11px;font-weight:800}.guide-section{background:#fff}.guide-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.guide-card{overflow:hidden;background:#fff;border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow-sm)}.guide-card img{width:100%;height:210px;display:block;object-fit:cover}.guide-card>div{padding:18px}.guide-card span{color:var(--green);font-size:11px;font-weight:800}.guide-card h3{margin:8px 0 7px;font-family:var(--font-display);font-size:21px;line-height:1.12;letter-spacing:-.035em}.guide-card p{margin:0 0 14px;color:var(--muted);font-size:13px;line-height:1.6}.article-link{display:inline-flex;align-items:center;gap:6px;color:var(--ink)!important;text-decoration:none!important;font-size:12px;font-weight:800}.final-cta{display:flex;align-items:center;justify-content:space-between;gap:30px;margin-top:50px;margin-bottom:56px;padding:38px 42px;background:#fff;border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow-sm)}.final-cta h2{margin:7px 0 8px;font-family:var(--font-display);font-size:40px;line-height:1.04;letter-spacing:-.045em}.final-cta p{margin:0;color:var(--muted);font-size:14px}@media(max-width:950px){.tour-grid{grid-template-columns:1fr 1fr}.why-layout{grid-template-columns:1fr}.why-photo{height:420px}.hot-panel{grid-template-columns:1fr}.guide-grid{grid-template-columns:1fr 1fr}}@media(max-width:700px){.trust-grid{grid-template-columns:1fr 1fr}.trust-grid>div{border-bottom:1px solid var(--line)}.destination-grid{grid-template-columns:1fr 1fr;grid-template-rows:190px 190px}.destination-card.large{grid-row:span 2}.destination-card.wide{grid-column:span 2}.tour-grid,.guide-grid{grid-template-columns:1fr}.hot-panel{padding:10px}.hot-copy{padding:22px 16px}.hot-photo{height:280px}.final-cta{display:block;padding:30px 24px}.final-cta h2{font-size:34px}.final-cta .trove-button{margin-top:20px;width:100%}}@media(max-width:700px){.brand-discovery-inner{grid-template-columns:1fr;min-height:0;padding-top:38px;padding-bottom:24px}.brand-discovery-copy{max-width:100%}.brand-discovery-art{min-height:220px;margin-top:8px}.brand-art-orbit--one{width:280px;height:170px}.brand-art-orbit--two{width:220px;height:230px}.brand-art-sun{width:112px;left:8%;top:0}.brand-art-passport{width:100px;right:10%;top:4%}.brand-art-cocktail{width:110px;left:38%;bottom:-2%}.brand-art-caption{right:4%;bottom:4%;width:60px;height:60px;font-size:8px}.trust-grid>div{min-height:70px}.trust-grid strong{font-size:16px}}
@media(max-width:500px){.trust-grid{grid-template-columns:1fr 1fr}.trust-grid>div{border-right:0;padding:12px 8px}.trust-grid>div:first-child{padding-left:8px}.trust-grid strong{font-size:15px}.trust-grid span{font-size:11px}.destination-grid{grid-template-columns:1fr;grid-template-rows:210px 170px 170px 210px}.destination-card.large,.destination-card.wide{grid-row:auto;grid-column:auto}.promotion-grid{grid-template-columns:1fr}.promotion-card{min-height:260px}}
@media(prefers-reduced-motion:reduce){.brand-art-sun,.brand-art-passport,.brand-art-cocktail{animation:none!important}.promotion-card,.promotion-card img,.brand-discovery-link{transition:none!important}}
@media(max-width:950px){.promotion-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.promotion-grid{grid-template-columns:1fr}}
</style>
