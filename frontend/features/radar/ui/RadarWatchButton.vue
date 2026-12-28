<template>
  <section class="radar-action" aria-label="Отслеживание цены">
    <div class="radar-title"><Bell :size="20" /><strong>Trove Radar</strong></div>
    <p v-if="watchId">Подписка сохранена. История и сигналы о снижении цены доступны в личном кабинете.</p>
    <template v-else>
      <p>{{ providerId === 'sletat' ? 'Зафиксируем изменение цены, если этот же вариант снова появится в результатах поиска.' : 'Сохраним цену и точные условия проживания. Проверки выполняются при доступности источника и включённом расписании.' }}</p>
      <label class="threshold">Сообщить о снижении
        <select v-model.number="threshold" :disabled="busy">
          <option :value="1">на 1% и больше</option>
          <option :value="5">на 5% и больше</option>
          <option :value="10">на 10% и больше</option>
        </select>
      </label>
      <button type="button" :disabled="busy" class="watch-button" @click="subscribe">
        <Bell :size="17" /> {{ busy ? 'Сохраняем…' : 'Следить за ценой' }}
      </button>
    </template>
    <NuxtLink v-if="watchId" :to="toTravel('/account/radar')" class="watch-button">Открыть Radar <ArrowRight :size="17" /></NuxtLink>
    <p v-if="message" :role="watchId ? 'status' : 'alert'" class="watch-message">{{ message }}</p>
    <NotificationChoices v-if="watchId" :key="watchId" :watch="watchId" source="tour" /><small v-else>После сохранения можно отдельно выбрать почту и Telegram.</small>
  </section>
</template>
<script setup lang="ts">
import NotificationChoices from './NotificationChoices.vue'
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { ref } from 'vue'
import { Bell, ArrowRight } from '@lucide/vue'
import { useAuth } from '../../../composables/useAuth'
import { useApi } from '../../../composables/useApi'
import type { RadarWatch } from '../model/radar'

const { toTravel } = useTravelNavigation()
const props = defineProps<{ offerId: string; providerId: string; seenAt: string }>()
const auth = useAuth()
const api = useApi()
const threshold = ref(5)
const busy = ref(false)
const watchId = ref('')
const message = ref('')
async function subscribe() {
  if (busy.value) return
  busy.value = true; message.value = ''
  try {
    await auth.load()
    if (!auth.user.value) {
      await navigateTo({ path: '/auth/login', query: { redirect: '/tours/' + encodeURIComponent(props.offerId) } })
      return
    }
    const response = await api<{ item: RadarWatch; created: boolean }>('/api/me/radar', {
      method: 'POST', body: { providerId: props.providerId, offerId: props.offerId, seenAt: props.seenAt, threshold: threshold.value },
    })
    watchId.value = response.item.id
    message.value = response.created ? `Будем отмечать снижение на ${response.item.threshold}% и больше.` : 'Вы уже отслеживаете этот вариант.'
  } catch (error) {
    const code = (error as { data?: { error?: string } })?.data?.error
    message.value = code === 'RADAR_LIMIT' ? 'Можно отслеживать до 10 вариантов. Удалите один в личном кабинете.'
      : code === 'RADAR_OFFER_CHANGED' ? 'Данные предложения устарели. Обновите поиск и откройте тур ещё раз.'
      : code === 'RADAR_OFFER_UNSUPPORTED' ? 'Недостаточно точных данных для надёжного отслеживания этого варианта.'
      : code === 'UNAUTHORIZED' ? 'Войдите в аккаунт заново.'
      : code === 'RATE_LIMITED' ? 'Слишком много попыток. Попробуйте позже.'
      : 'Radar временно недоступен. Попробуйте позже.'
  } finally { busy.value = false }
}
</script>
<style scoped lang="scss">
.radar-action {
  display:grid;gap:9px;padding:14px 0 3px;border-top:1px solid var(--line);margin-top:8px;
  color:var(--ink);
  .radar-title{display:flex;align-items:center;gap:7px;color:var(--forest);font-size:14px}
  p{margin:0;color:var(--muted);font-size:12px;line-height:1.5}
  .threshold{display:grid;gap:5px;font-size:12px;color:var(--ink);font-weight:700}
  select{min-height:36px;width:100%;padding:6px;border:1px solid var(--line-strong);background:var(--paper);color:var(--ink);border-radius:8px;font:inherit}
  .watch-button{display:flex;justify-content:center;align-items:center;gap:7px;min-height:43px;background:#edf5dc;border:1px solid #c7dfa1;color:#243a16!important;border-radius:9px;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none!important;transition:transform .18s,background .18s}
  .watch-button:hover:not(:disabled){background:#d8f49b}.watch-button:active:not(:disabled){transform:scale(.98)}.watch-button:disabled{opacity:.6;cursor:wait}
  small{font-size:10px;color:var(--muted);line-height:1.4}
  .watch-message{color:var(--ink);font-weight:600}
}
@media(prefers-reduced-motion:reduce){.watch-button{transition:none!important;transform:none!important}}
</style>
