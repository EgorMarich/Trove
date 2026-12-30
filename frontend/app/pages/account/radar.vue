<template>
  <div class="radar-page trove-container">
    <nav class="crumbs" aria-label="Хлебные крошки"><NuxtLink :to="toTravel('/account')">Личный кабинет</NuxtLink><ChevronRight :size="14" /><span>Radar</span></nav>
    <header class="radar-header">
      <div>
        <div class="eyebrow"><Bell :size="16" /> Trove Radar</div>
        <h1>Следите за ценами</h1>
        <p>Сохраните интересные поездки. Мы покажем, как менялась цена, и отметим заметное снижение.</p>
      </div>
      <TravelSticker name="map" class="radar-map"/>
    </header>
    <div v-if="loading" class="empty" role="status">Загружаем ваши подписки…</div>
    <div v-else-if="error && !data" class="empty" role="alert">
      <h2>Radar недоступен</h2><p>{{ error }}</p><button class="secondary" @click="load">Попробовать снова</button>
    </div>
    <template v-else-if="data">
      <SmartSearch @changed="load" />
      <section class="stats">
        <div><span>Отдельные туры</span><strong>{{ data.items.length }} / 10</strong></div>
        <div><span>Снижения цены</span><strong>{{ data.unread }}</strong></div>
        <div class="stats-actions"><button class="secondary" :disabled="updating" @click="load"><RefreshCw :size="16" /> Обновить</button><NuxtLink :to="travelLink('/tours')" class="primary">Найти тур <ArrowRight :size="16" /></NuxtLink></div>
      </section>
      <p v-if="error" role="alert" class="message">{{ error }}</p>
      <section v-if="displayAlerts.length" class="alert-panel" aria-label="Снижения цены">
        <header><div><h2>Цены снизились</h2><p>Проверенные наблюдения по вашим подпискам.</p></div><button class="secondary" :disabled="!data.unread || updating" @click="markRead"><CheckCheck :size="16" /> Прочитать все</button></header>
        <article v-for="{ alert, item, from } in displayAlerts" :key="alert.id" class="alert-row" :class="{unread: !alert.readAt}">
            <span class="alert-icon"><TrendingDown :size="20" /></span>
            <div><strong>{{ item.snapshot.hotel }}</strong><p><del>{{ money(from, item.currency) }}</del> <b>{{ money(alert.amount, item.currency) }}</b></p></div>
            <div class="alert-date"><span v-if="!alert.readAt" class="new-dot">Новое</span><small>{{ timestamp(alert.observedAt) }}</small></div>
        </article>
      </section>
      <section v-if="!data.items.length" class="empty">
        <img src="/images/bagage.png" alt="" />
        <h2>Вы пока не следите за ценой конкретного тура</h2>
        <p>Откройте предложение в каталоге и нажмите «Следить за ценой».</p>
        <NuxtLink :to="travelLink('/tours')" class="primary">Выбрать путешествие <ArrowRight :size="17" /></NuxtLink>
      </section>
      <section v-else class="watch-list" aria-label="Мои подписки">
        <article v-for="item in data.items" :key="item.id" class="watch-card">
          <div class="watch-head">
            <div class="photo">
              <img v-if="item.snapshot.image && !failedImages.includes(item.id)" :src="item.snapshot.image" alt="" loading="lazy" @error="failedImages.push(item.id)" />
              <MapPin v-else :size="25" />
            </div>
            <div class="watch-title">
              <span>{{ item.snapshot.destination }} · {{ providerName(item.providerId) }}</span>
              <h2>{{ item.snapshot.hotel }}</h2>
              <p>{{ day(item.snapshot.departureDate) }} · {{ item.snapshot.duration }} ноч. · {{ item.snapshot.adults }} взр.</p>
              <p>{{ item.snapshot.meal }} · {{ item.snapshot.room }}</p>
            </div>
            <span class="status" :class="{ 'warn': item.status === 'error' || item.status === 'unavailable' }">{{ statusLabel(item, data.scheduledChecksEnabled) }}</span>
          </div>
          <div class="price-grid">
            <div><span>При подписке</span><strong>{{ money(item.initialPrice, item.currency) }}</strong></div>
            <div><span>Последняя цена</span><strong>{{ money(item.lastPrice, item.currency) }}</strong><small>{{ basisName(item.basis) }}</small></div>
            <div><span>Изменение</span><strong :class="{down: item.lastPrice < item.initialPrice}">{{ item.lastPrice === item.initialPrice ? 'Без изменений' : (item.lastPrice > item.initialPrice ? '+' : '') + money(priceDelta(item.initialPrice, item.lastPrice), item.currency) }}</strong></div>
          </div>
          <details><summary>Настроить уведомления</summary><NotificationChoices :watch="item.id" source="radar" /></details>
          <div class="history">
            <div class="history-header"><h3>История цены</h3><span>Последнее наблюдение: {{ timestamp(item.lastObservedAt) }}</span></div>
            <p v-if="item.history.length <= 1" class="history-note">Пока есть только начальная цена. Новые точки появятся при изменениях.</p>
            <div v-else class="history-list">
              <div v-for="point in item.history" :key="point.id" class="history-row">
                <time :datetime="point.observedAt">{{ timestamp(point.observedAt) }}</time>
                <span class="bar-track" aria-hidden="true"><span :style="{width: barWidth(point.amount, item.history) + '%'}"></span></span>
                <strong>{{ money(point.amount, item.currency) }}</strong>
              </div>
            </div>
          </div>
          <footer>
            <div><small>Порог сигнала: {{ item.threshold }}% · {{ item.mode === 'observed' ? 'Новые результаты поиска' : 'Проверка по расписанию, примерно раз в 6 ч' }}</small><small v-if="item.lastCheckedAt">Последняя попытка: {{ timestamp(item.lastCheckedAt) }}</small></div>
            <div class="watch-actions">
              <NuxtLink :to="toTravel('/tours/' + encodeURIComponent(item.offerId))" class="secondary" @click="openOffer(item.id)">К предложению <ArrowUpRight :size="15" /></NuxtLink>
              <button v-if="confirmId !== item.id" class="delete-button" type="button" :disabled="updating" @click="confirmId = item.id"><Trash2 :size="16" /> Удалить</button>
              <template v-else><button class="delete-button" type="button" :disabled="updating" @click="remove(item.id)">Удалить подписку?</button><button class="secondary" @click="confirmId = ''">Отмена</button></template>
            </div>
          </footer>
        </article>
      </section>
      <p class="fineprint"><Info :size="17" /> История содержит только реальные наблюдения за тем же вариантом. Последняя сохранённая цена не гарантирует наличие или итоговую стоимость. Если предложение больше не открывается, вернитесь к поиску. Сигналы доступны здесь, без email и push.</p>
    </template>
  </div>
</template>
<script setup lang="ts">
import SmartSearch from "../../../features/radar/ui/SmartSearch.vue"
import TravelSticker from '../../../shared/ui/motion/TravelSticker.vue'
import NotificationChoices from '../../../features/radar/ui/NotificationChoices.vue'
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowRight, ArrowUpRight, Bell, CheckCheck, ChevronRight, Info, MapPin, RefreshCw, Trash2, TrendingDown } from '@lucide/vue'
import { useApi } from '../../../composables/useApi'
import { useAuth } from '../../../composables/useAuth'
import { useAnalytics } from '../../../composables/useAnalytics'
import { basisName, day, money, priceDelta, providerName, statusLabel, timestamp, type RadarResponse, type RadarPoint } from '../../../features/radar/model/radar'
const { toTravel, travelLink } = useTravelNavigation()
useSeoMeta({ title: 'Trove Radar — мои подписки', robots: 'noindex, nofollow' })
const api = useApi(), auth = useAuth(), analytics = useAnalytics()
const data = ref<RadarResponse | null>(null)
const loading = ref(true), updating = ref(false)
const error = ref(''), confirmId = ref('')
const failedImages = ref<string[]>([])
let version = 0
const watches = computed(() => new Map(data.value?.items.map(item => [item.id, item]) || []))
const displayAlerts = computed(() => (data.value?.alerts || []).flatMap(alert => {
  const item = watches.value.get(alert.watchId)
  const from = alert.alertFrom
  return item && from !== null ? [{ alert, item, from }] : []
}))
const barWidth = (amount: number, history: RadarPoint[]) => Math.max(2, Math.min(100, amount / Math.max(...history.map(point => point.amount)) * 100))
async function load() {
  const id = ++version
  error.value = ''
  if (data.value) updating.value = true
  else loading.value = true
  try {
    await auth.load()
    if (id !== version) return
    if (!auth.user.value) { await navigateTo({ path: '/auth/login', query: {redirect: '/account/radar'} }); return }
    const response = await api<RadarResponse>('/api/me/radar')
    if (id === version) data.value = response
  } catch (e) {
    if (id !== version) return
    if ((e as {data?: {error?:string}})?.data?.error === 'UNAUTHORIZED') { data.value = null; await navigateTo({path:'/auth/login',query:{redirect:'/account/radar'}}); return }
    error.value = 'Не удалось получить подписки. Попробуйте позже.'
  } finally { if (id === version) { loading.value = false; updating.value = false } }
}
async function remove(id: string) {
  if (updating.value) return
  updating.value = true; error.value = ''
  try { await api('/api/me/radar/' + encodeURIComponent(id), { method:'DELETE' }); confirmId.value=''; await load() }
  catch { error.value = 'Не удалось удалить подписку.'; updating.value = false }
}
async function markRead() {
  if (updating.value) return
  updating.value = true; error.value = ''
  try { await api('/api/me/radar/read-all', {method:'POST'}); await load() }
  catch { error.value = 'Не удалось отметить сигналы прочитанными.'; updating.value = false }
}
function openOffer(id: string) { void analytics.track('radar_offer_clicked', {watchId: id}) }
watch(() => auth.user.value?.id, (next, previous) => {
  if (previous && previous !== next) { version++; data.value=null; loading.value=false; updating.value=false; void navigateTo('/auth/login') }
})
onMounted(async () => { await load(); if (data.value) void analytics.track('radar_opened', {count:data.value.items.length}) })
onBeforeUnmount(() => version++)
</script>
<style scoped lang="scss">
.radar-page{max-width:1100px;padding-top:24px;padding-bottom:70px;color:var(--ink)}
.crumbs{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12px;margin-bottom:16px}.crumbs a{color:inherit;text-decoration:none}
.radar-header{position:relative;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:28px 30px;background:#edf5dc;border:1px solid #d5e7b8;border-radius:18px;color:#203914;overflow:hidden}
.radar-header h1{font-family:var(--font-display);font-size:clamp(30px,5vw,48px);letter-spacing:-.045em;line-height:1.05;margin:10px 0}.radar-header p{font-size:14px;max-width:560px;line-height:1.55;margin:0}.radar-header .radar-map{flex:none;width:145px;height:145px;object-fit:contain}.eyebrow{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:800}
.stats{display:grid;grid-template-columns:1fr 1fr auto;gap:16px;align-items:center;padding:17px 20px;margin:18px 0;border:1px solid var(--line);border-radius:14px;background:var(--paper)}
.stats>div:first-child,.stats>div:nth-child(2){display:grid;gap:4px}.stats span{font-size:12px;color:var(--muted)}.stats strong{font-size:23px;font-variant-numeric:tabular-nums}.stats-actions,.watch-actions{display:flex;gap:8px;flex-wrap:wrap}
.primary,.secondary,.delete-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:9px 12px;border-radius:9px;border:1px solid var(--line-strong);background:var(--paper);color:var(--ink)!important;cursor:pointer;text-decoration:none!important;font-size:12px;font-weight:800;transition:background .18s,transform .18s}.primary{background:#d8f49b;color:#203914!important;border-color:#b9d887}.primary:hover{background:#c8e989}.secondary:hover{background:var(--surface)}.primary:active,.secondary:active,.delete-button:active{transform:scale(.98)}button:disabled{opacity:.55;cursor:not-allowed}
.empty{display:grid;justify-items:center;text-align:center;gap:12px;padding:40px 20px;border:1px solid var(--line);border-radius:16px;background:var(--paper);margin:18px 0}.empty img{width:104px;height:104px;object-fit:contain}.empty h2,.empty p{margin:0}.empty p{font-size:14px;color:var(--muted)}
.alert-panel,.watch-card{border:1px solid var(--line);background:var(--paper);border-radius:15px;padding:20px}.alert-panel{margin:20px 0}.alert-panel header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}.alert-panel h2{font-size:20px;margin:0 0 4px}.alert-panel p{margin:0;font-size:12px;color:var(--muted)}
.alert-row{display:flex;align-items:center;gap:11px;padding:12px 0;border-top:1px solid var(--line)}.alert-icon{color:#366223;background:#e7f4d5;border-radius:10px;padding:9px;display:grid;place-items:center}.alert-row strong{font-size:14px}.alert-row p{margin-top:4px}.alert-row p b{color:#315b1e}.alert-date{margin-left:auto;display:grid;gap:5px;text-align:right;color:var(--muted);font-size:12px}.new-dot{font-size:10px;font-weight:800;color:#315b1e}
.watch-list{display:grid;gap:14px}.watch-head{display:flex;align-items:flex-start;gap:13px}.photo{width:94px;height:80px;border-radius:9px;background:var(--surface);color:var(--muted);display:grid;place-items:center;flex-shrink:0;overflow:hidden}.photo img{width:100%;height:100%;object-fit:cover}
.watch-title{flex:1;min-width:0}.watch-title span,.watch-title p{color:var(--muted);font-size:12px;margin:3px 0;line-height:1.4;overflow-wrap:anywhere}.watch-title h2{font-size:19px;margin:4px 0;line-height:1.25;overflow-wrap:anywhere}.status{font-size:11px;font-weight:700;color:#2e541e;background:#edf5dd;border-radius:7px;padding:6px 8px}.status.warn{background:#fff3df;color:#8a4b10}
.price-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding:16px 0;margin:14px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.price-grid>div{min-width:0;display:grid;align-content:start;gap:5px}.price-grid span,.price-grid small{font-size:11px;color:var(--muted)}.price-grid strong{font-size:clamp(15px,2.3vw,22px);overflow-wrap:anywhere}.price-grid .down{color:#32631d}
.history-header{display:flex;align-items:center;gap:10px;justify-content:space-between;margin-bottom:8px}.history h3{font-size:14px;margin:0}.history-header span,.history-note{font-size:12px;color:var(--muted)}.history-row{display:grid;align-items:center;grid-template-columns:105px 1fr minmax(90px,auto);gap:10px;padding:5px 0;font-size:12px}.history-row time{color:var(--muted)}.history-row strong{text-align:right}.bar-track{height:7px;background:#f0f2ea;border-radius:6px;overflow:hidden}.bar-track span{display:block;height:100%;background:#a6ca75;border-radius:6px}
.watch-card footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-top:14px;margin-top:14px;border-top:1px solid var(--line)}.watch-card footer small{display:block;color:var(--muted);font-size:11px;line-height:1.45}.delete-button{color:#954535!important;border-color:transparent;min-height:36px}.delete-button:hover{background:#fae9e4}.fineprint{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:var(--muted);line-height:1.5;margin-top:16px}.fineprint svg{flex-shrink:0}.message{color:var(--danger);font-size:13px}
@media(max-width:680px){.radar-header{padding:20px;gap:8px}.radar-header .radar-map{width:76px;height:76px}.stats{grid-template-columns:1fr 1fr;padding:14px}.stats-actions{grid-column:1/-1}.stats-actions>*{flex:1}.watch-card,.alert-panel{padding:14px}.watch-head{flex-wrap:wrap}.watch-title{flex:1}.status{margin-left:0}.photo{width:66px;height:66px}.price-grid{grid-template-columns:1fr 1fr}.price-grid>div:last-child{grid-column:1/-1}.watch-card footer,.history-header{align-items:flex-start;flex-direction:column}.history-row{grid-template-columns:90px 1fr minmax(72px,auto);gap:6px;font-size:11px}.alert-panel header{align-items:flex-start;flex-direction:column}.alert-date{min-width:62px}}
@media(prefers-reduced-motion:reduce){.primary,.secondary,.delete-button{transition:none;transform:none!important}}
</style>
