<template>
  <section class="partner-search" aria-label="Поиск пакетных туров у партнёров">
    <template v-if="partners.length">
      <p class="intro">Найти похожий тур у партнёра</p>
      <button v-for="partner in partners" :key="partner.id" type="button" :disabled="Boolean(pending)"
        class="partner-button" @click="go(partner.id)">
        {{ pending === partner.id ? 'Переходим…' : 'Поиск у ' + partner.name }}
        <ArrowUpRight :size="17" />
      </button>
      <p class="note">Откроется общий поиск пакетных туров. Наличие именно этого предложения и его цена не гарантированы. Trove может получить комиссию за заказ у партнёра.</p>
    </template>
    <button v-else-if="loading" type="button" class="partner-button" disabled>Проверяем партнёров…</button>
    <button v-else-if="error" type="button" class="partner-button" @click="loadPartners">Повторить проверку</button>
    <button v-else type="button" class="partner-button" disabled>Партнёрский поиск недоступен</button>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </section>
</template>
<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useApi } from '../../../composables/useApi'
import { useCommerceAttribution } from '../../../composables/useCommerceAttribution'

const props = defineProps<{ offerId: string }>()
const emit = defineEmits<{ availability: [available: boolean] }>()
const api = useApi()
const route = useRoute()
const initialRoute = route.params.id
const attribution = useCommerceAttribution()
const partners = ref<Array<{ id: string; name: string }>>([])
const loading = ref(true)
const pending = ref('')
const error = ref('')
let disposed = false
async function loadPartners() {
  loading.value = true
  error.value = ''
  partners.value = []
  emit('availability', false)
  try {
    const result = await api<{ items: typeof partners.value }>('/api/commerce/partners')
    if (disposed) return
    partners.value = Array.isArray(result.items) ? result.items.filter(item => item?.id && item?.name) : []
  } catch {
    if (!disposed) error.value = 'Не удалось проверить доступность партнёров.'
  } finally {
    if (!disposed) {
      loading.value = false
      emit('availability', partners.value.length > 0)
    }
  }
}
onMounted(() => { attribution.capture(route.query); void loadPartners() })
onBeforeUnmount(() => { disposed = true })
async function go(partnerId: string) {
  if (pending.value) return
  pending.value = partnerId
  error.value = ''
  try {
    attribution.capture(route.query)
    const result = await api<{ url: string; clickId: string; mode: string }>('/api/commerce/clicks', {
      method: 'POST', body: { partnerId, offerId: props.offerId, attribution: attribution.attribution.value },
    })
    if (disposed || route.params.id !== initialRoute) return
    const url = new URL(result.url)
    if (result.mode !== 'partner-search' || url.protocol !== 'https:' || url.host !== 'tp.st'
      || url.username || url.password || url.hash || !/^trv_[a-f0-9]{32}$/.test(result.clickId)
      || url.searchParams.get('sub_id') !== result.clickId) throw new Error('INVALID_LINK')
    window.location.assign(url.toString())
  } catch {
    if (!disposed) error.value = 'Переход сейчас недоступен. Попробуйте ещё раз или обновите предложение.'
  } finally { if (!disposed) pending.value = '' }
}
</script>
<style scoped lang="scss">
.partner-search { display: grid; gap: 8px; }
.intro { font-size: 13px; font-weight: 700; margin: 0 0 2px; color: var(--ink); }
.partner-button { display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-height: 50px; border: 1px solid #bfd883; border-radius: 10px; background: var(--detail-accent); color: var(--detail-forest); font: inherit; font-size: 14px; font-weight: 800; cursor: pointer; transition: background .18s, transform .18s; }
.partner-button:hover:not(:disabled) { background: #c4e77b; }
.partner-button:active:not(:disabled) { transform: scale(.98); }
.partner-button:focus-visible { outline: 2px solid var(--detail-forest); outline-offset: 3px; }
.partner-button:disabled { background: var(--detail-canvas); color: var(--muted); border-color: var(--line); cursor: not-allowed; }
.note, .error { font-size: 12px; line-height: 1.5; margin: 2px 0 0; color: var(--muted); }
.error { color: #b42318; }
@media (prefers-reduced-motion: reduce) { .partner-button { transition: none; }.partner-button:active:not(:disabled) { transform: none; } }
</style>
