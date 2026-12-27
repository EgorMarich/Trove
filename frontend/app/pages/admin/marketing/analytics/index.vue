<template>
  <MarketingList title="Конверсия Trove" eyebrow="MARKETING OS">
    <template #actions><NuxtLink class="back-link" to="/admin/marketing">К маркетингу</NuxtLink></template>
    <div class="toolbar">
      <div role="group" aria-label="Период отчёта" class="period">
        <button v-for="option in periods" :key="option" type="button" :aria-pressed="days === option" @click="selectPeriod(option)">{{ option }} дней</button>
      </div>
      <button type="button" class="refresh" :disabled="loading" @click="load">{{ loading ? 'Обновляем…' : 'Обновить' }}</button>
    </div>
    <p v-if="error" class="state error" role="alert">{{ error }} <button class="refresh" type="button" @click="load">Повторить</button></p>
    <p v-else-if="loading" class="state" role="status">Загружаем аналитику…</p>
    <template v-else-if="report">
      <div v-if="!report.totals.sessions" class="state empty">
        <strong>Пока нет измеренных сессий</strong>
        <p>Данные начнут появляться после обновления проекта и первых посещений публичных страниц. Исторические сессии не восстанавливаются.</p>
      </div>
      <div class="metrics">
        <article><span>Измеренные сессии</span><strong>{{ count(report.totals.sessions) }}</strong><small>Гости и авторизованные посетители</small></article>
        <article><span>Запустили поиск</span><strong>{{ count(report.totals.searched) }}</strong><small>{{ rate(report.totals.searched, report.totals.sessions) }} от сессий</small></article>
        <article><span>Сессии с переходом</span><strong>{{ count(report.totals.referred) }}</strong><small>{{ rate(report.totals.referred, report.totals.sessions) }} от сессий</small></article>
        <article><span>Подтверждённые заказы</span><strong>{{ count(confirmedOrders) }}</strong><small>По связанным отчётам партнёров</small></article>
      </div>
      <div class="report-grid">
        <section class="panel">
          <h2>Путь от поиска до партнёра</h2>
          <p class="muted">Последовательные действия внутри одной измеренной сессии.</p>
          <div v-for="(item, i) in funnel" :key="item.label" class="funnel">
            <div class="funnel-label"><strong>{{ item.label }}</strong><b>{{ count(item.value) }}</b></div>
            <div class="bar" aria-hidden="true"><i :style="{width: percentage(item.value, report.totals.sessions) + '%'}"></i></div>
            <small>{{ i === 0 ? 'Все измеренные сессии' : rate(item.value, funnel[i-1]?.value ?? 0) + ' от предыдущего шага' }}</small>
          </div>
          <p class="footnote">Прямые открытия тура из рекламы и других ссылок не обязаны начинаться с поиска. Среди всех сессий карточку предложения открыли {{ count(report.totals.viewed) }}.</p>
        </section>
        <section class="panel">
          <h2>Роль сравнения</h2>
          <p class="muted">Дополнительный путь, а не обязательный этап.</p>
          <div class="split-number"><span>Открыли сравнение после поиска и просмотра</span><strong>{{ count(report.totals.compared_after_search_view) }}</strong></div>
          <div class="split-number"><span>Затем перешли к партнёру</span><strong>{{ count(report.totals.referred_after_comparison) }}</strong></div>
          <div class="split-number"><span>Доля переходов среди этой группы</span><strong>{{ rate(report.totals.referred_after_comparison, report.totals.compared_after_search_view) }}</strong></div>
          <div class="split-number"><span>Переходы в группе без сравнения</span><strong>{{ rate(report.totals.referred_without_comparison, report.totals.viewed_after_search - report.totals.compared_after_search_view) }}</strong></div>
          <p class="footnote">Сравнение учитывается с двух туров. Группы сформированы по наблюдаемым действиям за сессию. Это наблюдаемая связь, а не доказательство причинного роста конверсии.</p>
        </section>
      </div>
      <section class="panel">
        <div class="panel-title"><div><h2>Источники и кампании</h2><p class="muted">До 50 групп по числу сессий. Метки UTM закрепляются за сессией; без метки — direct.</p></div></div>
        <div v-if="report.channels.length" class="table-scroll">
          <table>
            <thead><tr><th>Источник / канал</th><th>Кампания</th><th>Сессии</th><th>Поиск</th><th>Просмотр</th><th>Сравнение</th><th>Переход</th><th>Доля переходов</th></tr></thead>
            <tbody><tr v-for="row in report.channels" :key="JSON.stringify([row.source,row.medium,row.campaign])">
              <td><strong>{{ row.source }}</strong><small>{{ row.medium || '—' }}</small></td><td>{{ row.campaign || '—' }}</td><td>{{ count(row.sessions) }}</td><td>{{ count(row.searched) }}</td><td>{{ count(row.viewed) }}</td><td>{{ count(row.compared) }}</td><td>{{ count(row.referred) }}</td><td>{{ rate(row.referred,row.sessions) }}</td>
            </tr></tbody>
          </table>
        </div>
        <p v-else class="muted">Кампании появятся с первыми посещениями.</p>
      </section>
      <div class="report-grid">
        <section class="panel">
          <h2>Динамика по дням</h2><p class="muted">Дата начала сессии, UTC. Показаны дни с данными.</p>
          <div v-if="report.daily.length" class="trend">
            <div v-for="row in report.daily" :key="row.day" class="day-row">
              <span>{{ dateLabel(row.day) }}</span><div class="day-bar" aria-hidden="true"><i :style="{ width: percentage(row.sessions, dailyMax) + '%' }"></i></div><b>{{ count(row.sessions) }}</b><small>{{ count(row.referred) }} пер.</small>
            </div>
          </div>
          <p v-else class="muted">Пока нет данных по дням.</p>
        </section>
        <section class="panel">
          <div class="panel-title"><div><h2>Партнёрские результаты</h2><p class="muted">Заказы из сессий выбранного периода. Комиссия — только подтверждённая, отдельно по валютам.</p></div><NuxtLink to="/admin/commerce" class="back-link">Отчёты</NuxtLink></div>
          <div class="split-number"><span>Создано переходов за период</span><strong>{{ count(report.coverage.clicks) }}</strong></div>
          <div class="split-number"><span>Связано с измеренной сессией</span><strong>{{ count(report.coverage.linked_clicks) }} / {{ count(report.coverage.clicks) }}</strong></div>
          <div class="split-number"><span>Заказов в ожидании</span><strong>{{ count(pendingOrders) }}</strong></div>
          <div class="split-number"><span>Отклонено / отменено</span><strong>{{ count(rejectedOrders) }}</strong></div>
          <div v-for="row in confirmedSales" :key="row.currency" class="commission"><span>Подтверждённая комиссия · {{ row.currency }}</span><strong>{{ money(row.commission,row.currency) }}</strong></div>
          <p v-if="!confirmedSales.length" class="footnote">Нет подтверждённых комиссий для этой группы сессий.</p>
          <p class="footnote">Созданная ссылка не доказывает посещение сайта партнёра или покупку. Покрытие зависит от настроек браузера и успешного связывания.</p>
        </section>
      </div>
      <section class="panel guide">
        <div><h2>Разметка для соцсетей</h2><p class="muted">Создайте ссылку для публикации с UTM, чтобы сравнить источники трафика. Используется текущий домен Trove.</p></div>
        <form class="utm-form" @submit.prevent="copyLink">
          <label>Источник<select v-model="utmSource"><option value="telegram">Telegram</option><option value="vk">VK</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="email">Email</option></select></label>
          <label>Кампания<input v-model.trim="utmCampaign" placeholder="winter_tours" maxlength="64" pattern="[a-zA-Z0-9_-]{1,64}" required /></label>
          <label>Страница<select v-model="utmPath"><option value="/">Главная</option><option value="/tours">Поиск туров</option><option value="/hot">Горящие туры</option></select></label>
          <label class="result">Ссылка<input ref="linkInput" :value="campaignLink" readonly placeholder="Введите идентификатор кампании" /></label>
          <button class="refresh" type="submit" :disabled="!campaignLink">Копировать ссылку</button>
        </form>
        <small v-if="copyStatus" role="status">{{ copyStatus }}</small>
        <p class="footnote">Используйте короткие технические названия кампаний, без персональных данных.</p>
      </section>
      <p class="footnote method">Сессия — активность в одной вкладке с 30-минутным тайм-аутом бездействия. Новый UTM-источник или кампания создаёт новую сессию. Это не уникальные люди. Пропуски возможны при блокировке аналитики, ошибках сети и быстрых последовательных действиях. Данные доступны только администратору.</p>
    </template>
  </MarketingList>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useApi } from '../../../../../composables/useApi'

definePageMeta({ layout: 'admin', middleware: ['admin'] })
type Counts = {
  sessions: number; searched: number; viewed: number; compared: number; referred: number;
  viewed_after_search: number; compared_after_search_view: number;
  referred_after_search_view: number; referred_after_comparison: number; referred_without_comparison: number;
}
type Channel = Counts & { source: string; medium: string | null; campaign: string | null }
type Sale = { status: 'confirmed' | 'pending' | 'rejected'; currency: string; orders: number; commission: string }
type Report = {
  days: 7 | 30 | 90; totals: Counts; channels: Channel[]; daily: (Counts & {day: string})[];
  sales: Sale[]; coverage: {clicks: number; linked_clicks: number};
}
const api = useApi()
const periods = [7,30,90] as const
const days = ref<7 | 30 | 90>(30)
const report = ref<Report | null>(null)
const loading = ref(true)
const error = ref('')
let request = 0
async function load() {
  const version = ++request
  loading.value = true
  error.value = ''
  report.value = null
  try {
    const result = await api<Report>('/api/admin/conversion', {query: {days: days.value}})
    if (version === request) report.value = result
  } catch (cause) {
    const problem = cause as { statusCode?: number; response?: {status?: number} }
    if (version === request) error.value = (problem.statusCode ?? problem.response?.status) === 403
      ? 'Доступ к отчёту есть только у администратора.' : 'Не удалось загрузить отчёт. Проверьте БД и миграции.'
  } finally { if (version === request) loading.value = false }
}
function selectPeriod(period: 7 | 30 | 90) { if (period !== days.value) { days.value = period; void load() } }
const count = (value: number) => Number(value).toLocaleString('ru-RU')
const percentage = (part: number, whole: number) => whole > 0 ? Math.min(100, Math.max(0, part / whole * 100)) : 0
const rate = (part: number, whole: number) => whole > 0 ? percentage(part, whole).toLocaleString('ru-RU',{maximumFractionDigits:1}) + '%' : '—'
const funnel = computed(() => report.value ? [
  { label:'Измеренные сессии', value:report.value.totals.sessions },
  { label:'Запустили поиск', value:report.value.totals.searched },
  { label:'Открыли тур после поиска', value:report.value.totals.viewed_after_search },
  { label:'Затем перешли к партнёру', value:report.value.totals.referred_after_search_view },
] : [])
const dailyMax = computed(() => Math.max(1,...(report.value?.daily.map(row => row.sessions) ?? [])))
const dateLabel = (day: string) => new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'))
const orders = (status:Sale['status']) => report.value?.sales.filter(row => row.status === status).reduce((sum,row)=>sum+row.orders,0) ?? 0
const confirmedOrders = computed(()=>orders('confirmed'))
const pendingOrders = computed(()=>orders('pending'))
const rejectedOrders = computed(()=>orders('rejected'))
const confirmedSales = computed(()=>report.value?.sales.filter(row=>row.status === 'confirmed') ?? [])
// PostgreSQL returns exact decimal strings. Preserve the digits and currency.
const money = (decimal:string,currency:string) => {
  const [whole, fraction=''] = decimal.split('.')
  return whole?.replace(/\B(?=(\d{3})+(?!\d))/g,' ') + (fraction ? ',' + fraction : '') + ' ' + currency
}
const utmSource = ref('telegram')
const utmCampaign = ref('')
const utmPath = ref('/')
const origin = ref('')
const linkInput = ref<HTMLInputElement | null>(null)
const copyStatus = ref('')
const campaignLink = computed(() => {
  if (!origin.value || !/^[a-zA-Z0-9_-]{1,64}$/.test(utmCampaign.value)) return ''
  const query = new URLSearchParams({utm_source:utmSource.value,utm_medium:utmSource.value === 'email'?'email':'social',utm_campaign:utmCampaign.value.toLowerCase()})
  return origin.value + utmPath.value + '?' + query.toString()
})
async function copyLink() {
  if (!campaignLink.value) return
  try { await navigator.clipboard.writeText(campaignLink.value); copyStatus.value = 'Ссылка скопирована.' }
  catch { linkInput.value?.focus(); linkInput.value?.select(); copyStatus.value = 'Скопируйте выделенную ссылку вручную.' }
}
watch(campaignLink,()=>{copyStatus.value=''})
onMounted(()=>{origin.value=window.location.origin;void load()})
onBeforeUnmount(()=>{request++})
</script>

<style scoped>
.toolbar,.period,.panel-title { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
.toolbar { margin-bottom:16px; }
.period { justify-content:flex-start; padding:4px; background:#e8ede8; border-radius:10px; gap:3px; }
.period button,.refresh { font:inherit; font-size:13px; font-weight:700; cursor:pointer; border:1px solid transparent; color:#263e31; border-radius:8px; padding:9px 13px; background:transparent; }
.period button[aria-pressed="true"] { background:#fff; border-color:#d7e0d7; }
.refresh { background:#173c2b;color:#fff; }.refresh:disabled { opacity:.55;cursor:not-allowed; }
.back-link { color:#24593e; font-weight:700;font-size:13px; }
.state { background:#fff;border:1px solid #dce4dc;border-radius:14px;padding:18px;margin:0 0 16px;color:#465d4d; }.state p {margin:6px 0 0;font-size:13px;line-height:1.5}.state.error {color:#a13222;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.metrics { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px; }
.metrics article,.panel { background:#fff;border:1px solid #dce4dc;border-radius:14px;padding:18px;min-width:0; }
.metrics article { display:grid;gap:8px;align-content:start; }
.metrics span,.muted,.footnote { font-size:13px;color:#536a5c;line-height:1.5; }
.metrics strong {font-size:clamp(25px,3vw,37px);line-height:1.05;letter-spacing:-.04em;color:#193c29;overflow-wrap:anywhere}
.metrics small {font-size:11px;color:#64776a;line-height:1.4}
.report-grid { display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px;margin-bottom:12px; }
.panel { margin-bottom:12px; }.report-grid>.panel {margin-bottom:0}.panel h2 {margin:0;font-size:19px;letter-spacing:-.025em;color:#193c29}.panel p.muted {margin:6px 0 17px}
.funnel { display:grid;gap:7px;margin:16px 0; }.funnel-label {display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px}.funnel-label b {font-variant-numeric:tabular-nums}.bar,.day-bar {height:10px;border-radius:20px;background:#edf1ed;overflow:hidden}.bar i,.day-bar i {display:block;height:100%;background:#509467;border-radius:20px}.funnel:first-of-type .bar i {background:#193c29}.funnel small {font-size:11px;color:#64776a}
.split-number {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #edf1ed;font-size:13px}.split-number strong {font-size:20px;color:#193c29;text-align:right;white-space:nowrap}
.footnote {font-size:11px;margin:14px 0 0}.method {max-width:980px}
.table-scroll { overflow:auto; } table {width:100%;border-collapse:collapse;white-space:nowrap;font-size:12px;text-align:left} th,td {padding:12px 9px;border-bottom:1px solid #edf1ed} th {font-size:11px;color:#536a5c;font-weight:700} td:nth-child(n+3),th:nth-child(n+3) {text-align:right}td small {display:block;margin-top:3px;color:#64776a}
.trend {max-height:340px;overflow-y:auto;display:grid;gap:11px;padding-right:5px}.day-row {display:grid;grid-template-columns:78px minmax(0,1fr) 42px 58px;gap:8px;align-items:center;font-size:12px}.day-row b,.day-row small {text-align:right}.day-row small {font-size:11px;color:#64776a}.day-bar {height:9px}.day-bar i {background:#92bea0}
.commission {display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin-top:10px;background:#eaf4e9;padding:10px 12px;border-radius:9px;font-size:12px;color:#315941}
.utm-form {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:end}.utm-form label {display:grid;gap:6px;font-size:12px;font-weight:700;color:#314d3a}.utm-form input,.utm-form select {box-sizing:border-box;width:100%;min-width:0;min-height:42px;padding:9px;border:1px solid #d7e0d7;border-radius:8px;background:#fff;color:#243e2d;font:inherit;font-weight:500}.utm-form .result {grid-column:span 2}.guide>small {display:block;margin-top:8px;color:#315941}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible {outline:2px solid #509467;outline-offset:3px}
@media(max-width:1050px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.report-grid{grid-template-columns:1fr}}
@media(max-width:600px){.metrics{grid-template-columns:1fr 1fr;gap:7px}.metrics article,.panel{padding:13px}.metrics strong{font-size:24px}.period button,.refresh{padding:8px}.utm-form{grid-template-columns:1fr}.utm-form .result{grid-column:auto}.split-number strong{font-size:17px}}
</style>
