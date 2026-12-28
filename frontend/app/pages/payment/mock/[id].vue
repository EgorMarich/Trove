<template>
  <div class="page journey-ui journey-enter">
    <div class="shell">
      <NuxtLink to="/account/bookings" class="back">← Мои поездки</NuxtLink>
      <span class="kicker">Тестовый режим</span>
      <h1>Проверка оплаты</h1>
      <p class="lead">Это тестовое бронирование. Деньги с карты не спишутся.</p>

      <section class="card">
        <div v-for="step in steps" :key="step.key" class="step" :class="step.state">
          <div class="dot">{{ step.state === 'done' ? '✓' : step.state === 'active' ? '•' : '○' }}</div>
          <div><strong>{{ step.label }}</strong><p>{{ step.description }}</p></div>
        </div>
      </section>

      <div v-if="error" class="error">{{ error }}</div>
      <button class="primary journey-action" :disabled="!payment || loading || completed" @click="pay">
        {{ buttonLabel }}
      </button>
      <p class="note">Вводить данные банковской карты не нужно.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useBookings } from '../../../../composables/useBookings'
import { formatPrice } from '@entities/tours/model/tour'
const route = useRoute()
const bookings = useBookings()
const loading = ref(false)
const completed = ref(false)
const error = ref('');
const payment = ref<any>(null);
const amountLabel = computed(() =>
  payment.value
    ? formatPrice(payment.value.amount, payment.value.currency)
    : 'сумму'
);
const buttonLabel = computed(() =>
  loading.value
    ? 'Проводим оплату…'
    : !payment.value ? 'Ожидаем данные платежа' : completed.value
      ? 'Бронирование подтверждено ✓'
      : `Проверить оплату · ${amountLabel.value}`
);
const steps = computed(() => [
  { key: 'intent', label: 'Платёж создан', description: 'Проверьте сумму тестового платежа.', state: payment.value ? 'done' : 'active' },
  { key: 'processing', label: 'Обработка оплаты', description: completed.value ? 'Тестовый платёж подтверждён.' : 'Нажмите кнопку ниже, чтобы проверить оплату.', state: completed.value ? 'done' : payment.value ? 'active' : 'pending' },
  { key: 'provider', label: 'Бронирование у поставщика', description: completed.value ? 'Бронирование зарегистрировано.' : 'Запустится после успешной оплаты.', state: completed.value ? 'done' : 'pending' },
  { key: 'confirmed', label: 'Поездка подтверждена', description: completed.value ? 'Бронирование добавлено в «Мои поездки».' : 'После подтверждения откроем вашу поездку.', state: completed.value ? 'done' : 'pending' },
])

onMounted(async () => {
  try {
    payment.value = await bookings.reconcilePayment(String(route.params.id))
  } catch {
    error.value = 'Не удалось загрузить платёж.'
  }
})

const pay = async () => {
  if (!payment.value || loading.value || completed.value) return
  const bookingId = String(route.query.bookingId || '')
  const previewToken = String(route.query.previewToken || '')
  if (!bookingId || !previewToken) { error.value = 'Не хватает данных бронирования.'; return }
  loading.value = true
  error.value = ''
  try {
    payment.value = await bookings.confirmPayment(payment.value.id)
    if (payment.value.status !== 'succeeded') throw new Error('Оплата не подтверждена')
    const booking = await bookings.confirm(bookingId, previewToken)
    if (booking.status !== 'confirmed') throw new Error('Поставщик не подтвердил бронирование')
    completed.value = true
    await new Promise((resolve) => setTimeout(resolve, 500))
    await navigateTo(`/account/bookings/${booking.id}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Не удалось завершить оплату'
  } finally { loading.value = false }
}
</script>

<style scoped>
.page { padding:28px 16px 70px }
.shell { width:min(620px,100%); margin:auto }
.back { display:flex; align-items:center; min-height:44px; margin-bottom:24px; text-decoration:none; font-size:14px }
.kicker { font-weight:750; font-size:13px; padding:8px 12px; color:var(--journey-forest); background:var(--journey-lime); border-radius:10px }
h1 { margin:22px 0 12px; font-size:clamp(31px,5vw,44px) }
.card { background:var(--paper); border-radius:18px; border:1px solid var(--line); padding:4px 20px; margin:24px 0 }
.step { display:flex; align-items:center; gap:16px; padding:16px 0 }
.step+.step { border-top:1px solid var(--line) }
.dot { flex:none; display:grid; place-items:center; width:32px; height:32px; border-radius:50%; font-size:20px; background:var(--surface) }
.done .dot,.active .dot { background:var(--journey-lime); color:var(--journey-forest) }
.active .dot { box-shadow:0 0 0 3px var(--surface-2) }
p { color:var(--ink-2); font-size:15px; margin:0 }
.step p,.note { font-size:14px }
.error { color:var(--danger); margin-bottom:12px }
.primary { width:100%; min-height:50px }
.note { margin-top:14px; text-align:center }
</style>
