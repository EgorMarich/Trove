<template>
  <div class="drafts">
    <div class="admin-page-head">
      <div><h1>Посты для Telegram</h1><p>До трёх отелей из публичной ленты со снижением цены или минимумом за период. Публикация вручную.</p></div>
      <button :disabled="loading" @click="load">{{ loading ? 'Подбираем…' : 'Обновить' }}</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!loading && !fresh.length" class="admin-card">Свежих предложений для канала пока нет.</p>
    <article v-for="draft in fresh" :key="draft.id" class="admin-card">
      <div class="post">{{ draft.text }}</div>
      <a :href="draft.path" target="_blank" rel="noopener">Проверить поиск по направлению и дате ↗</a>
      <footer>
        <span>Обновить до {{ new Date(draft.expires).toLocaleTimeString('ru-RU') }}</span>
        <button @click="copy(draft)">Скопировать пост со ссылкой</button>
      </footer>
    </article>
    <p role="status">{{ notice }}</p>
  </div>
</template>
<script setup lang="ts">
import { useApi } from '../../../composables/useApi'
definePageMeta({ layout:'admin', middleware:'admin' })
type Draft={id:string;text:string;path:string;expires:number}
const api=useApi()
const drafts=ref<Draft[]>([])
const time=ref(Date.now())
const loading=ref(false),error=ref(''),notice=ref('')
const fresh=computed(()=>drafts.value.filter(d=>d.expires>time.value))
async function load(){
  if(loading.value) return
  loading.value=true
  error.value=notice.value=''
  drafts.value=[]
  try {
    const response=await api<{items:Draft[];unavailable:boolean}>('/api/admin/telegram/drafts',{retry:0})
    drafts.value=response.items
    if(response.unavailable) error.value='Не удалось обновить выдачу у поставщика.'
  } catch { error.value='Не удалось получить черновики. Проверьте доступ и повторите попытку.' }
  finally { loading.value=false }
}
async function copy(draft:Draft){
  if (Date.now()>=draft.expires) { notice.value='Цена устарела. Обновите список.'; return }
  try {
    await navigator.clipboard.writeText(draft.text+'\n\nТуры на эти даты\n'+new URL(draft.path,location.origin).href)
    notice.value='Пост скопирован. Перед публикацией проверьте цену.'
  } catch { notice.value='Браузер запретил копирование. Выделите текст вручную.' }
}
let timer:ReturnType<typeof setInterval>
onMounted(()=>{ timer=setInterval(()=>{time.value=Date.now()},1000); void load() })
onBeforeUnmount(()=>clearInterval(timer))
</script>
<style scoped>
.admin-page-head { flex-wrap:wrap; gap:12px }
.admin-page-head > div { flex:1 1 420px }
.drafts { max-width:820px; overflow-wrap:anywhere }
article { margin:16px 0; display:grid; gap:14px; font-size:15px; line-height:1.5 }
.post { white-space:pre-line }
.post::first-line { font-weight:750; font-size:18px }
footer { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; font-size:13px }
button { flex:none; white-space:nowrap; padding:12px 16px; color:white; background:#174434; font-weight:700; border:none; border-radius:8px; cursor:pointer }
button:disabled { opacity:.65 }
</style>
