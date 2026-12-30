<template>
  <main class="mail">
    <strong>Trove · {{ smart ? 'Поймать тур' : 'Подборки туров' }}</strong>
    <h1>{{ title }}</h1>
    <p role="status">{{ message }}</p>
    <button v-if="ready" :disabled="busy" @click="submit">{{ busy ? 'Сохраняем…' : title }}</button>
    <NuxtLink to="/">Вернуться в Trove</NuxtLink>
  </main>
</template>
<script setup lang="ts">
import { useApi } from '../../composables/useApi'
import { ref, onMounted } from 'vue'
const api=useApi()
const title=ref('Управление подпиской')
const message=ref('')
const ready=ref(false)
const busy=ref(false)
const smart=ref(false)
let action='', token=''
onMounted(()=>{
  const data=new URLSearchParams(location.hash.slice(1))
  smart.value=data.get('smart')==='1'
  action=data.has('unsubscribe')?'unsubscribe':'confirm'
  token=data.get(action)||''
  history.replaceState(history.state,'',location.pathname)
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) { message.value='Откройте ссылку из письма заново.'; return }
  ready.value=true
  if (smart.value) {
    title.value=action==='confirm'?'Подтвердить уведомления':'Отключить письма'
    message.value=action==='confirm'?'Получать новые туры по этой подписке на почту.':'Поиск продолжится в Радаре. Остальные подписки не изменятся.'
    return
  }
  title.value=action==='confirm'?'Подтвердить подписку':'Отписаться от подборок'
  message.value=action==='confirm'?'Хочу получать на почту акции и подборки туров Trove.':'Отслеживание цен в Радаре сохранится.'
})
async function submit(){
  busy.value=true
  try {
    const result=await api<{ok:boolean}>('/api/email-action',{method:'POST',body:{action,token,smart:smart.value}})
    ready.value=false
    title.value=result.ok?'Готово':'Ссылка недействительна'
    message.value=!result.ok?'Проверьте настройки в личном кабинете.':action==='confirm'?'Подписка подтверждена.':smart.value?'Письма по этой подписке отключены.':'Вы отписались от подборок.'
  } catch { message.value='Проверьте соединение и повторите попытку.' }
  finally { busy.value=false }
}
</script>
<style scoped>
.mail{margin:10vh auto;max-width:480px;padding:24px;display:grid;gap:18px}
button{background:#087761;color:white;border:0;border-radius:12px;padding:14px;cursor:pointer}
</style>
