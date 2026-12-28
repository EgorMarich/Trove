<template>
  <section class="choices" aria-label="Уведомления Trove">
    <fieldset v-if="state" :disabled="busy">
      <legend>{{ watch ? 'Куда сообщать о снижении цены?' : 'Подборки на почту' }}</legend>
      <template v-if="watch">
        <small>В личном кабинете — всегда.</small>
        <label><input v-model="draft.priceEmail" type="checkbox" :disabled="!state.available.email && !state.selected.priceEmail">{{ state.wording.priceEmail }}</label>
        <label><input v-model="draft.priceTelegram" type="checkbox" :disabled="!state.available.telegram && !state.selected.priceTelegram">{{ state.wording.priceTelegram }}</label>
        <small v-if="!state.available.telegram">Привяжите Telegram в профиле и запустите @TroveTravelBot.</small>
      </template>
      <template v-if="source !== 'radar'">
        <strong v-if="watch">Подборки для всего аккаунта · по желанию</strong>
        <label><input v-model="draft.advertising" type="checkbox" :disabled="!state.available.email && !state.selected.advertising" @change="draft.processing=false">{{ state.wording.advertising }}</label>
        <label v-if="draft.advertising"><input v-model="draft.processing" type="checkbox">{{ state.wording.processing }}</label>
        <small>Чтобы отписаться, снимите галочку и сохраните выбор. Радар продолжит работать.</small>
      </template>
      <small v-if="!state.available.email">Для подписки подтвердите почту в профиле.</small>
      <small v-if="watch">{{ state.radarDelivery ? 'Можно получать сообщения о снижении цены в Telegram. Доставка на почту пока отключена.' : 'Уведомления о цене пока доступны только в Радаре.' }}</small>
      <button type="button" :disabled="!dirty || (draft.advertising && !draft.processing)" @click="save">Сохранить выбор</button>
      <template v-if="source !== 'radar' && state.selected.advertising && draft.advertising">
        <small v-if="state.confirmed">Почта для подборок подтверждена.</small>
        <small v-else-if="state.mail==='off'">Выбор сохранён. Почта пока отключена, подписка не активна.</small>
        <template v-else>
          <small>Подтвердите подписку по ссылке из письма. Ссылка действует сутки.</small>
          <button type="button" @click="send">Запросить письмо ещё раз</button>
        </template>
      </template>
    </fieldset>
    <p role="status">{{ notice }}</p>
    <button v-if="failed" type="button" :disabled="busy" @click="load()">Обновить настройки</button>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useApi } from '../../../composables/useApi'
const props = defineProps<{watch?:string; source:'tour'|'account'|'radar'}>()
const api = useApi()
const draft = ref({ priceEmail:false, priceTelegram:false, advertising:false, processing:false })
type Values = typeof draft.value
type State = { radarDelivery:boolean; confirmed:boolean; mail:string; selected:Values; available:{email:boolean;telegram:boolean}; wording:Record<keyof Values,string>; version:string; revision:string }
const state = ref<State>()
const busy = ref(false)
const failed = ref(false)
const notice = ref('')
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(state.value?.selected))
const url = '/api/me/notification-choices' + (props.watch ? '?watch=' + encodeURIComponent(props.watch) : '')
async function load(saved=false) {
  busy.value=true
  try {
    const data = await api<State>(url)
    state.value=data
    draft.value={...data.selected}
    failed.value=false
    notice.value=saved?'Настройки сохранены.':''
  } catch {
    failed.value=true
    notice.value='Не удалось загрузить настройки.'
  } finally { busy.value=false }
}
async function send() {
  busy.value=true
  try {
    const result = await api<{status:string}>('/api/me/email-confirmation',{method:'POST'})
    notice.value=result.status==='sent'
      ? (state.value?.mail==='file'?'Письмо сохранено в локальном почтовом ящике.':'Проверьте почту.')
      : 'Письмо не отправлено. Обновите настройки или повторите через минуту.'
  } catch { notice.value='Не удалось запросить письмо. Повторите позже.' }
  finally { busy.value=false }
}
async function save() {
  const data=state.value
  if (!data || busy.value) return
  busy.value=true
  const changes:Partial<Values>={}
  for (const key of ['priceEmail','priceTelegram'] as const) {
    if (draft.value[key]!==data.selected[key]) changes[key]=draft.value[key]
  }
  if (draft.value.advertising!==data.selected.advertising || draft.value.processing!==data.selected.processing) {
    changes.advertising=draft.value.advertising
    changes.processing=draft.value.processing
  }
  try {
    await api(url,{method:'PATCH',body:{source:props.source,version:data.version,revision:data.revision,changes}})
    await load(true)
    if (changes.advertising && data.mail!=='off') await send()
  } catch {
    failed.value=true
    notice.value='Не удалось сохранить выбор. Обновите настройки и повторите.'
  } finally { busy.value=false }
}
onMounted(()=>load())
</script>
<style scoped>
.choices { margin: 14px 0; font-size: 14px; line-height: 1.45; }
fieldset { display:grid; gap:12px; min-width:0; border:0; padding:0; margin:0 }
legend { font-weight:700; margin-bottom:8px }
label { display:flex; gap:10px; align-items:flex-start; cursor:pointer }
input { flex:none; width:17px; height:17px; accent-color:#087761 }
small { color:#526376 }
button { padding:10px 15px; border:0; background:#087761; color:white; border-radius:10px; cursor:pointer }
button:disabled { opacity:.55; cursor:default }
</style>
