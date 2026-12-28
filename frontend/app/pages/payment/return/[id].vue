<template>
  <div class="page journey-ui journey-enter">
    <section class="shell">
      <div class="status" :class="state" aria-hidden="true">
        <CircleCheck v-if="state==='success'" :size="30"/>
        <CircleAlert v-else-if="state==='failed'" :size="30"/>
        <LoaderCircle v-else-if="loading" class="spinner" :size="30"/>
        <Clock v-else :size="30"/>
      </div>
      <div role="status">
        <h1>{{ state === 'success' ? 'Поездка подтверждена' : state === 'failed' ? 'Оплата не прошла' : state === 'pending' ? 'Проверяем оплату' : 'Уточняем статус' }}</h1>
        <p>{{ message }}</p>
      </div>
      <button v-if="state!=='success'" class="journey-action" :disabled="loading" @click="finish">{{ loading ? 'Проверяем…' : 'Проверить ещё раз' }}</button>
      <div class="actions"><NuxtLink to="/account/bookings">Мои поездки</NuxtLink><NuxtLink to="/support">Поддержка</NuxtLink></div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { CircleCheck, CircleAlert, LoaderCircle, Clock } from '@lucide/vue'
import { useBookings } from '../../../../composables/useBookings'
import { useAnalytics } from '../../../../composables/useAnalytics'
const route = useRoute()
const bookings = useBookings()
const analytics = useAnalytics()
const state = ref<'pending'|'success'|'unknown'|'failed'>('pending')
const message = ref('Ждём ответ платёжного сервиса. Не оплачивайте поездку повторно.')
const paid = ref(false)
const loading = ref(false)

const finish = async () => {
  if (loading.value) return
  loading.value = true
  void analytics.track('payment_returned', { paymentIntentId: String(route.params.id) })

  try {
    const payment = await bookings.reconcilePayment(String(route.params.id))
    if (payment.status !== 'succeeded') {
      state.value = payment.status === 'failed' || payment.status === 'expired' ? 'failed' : 'unknown'
      message.value = payment.status === 'failed' || payment.status === 'expired'
        ? 'Платёж не был завершён. Бронирование не подтверждено.'
        : 'Провайдер ещё не подтвердил оплату. Повторите проверку через несколько секунд.'
      return
    }
    paid.value = true
    const bookingId = payment.bookingId as string
    const booking = await bookings.get(bookingId)
    if (!booking?.previewToken) {
      state.value = 'unknown'
      message.value = 'Платёж подтверждён. Откройте раздел «Мои поездки», чтобы продолжить.'
      return
    }
    const confirmed = await bookings.confirm(bookingId, booking.previewToken)
    if (confirmed.status !== 'confirmed') {
      state.value = 'unknown'
      message.value = 'Оплата подтверждена, но поставщик ещё не завершил бронирование. Проверьте статус в разделе «Мои поездки».'
      return
    }
    state.value = 'success'
    message.value = 'Открываем информацию о поездке.'
    void analytics.track('booking_confirmed', { bookingId: confirmed.id })
    await navigateTo(`/account/bookings/${confirmed.id}`)
  } catch {
    state.value = 'unknown'
    message.value = paid.value
      ? 'Оплата подтверждена. Проверьте бронирование в разделе «Мои поездки».'
      : 'Не удалось проверить платёж. Не оплачивайте повторно, пока не уточните статус.'
  } finally {
    loading.value = false
  }
}

const waitAndRetry = async () => {
  for (const delay of [2000, 4000, 6000]) {
    await new Promise((resolve) => setTimeout(resolve, delay))
    await finish()
    if (state.value === 'success' || state.value === 'failed') return
  }
}

onMounted(async () => { await finish(); if (state.value === 'unknown') void waitAndRetry() })
</script>

<style scoped>
.page { padding:clamp(28px,8vh,84px) 16px }
.shell { width:min(520px,100%); background:var(--paper); border:1px solid var(--line); padding:clamp(20px,4vw,36px); border-radius:20px; margin:auto; box-shadow:var(--journey-shadow) }
.status { display:grid; place-items:center; width:60px; height:60px; border-radius:50%; background:var(--journey-lime); color:var(--journey-forest) }
.failed { background:var(--brand-soft); color:var(--danger) }
h1 { margin:24px 0 12px; font-size:clamp(28px,4vw,38px) }
p { color:var(--ink-2); margin:0 0 26px; font-size:16px }
button { width:100% }
.actions { display:flex; flex-wrap:wrap; justify-content:space-between; margin-top:14px; gap:6px }
.actions a { display:flex; align-items:center; min-height:44px; font-size:14px; font-weight:650; text-underline-offset:4px }
@media(prefers-reduced-motion:no-preference){.spinner{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}}
</style>
