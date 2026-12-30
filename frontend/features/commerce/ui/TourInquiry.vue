<template>
  <div v-if="enabled" class="inquiry">
    <button class="ask" type="button" @click="dialog?.showModal()">
      {{ receipt ? 'Заявка №' + receipt : 'Помочь с подбором' }}
    </button>
    <dialog ref="dialog" aria-labelledby="request-title" @cancel="busy && $event.preventDefault()">
      <header>
        <h2 id="request-title">{{ receipt ? 'Заявка №' + receipt : 'Подбор тура' }}</h2>
        <button type="button" aria-label="Закрыть" :disabled="busy" @click="dialog?.close()">×</button>
      </header>
      <strong>{{ tour.hotel || tour.title }}</strong>
      <p>{{ [tour.destination, tour.departureDate, tour.duration && tour.duration + ' ноч.', tour.adults && tour.adults + ' взр.', tour.children && tour.children + ' дет.'].filter(Boolean).join(' · ') }}</p>
      <div v-if="receipt" role="status">
        <p>Заявка принята. Свяжемся с вами {{ channel === 'phone' ? 'по телефону' : 'в Telegram' }}. Тур пока не забронирован.</p>
        <button class="send" type="button" @click="dialog?.close()">Готово</button>
      </div>
      <form v-else @submit.prevent="send">
        <p>Уточним условия или подберём похожий вариант. Отправка заявки не резервирует тур и не фиксирует цену.</p>
        <fieldset :disabled="busy">
          <label>Имя<input v-model.trim="name" required maxlength="80" autocomplete="given-name"></label>
          <label>Как связаться
            <select v-model="channel" @change="contact = ''"><option value="phone">Телефон</option><option value="telegram">Telegram</option></select>
          </label>
          <label>{{ channel === 'phone' ? 'Номер с кодом страны' : 'Имя пользователя Telegram' }}
            <input v-model.trim="contact" required maxlength="40" :type="channel === 'phone' ? 'tel' : 'text'"
              :placeholder="channel === 'phone' ? '+7 900 000-00-00' : '@username'">
          </label>
          <label>Пожелания, если есть<textarea v-model.trim="note" rows="2" maxlength="500" placeholder="Например, можно сдвинуть вылет на два дня"/></label>
          <label class="agree"><input v-model="accepted" type="checkbox" required>
            <span>Согласен на обработку моих данных Trove для ответа на заявку в соответствии с <a href="/legal/privacy" target="_blank" rel="noopener">политикой конфиденциальности</a>.</span>
          </label>
          <p v-if="error" role="alert">{{ error }}</p>
          <button type="submit" class="send">{{ busy ? 'Отправляем…' : 'Отправить заявку' }}</button>
        </fieldset>
      </form>
    </dialog>
  </div>
</template>
<script setup lang="ts">
import type { Tour } from '../../../types/tours'
import { useApi } from '../../../composables/useApi'
const props = defineProps<{ tour: Tour }>()
const api = useApi()
const enabled = ref(false)
const dialog = ref<HTMLDialogElement>()
const receipt = ref('')
const name = ref('')
const channel = ref('phone')
const contact = ref('')
const note = ref('')
const accepted = ref(false)
const busy = ref(false)
const error = ref('')
const endpoint = '/api/commerce/inquiries'
onMounted(async () => {
  try { enabled.value = (await api<{enabled:boolean}>(endpoint+'/config')).enabled === true }
  catch { enabled.value = false }
})
async function send() {
  if (!accepted.value || busy.value || receipt.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await api<{id:string}>(endpoint, { method:'POST', body:{
      offerId:props.tour.id, name:name.value, channel:channel.value,
      contact:contact.value, note:note.value, consent:'selection-v1'
    } })
    if (!result.id) throw new Error('Missing receipt')
    receipt.value = result.id
    name.value = contact.value = note.value = ''
  } catch (e:any) {
    const status = e?.response?.status ?? e?.statusCode
    error.value = status === 400 ? 'Проверьте имя и контакт для связи.'
      : status === 409 ? 'Предложение устарело. Повторите поиск.'
      : status === 429 ? 'Слишком много попыток. Попробуйте через 15 минут.'
      : 'Не удалось подтвердить отправку. Попробуйте ещё раз позже.'
  } finally { busy.value = false }
}
</script>
<style scoped>
.inquiry {width:100%; color:var(--ink); text-align:left}
button, input, select, textarea {font:inherit; color:inherit}
button {border:none; background:none; cursor:pointer; min-height:44px}
.ask,.send {width:100%; font-weight:650; border-radius:12px; transition:transform .16s}
.ask {border:1px solid var(--line-strong)}
.send {background:#162e16; color:white; padding:12px}
dialog {width:min(440px,calc(100% - 24px)); max-height:90dvh; margin:auto; padding:22px; box-sizing:border-box; border:0; border-radius:18px; color:inherit; overflow-wrap:anywhere; overscroll-behavior:contain}
dialog::backdrop {background:#10241570}
header {display:flex; align-items:center; justify-content:space-between; margin-bottom:12px}
header button {font-size:26px; width:44px}
h2 {font-size:23px; margin:0}
p,.agree {font-size:14px; line-height:1.45; color:#465747; margin:6px 0 14px}
fieldset,label {display:grid; gap:6px; min-width:0; border:none; margin:0; padding:0; font-size:14px}
fieldset {gap:14px}
input,textarea,select {font-size:16px; border:1px solid #becabc; border-radius:9px; padding:10px; min-width:0; width:100%; box-sizing:border-box; background:white}
.agree {grid-template-columns:20px 1fr; align-items:start; margin:0}
.agree input {height:18px; margin:1px 0; accent-color:#162e16}
a {color:inherit; text-decoration:underline}
[role=alert] {color:#963518}
@media(max-width:540px){dialog {width:100%; max-width:none; margin:auto 0 0; border-radius:18px 18px 0 0; padding:16px 16px calc(18px + env(safe-area-inset-bottom))}}
@media(prefers-reduced-motion:no-preference){dialog[open]{animation:arrive .22s ease-out}button:active{transform:scale(.98)}}
@keyframes arrive {from{opacity:0; transform:translateY(14px)}}
</style>
