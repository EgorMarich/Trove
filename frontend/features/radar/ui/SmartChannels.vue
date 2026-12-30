<template>
  <details class="channels" @toggle="toggle">
    <summary>Уведомления о новых турах</summary>
    <p>В Радаре — всегда. Выберите дополнительные каналы для этой подписки.</p>
    <template v-if="state">
      <div v-for="channel in channels" :key="channel" class="channel">
        <b>{{ channel==='email'?'Электронная почта':'Telegram' }}</b>
        <span>{{ state.wording[channel] }}</span>
        <small v-if="state[channel]==='pending'">Подтвердите подписку по ссылке из письма в течение суток.</small>
        <small v-else-if="state[channel]==='stale'">Настройки изменились. Отключите канал и подключите его заново.</small>
        <small v-else-if="state[channel]==='on'">Подписка подтверждена.</small>
        <small v-if="!state.available[channel]">Доставка по этому каналу пока выключена.</small>
        <small v-else-if="!state.linked[channel]">
          {{ channel==='email'?'Подтвердите адрес в профиле.':'Привяжите Telegram в профиле и запустите @TroveTravelBot.' }}
        </small>
        <div class="buttons">
          <button v-if="state[channel]!=='off'" :disabled="busy" @click="save(channel,false)">
            {{ state[channel]==='pending'?'Отменить запрос':'Отключить' }}
          </button>
          <button class="enable" v-if="state.available[channel] && state.linked[channel] && ['off','pending'].includes(state[channel])"
            :disabled="busy" @click="save(channel,true)">
            {{ channel==='telegram'?'Включить Telegram':state.email==='pending'?'Запросить письмо ещё раз':'Подключить почту' }}
          </button>
        </div>
      </div>
    </template>
    <p v-if="busy" role="status">Обновляем…</p>
    <p v-if="error" role="alert">{{ error }} <button :disabled="busy" @click="load">Обновить</button></p>
  </details>
</template>
<script setup lang="ts">
import { useApi } from '../../../composables/useApi'
const props=defineProps<{id:string}>()
const channels=['telegram','email'] as const
type Channel=typeof channels[number]
type State=Record<Channel,'off'|'on'|'pending'|'stale'> & {
  available:Record<Channel,boolean>; linked:Record<Channel,boolean>
  wording:Record<Channel,string>; revision:string
}
const api=useApi()
const endpoint='/api/me/smart-searches/'+props.id+'/alerts'
const state=ref<State>()
const busy=ref(false)
const error=ref('')
function toggle(event:Event) {
  if ((event.target as HTMLDetailsElement).open && !busy.value) void load()
}
async function load() {
  busy.value=true
  error.value=''
  try {state.value=await api<State>(endpoint)}
  catch {state.value=undefined; error.value='Не удалось загрузить настройки.'}
  finally {busy.value=false}
}
async function save(channel:Channel,enabled:boolean) {
  if (!state.value || busy.value) return
  busy.value=true
  try {
    await api(endpoint,{method:'PATCH',body:{channel,enabled,revision:state.value.revision}})
    await load()
  } catch(e:any) {
    await load()
    error.value=e?.response?.status===409
      ? 'Проверьте текущие настройки. Повторный запрос письма доступен через минуту.'
      : 'Не удалось сохранить выбор. Попробуйте позже.'
  } finally {busy.value=false}
}
</script>
<style scoped>
.channels {margin-top:14px;border-block:1px solid #e1e9e4;padding-block:4px}
summary {padding:12px 0;cursor:pointer;font-weight:650}
p,small {color:#465a50;font-size:14px;margin:0 0 8px}
.channel {display:grid;gap:4px;margin:14px 0;font-size:14px}
.buttons {display:flex;flex-wrap:wrap;gap:8px}
button {border:1px solid #cdd9ce;background:white;color:inherit;border-radius:10px;font:inherit;font-weight:600;min-height:44px;padding:8px 14px;cursor:pointer}
.enable {background:#d7f694;border-color:#c3e883}
button:disabled {opacity:.55}
[role=alert] {color:#963518}
</style>
