<template>
  <div class="account journey-ui" lang="ru">
    <div v-if="!user" class="waiting" role="status">Открываем личный кабинет…</div>
    <template v-else>
      <aside class="rail" @keydown.esc="closeMenu">
        <button type="button" class="identity" @click="showProfile(true)">
          <span class="avatar">{{ initials }}</span>
          <span><strong>{{ fullName }}</strong><small>Мой профиль</small></span>
          <ChevronRight :size="17" />
        </button>
        <button type="button" ref="menuButton" class="menu" :aria-expanded="menuOpen" aria-controls="account-nav" @click="menuOpen=!menuOpen">
          {{ menuOpen ? 'Свернуть' : 'Разделы' }} <ChevronDown :size="16" />
        </button>
        <nav id="account-nav" aria-label="Личный кабинет" :class="{expanded: menuOpen}">
          <button type="button" :aria-current="!profileOpen ? 'page' : undefined" @click="showProfile(false)"><LayoutGrid/>Обзор</button>
          <NuxtLink to="/account/bookings"><BriefcaseBusiness/>Мои поездки</NuxtLink>
          <NuxtLink to="/favorites"><Heart/>Избранное<span v-if="info && info.favorites.length">{{ info.favorites.length }}</span></NuxtLink>
          <NuxtLink to="/account/radar"><Radar/>Радар<span v-if="radar && (radar.unread || radar.smartUnread)" class="count">{{ radar.unread + (radar.smartUnread || 0) }}</span></NuxtLink>
          <hr>
          <button type="button" :aria-current="profileOpen ? 'page' : undefined" @click="showProfile(true)"><UserRound/>Профиль</button>
          <NuxtLink to="/account/communications"><Bell/>Уведомления</NuxtLink>
          <NuxtLink v-if="telegramEnabled" to="/account/telegram"><Send/>Telegram</NuxtLink>
          <button type="button" class="logout" @click="logout"><LogOut/>Выйти</button>
        </nav>
      </aside>

      <section ref="content" class="workspace" tabindex="-1">
        <div v-if="profileOpen" class="travel-reveal">
          <button type="button" class="back" @click="showProfile(false)"><ArrowLeft :size="16"/>К обзору</button>
          <h1 class="travel-title">Мой профиль</h1>
          <dl class="contacts">
            <div><dt>Имя</dt><dd>{{ fullName }}</dd></div>
            <div><dt>Почта</dt><dd>{{ user.email || 'Не указана' }}<small v-if="user.email">{{ user.emailVerifiedAt ? 'Подтверждена' : 'Не подтверждена' }}</small></dd></div>
            <div><dt>Телефон</dt><dd>{{ user.phone || 'Не указан' }}<small v-if="user.phone">{{ user.phoneVerifiedAt ? 'Подтверждён' : 'Не подтверждён' }}</small></dd></div>
          </dl>
          <h2>Уведомления</h2>
          <p>Выберите, куда присылать сообщения о поездках и предложения.</p>
          <NuxtLink to="/account/communications" class="journey-action">Настроить уведомления <ArrowRight :size="17"/></NuxtLink>
          <NuxtLink v-if="telegramEnabled" to="/account/telegram" class="telegram-link">Настроить Telegram <ArrowUpRight :size="16"/></NuxtLink>
        </div>

        <div v-else class="travel-reveal">
          <header class="intro">
            <h1 class="travel-title">Мои путешествия</h1>
            <NuxtLink to="/tours"><Search :size="17"/>Найти тур</NuxtLink>
          </header>
          <section class="feature">
            <svg class="trail" viewBox="0 0 400 240" fill="none" aria-hidden="true">
              <path d="M5 247C25 100 180 201 147 115S47 106 151 121C262 141 259 -1 408 32" stroke="currentColor" stroke-width="1.7" stroke-dasharray="5 7"/>
              <circle cx="147" cy="115" r="4" fill="currentColor"/>
            </svg>
            <div class="art">
              <TravelSticker name="sun" class="sun" />
              <TravelSticker :name="radar?.items.length ? 'map' : 'bagage'" class="map" />
            </div>
            <div class="feature-copy">
              <span class="radar-label"><Radar :size="18"/> Trove Radar</span>
              <h2>{{ radar?.smartUnread ? 'Нашли туры' : radar?.unread ? 'Цена снизилась' : radar?.items.length ? 'Туры на радаре' : 'Отслеживание цены' }}</h2>
              <p v-if="radar?.smartUnread">Новых совпадений по вашим условиям — {{ radar.smartUnread }}.</p>
              <p v-else-if="radar?.unread">Новых уведомлений о снижении цены — {{ radar.unread }}.</p>
              <p v-else-if="radar?.items.length">В Радаре можно посмотреть историю изменения цен.</p>
              <p v-else>Задайте условия поездки или следите за ценой конкретного тура.</p>
              <NuxtLink class="journey-action light travel-press" to="/account/radar">
                Открыть Радар <ArrowRight :size="17"/>
              </NuxtLink>
            </div>
          </section>

          <div class="lower">
            <div class="saved">
              <h2>Сохранённые поиски</h2>
              <p v-if="busy" role="status">Загружаем поиски…</p>
              <p v-else-if="!info" role="alert">Поиски не загрузились. <button class="inline" @click="loadInfo">Повторить</button></p>
              <template v-else-if="!info.savedSearches.length">
                <p>Нажмите «Сохранить поиск» в каталоге, чтобы вернуться к тем же датам и фильтрам.</p>
                <NuxtLink class="inline" to="/tours">В каталог <ArrowRight :size="15" /></NuxtLink>
              </template>
              <TransitionGroup v-else name="rows" tag="ul">
                <li v-for="item in info.savedSearches" :key="item.id">
                  <div v-if="removing===item.id" class="confirm">
                    <span>Удалить «{{ item.name }}»?</span>
                    <button class="inline" type="button" :disabled="deleting" @click="removing=''">Отмена</button>
                    <button class="inline danger" type="button" :disabled="deleting" @click="removeSearch(item.id)">Удалить</button>
                  </div>
                  <template v-else>
                    <NuxtLink :to="{path:'/tours',query:item.params}" class="search-link">
                      <Search :size="18"/><span><strong>{{ item.name }}</strong><small>{{ searchSummary(item) }}</small></span><ArrowUpRight :size="17"/>
                    </NuxtLink>
                    <button class="remove" type="button" :aria-label="'Удалить поиск ' + item.name" :disabled="deleting" @click="removing=item.id"><Trash2 :size="16"/></button>
                  </template>
                </li>
              </TransitionGroup>
              <small role="status">{{ notice }}</small>
              <div v-if="info?.preferences.destinations.length" class="interests">
                <h2>Мои направления</h2>
                <NuxtLink v-for="place in info.preferences.destinations" :key="place" :to="{path:'/tours',query:{destination:place}}">{{ place }}</NuxtLink>
              </div>
            </div>
            <section class="club-wrap">
              <h2>Trove Club</h2>
              <button v-if="club" class="club travel-press" type="button" :aria-expanded="clubOpen" aria-controls="club-details" @click="clubOpen=!clubOpen">
                <span class="club-top">{{ club.label }} <ChevronDown :size="20"/></span>
                <TravelSticker name="passport" class="passport"/>
                <strong>{{ club.personalDiscountPercent ? '−' + club.personalDiscountPercent + '%' : club.bookingsCount }}</strong>
                <span>{{ club.personalDiscountPercent ? 'Персональная скидка' : 'Бронирований' }}</span>
                <span class="club-footer">{{ clubOpen ? 'Скрыть детали' : 'Подробнее об уровне' }} <ArrowRight :size="15"/></span>
              </button>
              <div v-else-if="!clubFailed" role="status" class="waiting">Загружаем уровень…</div>
              <p v-else>Не удалось загрузить уровень. <button class="inline" @click="loadClub">Повторить</button></p>
              <div v-if="club" id="club-details" class="reveal" :class="{visible:clubOpen}" :aria-hidden="!clubOpen">
                <div>
                  <p>Бронирований: {{ club.bookingsCount }}<br>Экономия: {{ formatMoney(club.totalSavings) }}</p>
                  <p v-if="club.nextLevelBookings">До следующего уровня осталось бронирований: {{ Math.max(0,club.nextLevelBookings-club.bookingsCount) }}</p>
                </div>
              </div>
              <div v-for="promo in offers.slice(0,2)" :key="promo.id" class="promo"><strong>{{ promo.code }}</strong><small>{{ promo.description }}</small></div>
            </section>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted } from 'vue'
import { ArrowLeft, ArrowRight, ArrowUpRight, Bell, BriefcaseBusiness, ChevronDown, ChevronRight, Heart, LayoutGrid, LogOut, Radar, Search, Send, Trash2, UserRound } from '@lucide/vue'
import { useAuth } from '../../../composables/useAuth'
import { useApi } from '../../../composables/useApi'
import { usePersonalization, type SavedSearch, type UserPreferences } from '../../../composables/usePersonalization'
import type { LoyaltyProfile, Promotion } from '../../../composables/useLoyalty'
import type { RadarResponse } from '../../../features/radar/model/radar'
import { flightDay } from '../../../features/tour-detail/model/boarding'
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'

const auth=useAuth()
const user=auth.user
const api=useApi()
const personalization=usePersonalization()
const info=ref<{savedSearches:SavedSearch[]; preferences:UserPreferences; favorites:string[]}>()
const club=ref<LoyaltyProfile>()
const radar=ref<RadarResponse>()
const offers=ref<Promotion[]>([])
const content=ref<HTMLElement>()
const telegramEnabled=ref(false)
const menuOpen=ref(false)
const menuButton=ref<HTMLButtonElement>()
function closeMenu() {
  if (!menuOpen.value) return
  menuOpen.value=false
  menuButton.value?.focus()
}
const profileOpen=ref(false)
const clubOpen=ref(false)
const busy=ref(true)
const clubFailed=ref(false)
const deleting=ref(false)
const removing=ref('')
const notice=ref('')
const fullName=computed(()=>[user.value?.firstName,user.value?.lastName].filter(Boolean).join(' ') || 'Путешественник')
const initials=computed(()=>[user.value?.firstName?.[0],user.value?.lastName?.[0]].join('').toUpperCase() || 'T')
const formatMoney=(value:number)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(value)

function searchSummary(item:SavedSearch) {
  const {departure,guests,children,dateFrom,dateTo}=item.params
  const days=[dateFrom,dateTo].map(d=>flightDay(String(d||''))).filter(Boolean).join(' – ')
  const count=Number(guests)+Number(children || 0)
  return [departure, days, count>0 ? 'Туристов: '+count : ''].filter(Boolean).join(' · ') || new Date(item.updatedAt).toLocaleDateString('ru-RU')
}
async function showProfile(open:boolean) {
  menuOpen.value=false
  profileOpen.value=open
  await nextTick()
  content.value?.focus({preventScroll:true})
  if (content.value && content.value.getBoundingClientRect().top<0) content.value.scrollIntoView({block:'start'})
}
async function loadInfo() {
  busy.value=true
  try { info.value=await api<NonNullable<typeof info.value>>('/api/me/personalization') }
  catch { info.value=undefined }
  finally { busy.value=false }
}
async function loadClub() {
  clubFailed.value=false
  try { club.value=(await api<{item:LoyaltyProfile}>('/api/me/loyalty')).item }
  catch { clubFailed.value=true }
}
async function removeSearch(id:string) {
  if (deleting.value) return
  deleting.value=true
  try {
    await personalization.deleteSearch(id)
    if (info.value) info.value.savedSearches=info.value.savedSearches.filter(item=>item.id!==id)
    notice.value='Поиск удалён'
    removing.value=''
  } catch { notice.value='Не удалось удалить поиск. Повторите попытку.' }
  finally { deleting.value=false }
}
async function logout() {
  await auth.logout()
  await navigateTo('/')
}
onMounted(async()=>{
  await auth.load()
  if (!user.value) return navigateTo('/auth/login')
  void loadInfo()
  void loadClub()
  void api<{enabled:boolean}>('/api/telegram/status').then(r=>{telegramEnabled.value=r.enabled}).catch(()=>{})
  void api<RadarResponse>('/api/me/radar').then(r=>{radar.value=r}).catch(()=>{})
  void api<{items:Promotion[]}>('/api/promotions').then(r=>{offers.value=r.items}).catch(()=>{})
})
</script>
<style scoped>
.account {
  width:min(1240px,calc(100% - 48px)); margin:0 auto; padding:48px 0 94px;
  display:grid; grid-template-columns:230px minmax(0,1fr); align-items:start; gap:clamp(36px,5vw,76px)
}
.workspace { min-width:0; outline:0 }
.account :is(h1,h2,p,ul,dl,dd) { margin:0 }
.account h1 { font-size:var(--journey-title) }
.account h2 { font-size:clamp(21px,2.1vw,26px); font-weight:780; margin-bottom:18px }
.account p { font-size:15px; color:var(--ink-2); line-height:1.55; margin:0 0 18px }
.account small { display:block; font-size:13px; font-weight:450; color:var(--ink-2); line-height:1.5 }
.account svg { flex:none }
.account a { text-decoration:none }
:where(.account) button:where(:not(.club)) { padding:0; background:transparent; color:inherit; border:0 }
.account button { cursor:pointer }
.account button:disabled { opacity:.5; cursor:wait }
.identity,.rail nav>*:not(hr),.intro,.intro a,.search-link,.club-top,.club-footer,.back,.inline,.telegram-link,.radar-label,.confirm,.menu { display:flex; align-items:center; gap:10px }
.rail { min-width:0 }
.avatar {
  display:grid; place-items:center; flex:0 0 44px; height:44px; border-radius:50%;
  font:800 16px var(--font-display); color:var(--journey-forest); background:var(--journey-lime);
}
.identity { text-align:left; width:100%; min-width:0; line-height:1.25; font-size:15px }
.identity small { margin-top:3px }
.identity svg { margin-left:auto }
.rail nav { display:grid; gap:3px; margin-top:29px }
.rail nav>*:not(hr) {
  padding:0 14px; min-height:47px; font-size:15px; font-weight:560; border-radius:12px; text-align:left; gap:13px
}
.rail nav svg { height:19px; width:19px; stroke-width:1.75 }
.rail nav span { margin-left:auto; font-size:13px; font-weight:700 }
.rail nav .count { background:var(--journey-lime); color:var(--journey-forest); border-radius:18px; padding:0 7px }
.rail nav hr { width:100%; margin:12px 0; border:0; border-bottom:1px solid var(--line-strong) }
.rail nav .logout { margin-top:18px; color:var(--ink-2) }
.rail nav [aria-current] { background:var(--paper); box-shadow:var(--journey-shadow); font-weight:750 }
.menu { display:none }
.intro { justify-content:space-between; margin-bottom:26px }
.intro a,.back,.inline,.telegram-link { width:fit-content; font-weight:700; font-size:14px; min-height:44px; flex:none }
.feature {
  position:relative; isolation:isolate; overflow:hidden; background:var(--journey-forest);
  border-radius:var(--journey-radius); color:white; padding:clamp(26px,3.1vw,42px);
}
.feature-copy { max-width:59% }
.radar-label { font-weight:700; color:var(--journey-lime); font-size:14px; gap:7px }
.feature h2 { font-size:clamp(29px,3.2vw,40px); line-height:1.06; margin:18px 0 10px }
.feature p { color:#e4e9e1; max-width:350px; margin:0 0 24px }
.trail { position:absolute; width:55%; right:-4%; height:104%; top:1%; color:#91ab75; z-index:-1 }
.art { position:absolute; width:39%; max-width:365px; right:3%; top:50%; translate:0 -50%; aspect-ratio:1.2 }
.art .map,.art .sun { position:absolute; filter:drop-shadow(0 10px 8px #081c1233) }
.map { width:78%; bottom:-3%; left:1%; transform:rotate(-9deg) }
.sun { width:39%; top:2%; right:0; transform:rotate(12deg) }
.lower { display:grid; grid-template-columns:minmax(0,1fr) minmax(235px,34%); gap:clamp(24px,4vw,48px); margin-top:38px }
.saved ul { list-style:none; padding:0 }
.saved li { display:flex; align-items:center; gap:6px; border-bottom:1px solid var(--line-strong); min-height:78px }
.saved li:first-child { border-top:1px solid var(--line-strong) }
.search-link { flex:1; min-width:0; min-height:76px; padding:14px 0; gap:14px }
.search-link small { margin-top:2px }
.search-link svg:last-child { margin-left:auto }
.account .remove { flex:none; width:44px; height:44px; border-radius:50%; display:grid; place-items:center; color:var(--ink-2) }
.confirm { width:100%; justify-content:flex-end; flex-wrap:wrap; padding:10px 0; font-size:14px }
.confirm span { margin-right:auto }
.confirm .danger { color:var(--danger)!important }
.saved small[role]:not(:empty) { margin-top:10px }
.interests { margin-top:32px }
.interests a { display:inline-block; padding:10px 15px; background:var(--surface-2); border-radius:24px; font-size:14px; margin:0 6px 6px 0 }
.club {
  position:relative; overflow:hidden; display:grid; width:100%; padding:20px; border:1px solid var(--line-strong);
  text-align:left; border-radius:var(--journey-radius); color:var(--ink); background:var(--paper); font-size:13px
}
.club-top { justify-content:space-between; font-weight:750; font-size:17px }
.club strong { font:800 42px/1.15 var(--font-display); letter-spacing:-.06em; margin:24px 0 0 }
.club>strong,.club>strong+span { max-width:61%; z-index:1 }
.passport { position:absolute; right:3%; width:35%; top:24%; transform:rotate(10deg) }
.club-footer { justify-content:space-between; margin-top:20px; border-top:1px solid #152a1138; padding-top:14px; font-weight:720 }
.club-top svg,.passport { transition:transform .45s var(--journey-settle) }
.club[aria-expanded=true] .club-top svg,.menu[aria-expanded=true] svg { transform:rotate(180deg) }
.club[aria-expanded=true] .passport { transform:rotate(-10deg) translateX(-6%) }
.reveal { display:grid; grid-template-rows:0fr; transition:grid-template-rows var(--journey-reveal) var(--journey-settle) }
.reveal.visible { grid-template-rows:1fr }
.reveal>div { overflow:hidden }
.reveal p,.promo { margin:16px 0 0; font-size:14px }
.promo { border:1px dashed var(--line-strong); padding:14px; border-radius:12px }
.promo strong { font-family:monospace; font-size:16px }
.back { margin-bottom:20px }
.contacts { margin:28px 0 36px!important; padding:0 24px; border-radius:18px; background:var(--paper) }
.contacts div { padding:18px 0; display:grid; grid-template-columns:28% minmax(0,1fr); gap:16px }
.contacts div+div { border-top:1px solid var(--line) }
.contacts dt { color:var(--ink-2) }
.contacts dd { font-weight:700 }
.telegram-link { margin-top:12px }
.waiting { min-height:96px; padding:16px 0; color:var(--ink-2); font-size:14px }
@media(hover:hover) {
  .rail nav>*:not(hr):hover,.interests a:hover { background:var(--surface-2) }
  .account .remove:hover { color:var(--danger); background:var(--brand-soft) }
  .intro a:hover,.back:hover,.inline:hover,.search-link:hover { text-decoration:underline; text-underline-offset:4px }
}
@media(prefers-reduced-motion:no-preference) {
  .rows-move,.rows-leave-active { transition:opacity .2s,transform .28s var(--journey-settle) }
  .rows-leave-to { opacity:0; transform:translateX(-12px) }
  .account button:active,.rail nav a:active { transform:scale(.97) }
  .trail path { animation:trace 1.4s var(--journey-settle) both }
  @keyframes trace { from { stroke-dashoffset:108; opacity:0 } }
}
@media(max-width:1020px) {
  .account { grid-template-columns:200px minmax(0,1fr); gap:25px; width:calc(100% - 40px) }
  .lower { gap:22px; grid-template-columns:minmax(0,1fr) 215px }
  .club { padding:16px }
}
@media(max-width:840px) {
  .account { display:block; padding:20px 0 64px; max-width:680px }
  .rail { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px; align-items:center; padding-bottom:16px; border-bottom:1px solid var(--line-strong); margin-bottom:24px }
  .menu { display:flex; font-size:14px; font-weight:650; min-height:44px; gap:4px }
  .identity { width:fit-content; max-width:100% }
  .rail nav { display:none; margin-top:6px; grid-column:1/-1 }
  .rail nav.expanded { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)) }
  .rail nav>*:not(hr) { min-width:0; gap:8px; padding:4px 8px; font-size:14px }
  .rail nav .logout { margin-top:0 }
  .rail nav hr { display:none }
}
@media(max-width:585px) {
  .account { width:calc(100% - 32px); padding-top:14px }
  .intro { flex-wrap:wrap; margin-bottom:15px; gap:5px }
  .intro h1 { font-size:clamp(26px,7vw,30px) }
  .intro a { gap:5px; font-size:13px }
  .feature { border-radius:17px; padding:22px 18px }
  .feature-copy { max-width:none }
  .feature h2 { font-size:26px; max-width:65%; margin-top:16px }
  .feature p { max-width:63%; font-size:14px; margin-bottom:20px }
  .feature .art { width:42%; top:45%; right:-1% }
  .feature .trail { width:70%; right:-15% }
  .lower { display:flex; flex-direction:column; gap:28px; margin-top:28px }
  .saved li { gap:2px }
  .search-link { font-size:15px; gap:9px }
  .club { padding:20px }
  .passport { width:105px; right:12%; top:22% }
  .contacts { padding:0 16px }
  .contacts div { grid-template-columns:1fr; gap:4px }
}
@media(max-width:375px) {
  .rail nav.expanded { grid-template-columns:1fr }
  .feature h2,.feature p { max-width:68% }
  .feature .art { width:36% }
}
</style>
