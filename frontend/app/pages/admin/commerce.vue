<template>
  <div>
    <div class="admin-page-head">
      <div><h1>Партнёрские продажи</h1><p>Переходы, заказы и комиссии по источникам трафика.</p></div>
      <div class="controls">
        <label>Период <select v-model.number="days" @change="load"><option :value="7">7 дней</option><option :value="30">30 дней</option><option :value="90">90 дней</option></select></label>
        <button class="btn" :disabled="loading" @click="load">Обновить</button>
      </div>
    </div>
    <InquiryQueue />
    <p v-if="error" class="message error" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">Загрузка отчёта…</p>
    <template v-if="report">
      <div class="commerce-stats">
        <article class="admin-card"><p>Переходы</p><strong>{{ clicks }}</strong><small>Не уникальные посетители</small></article>
        <article class="admin-card"><p>Подтверждённые заказы</p><strong>{{ confirmed }}</strong><small>По отчётам партнёров</small></article>
        <article class="admin-card"><p>Ожидают подтверждения</p><strong>{{ pending }}</strong></article>
        <article class="admin-card"><p>Подтверждённая комиссия</p><strong v-for="entry in commissions" :key="entry[0]">{{ money(entry[1], entry[0]) }}</strong><strong v-if="!commissions.length">—</strong><small>Раздельно по валютам</small></article>
      </div>
      <p class="muted">Период считается по дате перехода. Заказы вносятся вручную из проверенных отчётов. Настроенные ссылки: {{ report.partners.map(p => p.name).join(', ') || 'нет' }}.</p>
      <section class="admin-card table-wrap">
        <h2>Переходы по каналам</h2>
        <p v-if="!report.clicks.length" class="muted">Переходов пока нет.</p>
        <table v-else><thead><tr><th>Партнёр</th><th>Источник</th><th>Кампания</th><th>Переходы</th></tr></thead><tbody><tr v-for="(row, i) in report.clicks" :key="i"><td>{{ row.partner_id }}</td><td>{{ row.source }}</td><td>{{ row.campaign || '—' }}</td><td>{{ row.clicks }}</td></tr></tbody></table>
      </section>
      <section class="admin-card table-wrap">
        <h2>Заказы и комиссии</h2>
        <p v-if="!report.sales.length" class="muted">Нет внесённых заказов за выбранный период.</p>
        <table v-else><thead><tr><th>Партнёр</th><th>Канал / кампания</th><th>Статус</th><th>Заказы</th><th>Комиссия</th></tr></thead><tbody><tr v-for="(row, i) in report.sales" :key="i"><td>{{ row.partner_id }}</td><td>{{ row.source }} / {{ row.campaign || '—' }}</td><td>{{ labels[row.status] }}</td><td>{{ row.orders }}</td><td>{{ money(Number(row.commission), row.currency) }}</td></tr></tbody></table>
      </section>
      <section class="admin-card">
        <h2>Внести заказ из отчёта партнёра</h2>
        <p class="muted">Укажите только идентификатор заказа, SubID перехода и комиссию. Не вводите данные путешественников. Повторный ввод того же заказа обновляет его статус, но не атрибуцию.</p>
        <form class="sale-form" @submit.prevent="save">
          <label>Партнёр <select v-model="form.partnerId"><option value="travelata">Travelata</option><option value="level-travel">Level.Travel</option></select></label>
          <label>SubID <input v-model.trim="form.clickId" required pattern="trv_[a-f0-9]{32}" placeholder="trv_…" /></label>
          <label>ID заказа <input v-model.trim="form.orderId" required maxlength="100" /></label>
          <label>Статус <select v-model="form.status"><option v-for="(label, status) in labels" :key="status" :value="status">{{ label }}</option></select></label>
          <label>Валюта <select v-model="form.currency"><option>RUB</option><option>USD</option><option>EUR</option></select></label>
          <label>Комиссия <input v-model.trim="form.commission" required inputmode="decimal" pattern="[0-9]{1,10}(\.[0-9]{1,2})?" placeholder="0.00" /></label>
          <button class="btn" type="submit" :disabled="saving">{{ saving ? 'Сохраняем…' : 'Сохранить заказ' }}</button>
        </form>
        <p v-if="notice" role="status">{{ notice }}</p>
      </section>
      <section class="admin-card table-wrap">
        <h2>Последние переходы (до 50)</h2>
        <p v-if="!report.recent.length" class="muted">Нет переходов.</p>
        <table v-else><thead><tr><th>SubID</th><th>Партнёр</th><th>Источник</th><th>Дата</th></tr></thead><tbody><tr v-for="row in report.recent" :key="row.id"><td><button type="button" class="id-button" @click="selectClick(row)">{{ row.id }}</button></td><td>{{ row.partner_id }}</td><td>{{ row.source }}</td><td>{{ new Date(row.created_at).toLocaleString('ru-RU') }}</td></tr></tbody></table>
      </section>
    </template>
  </div>
</template>
<script setup lang="ts">
import InquiryQueue from "../../../features/commerce/ui/InquiryQueue.vue"
definePageMeta({ layout: 'admin', middleware: 'admin' })
type Status = 'pending' | 'confirmed' | 'rejected'
type Click = { id: string; partner_id: string; source: string; created_at: string }
type Report = {
  days: number
  partners: {id: string; name: string}[]
  clicks: {partner_id: string; source: string; campaign: string | null; clicks: number}[]
  sales: {partner_id: string; source: string; campaign: string | null; status: Status; currency: string; orders: number; commission: string}[]
  recent: Click[]
}
const api = useApi()
const days = ref(30)
const report = ref<Report | null>(null)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')
const labels: Record<Status, string> = { pending: 'Ожидает', confirmed: 'Подтверждён', rejected: 'Отклонён / отменён' }
const form = reactive({ partnerId: 'travelata', clickId: '', orderId: '', status: 'pending' as Status, currency: 'RUB', commission: '0' })
const clicks = computed(() => report.value?.clicks.reduce((sum, row) => sum + row.clicks, 0) ?? 0)
const orders = (status: Status) => report.value?.sales.filter(row => row.status === status).reduce((sum, row) => sum + row.orders, 0) ?? 0
const confirmed = computed(() => orders('confirmed'))
const pending = computed(() => orders('pending'))
const commissions = computed(() => {
  // Sum decimal strings in minor units and retain separate currencies.
  const sums = new Map<string, number>()
  for (const row of report.value?.sales ?? []) if (row.status === 'confirmed') sums.set(row.currency, (sums.get(row.currency) ?? 0) + Math.round(Number(row.commission) * 100))
  return Array.from(sums, ([currency, minor]) => [currency, minor / 100] as const)
})
const money = (amount: number, currency: string) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
let request = 0
async function load() {
  const version = ++request
  loading.value = true
  error.value = ''
  report.value = null
  try {
    const data = await api<Report>('/api/admin/commerce', { query: { days: days.value } })
    if (version === request) report.value = data
  } catch (e: any) {
    if (version === request) error.value = e?.statusCode === 403 ? 'Доступ только для администратора.' : 'Отчёт недоступен. Проверьте подключение БД и миграции.'
  } finally { if (version === request) loading.value = false }
}
function selectClick(row: Click) { form.clickId = row.id; form.partnerId = row.partner_id; notice.value = 'SubID перенесён в форму заказа.' }
async function save() {
  saving.value = true
  notice.value = ''
  try {
    await api('/api/admin/commerce/sales', { method: 'POST', body: { ...form } })
    notice.value = 'Заказ сохранён.'
    await load()
  } catch (e: any) {
    notice.value = e?.statusCode === 409 ? 'SubID не найден у этого партнёра или заказ уже связан с другим переходом.' : 'Не удалось сохранить заказ. Проверьте данные и доступ.'
  } finally { saving.value = false }
}
onMounted(load)
</script>
<style scoped lang="scss">
.controls { display:flex; gap:12px; align-items:end; flex-wrap:wrap; }
.commerce-stats { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; }
.commerce-stats p { margin:0 0 10px; font-size:13px; }
.commerce-stats strong { display:block; font-size:23px; overflow-wrap:anywhere; }
.commerce-stats small { display:block; font-size:12px; margin-top:6px; color:#657285; }
.admin-card { margin-bottom:16px; }
h2 { margin-top:0; font-size:17px; }
.table-wrap { overflow-x:auto; }
table { width:100%; border-collapse:collapse; text-align:left; font-size:13px; }
th, td { padding:11px 9px; border-bottom:1px solid #e5e7eb; white-space:nowrap; }
label { display:grid; gap:6px; font-size:13px; }
input, select { padding:9px; border:1px solid #d4dae4; background:#fff; border-radius:6px; min-width:0; width:100%; color:#172033; }
.sale-form { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; align-items:end; }
.id-button { font:inherit; color:#246d43; background:none; border:0; cursor:pointer; text-decoration:underline; padding:0; }
.error { color:#b42318; }
@media(max-width:900px){ .commerce-stats,.sale-form{grid-template-columns:repeat(2,minmax(0,1fr));} }
@media(max-width:540px){ .commerce-stats,.sale-form{grid-template-columns:1fr;} }
</style>
