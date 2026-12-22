<template>
  <div class="admin-page content-admin">
    <header class="page-header">
      <div><h1>Главная страница</h1><p>Баннеры, публикации и тематические подборки.</p></div>
      <button class="btn" :disabled="busy" @click="load">Обновить статистику</button>
    </header>
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
    <p v-if="message" class="notice success" role="status">{{ message }}</p>
    <section class="admin-card">
      <div class="card-head"><div><h2>Кампании</h2><p>Показы и клики за всё время, включая посетителей без аккаунта.</p></div><button class="btn primary" :disabled="busy" @click="newPromotion">+ Баннер</button></div>
      <div v-if="promotions.length" class="campaign-list">
        <article v-for="p in promotions" :key="p.id" class="content-row">
          <img v-if="p.image_url" class="thumb" :src="p.image_url" alt="" />
          <div class="row-copy"><b>{{ p.translations?.ru?.title || p.slug }}</b><small>{{ publication(p) }} · Приоритет {{ p.priority }} · {{ p.presentation?.placement === 'block' ? 'В блоке' : 'Автоматически' }}</small></div>
          <div class="metrics"><div><b>{{ p.impressions || 0 }}</b><small>Показы</small></div><div><b>{{ p.clicks || 0 }}</b><small>Клики</small></div><div><b>{{ ctr(p) }}</b><small>CTR</small></div></div>
          <div class="row-actions"><button class="btn" :disabled="busy" @click="editPromotion(p)">Изменить</button><button class="btn danger" :disabled="busy" @click="remove('promotions',p.id)">Удалить</button></div>
        </article>
      </div><p v-else class="empty-state">Нет кампаний. Создайте первый баннер.</p>
    </section>

    <section v-if="promotionForm" class="admin-card editor" ref="editor">
      <div class="card-head"><h2>{{ promotionForm.id ? 'Редактирование баннера' : 'Новый баннер' }}</h2><button class="btn" :disabled="busy" @click="promotionForm=null">Закрыть</button></div>
      <form @submit.prevent="savePromotion">
        <div class="editor-layout">
          <div>
            <div class="form-grid">
              <label>Slug<input v-model.trim="promotionForm.slug" required pattern="[a-z0-9][a-z0-9-]{0,79}" placeholder="summer-escape" /></label>
              <label>Статус<select v-model="promotionForm.status"><option v-for="s in statuses" :key="s.value" :value="s.value">{{ s.label }}</option></select></label>
              <label>Desktop — URL изображения<input v-model.trim="promotionForm.imageUrl" placeholder="/images/..." /></label>
              <label>Mobile — URL изображения<input v-model.trim="promotionForm.mobileImageUrl" placeholder="Необязательно" /></label>
              <label>Метка акции<input v-model="promotionForm.badge" maxlength="80" /></label>
              <label>Приоритет (выше — раньше)<input v-model.number="promotionForm.priority" type="number" step="1" required /></label>
              <label>Тема<select v-model="promotionForm.presentation.theme"><option value="photo">Фотография</option><option value="forest">Лесная</option><option value="cream">Кремовая</option><option value="blue">Синяя</option></select></label>
              <label>Размер<select v-model="promotionForm.presentation.size"><option value="card">Карточка</option><option value="wide">На всю ширину</option></select></label>
              <label>Положение текста<select v-model="promotionForm.presentation.align"><option value="left">Слева</option><option value="center">В центре</option><option value="right">Справа</option></select></label>
              <label>Стикер<select v-model="promotionForm.presentation.sticker"><option v-for="s in stickers" :key="s.value" :value="s.value">{{ s.label }}</option></select></label>
              <label>Размещение<select v-model="promotionForm.presentation.placement"><option value="automatic">В разделе акций после поиска</option><option value="block">Только в управляемых блоках</option></select></label>
              <div></div>
              <label>Начало (местное время)<input v-model="promotionForm.startsAt" type="datetime-local" /></label>
              <label>Окончание (местное время)<input v-model="promotionForm.endsAt" type="datetime-local" /></label>
            </div>
            <div class="tabs" aria-label="Язык баннера"><button v-for="l in languages" :key="l" type="button" class="btn" :class="{primary: editLocale===l}" @click="editLocale=l">{{ l.toUpperCase() }}</button></div>
            <div class="locale-fields">
              <label>Заголовок<input v-model="promotionForm.translations[editLocale].title" maxlength="150" /></label>
              <label>Подзаголовок<textarea v-model="promotionForm.translations[editLocale].subtitle" maxlength="500" rows="3" /></label>
              <label>Текст кнопки<input v-model="promotionForm.translations[editLocale].cta" maxlength="80" /></label>
              <label>Ссылка<input v-model.trim="promotionForm.translations[editLocale].ctaUrl" placeholder="/tours" /></label>
            </div>
          </div>
          <aside class="preview">
            <div class="card-head"><h3>Предпросмотр</h3><div class="tabs"><button type="button" class="btn" :class="{primary:!mobile}" @click="mobile=false">Desktop</button><button type="button" class="btn" :class="{primary:mobile}" @click="mobile=true">Mobile</button></div></div>
            <div :class="{'mobile-frame': mobile}"><CampaignBanner :banner="previewBanner" preview :mobile-preview="mobile" /></div>
            <p>Предпросмотр текущего языка. Не отправляет статистику и не открывает ссылку.</p>
          </aside>
        </div>
        <p v-if="error" class="notice error" role="alert">{{ error }}</p>
        <div class="actions"><button class="btn primary" :disabled="busy">Сохранить баннер</button><button class="btn" type="button" :disabled="busy" @click="promotionForm=null">Отмена</button></div>
      </form>
    </section>

    <section class="admin-card">
      <div class="card-head"><div><h2>Управляемые блоки</h2><p>Блоки выводятся после фирменного баннера, в порядке возрастания номера.</p></div><button class="btn primary" :disabled="busy" @click="newBlock">+ Блок</button></div>
      <div v-for="b in blocks" :key="b.id" class="content-row">
        <div class="row-copy"><b>{{ b.title || typeLabel(b.block_type) }}</b><small>{{ typeLabel(b.block_type) }} · {{ publication(b) }} · {{ b.locale }} · № {{ b.sort_order }}</small></div>
        <div class="row-actions"><button class="btn" :disabled="busy" @click="editBlock(b)">Изменить</button><button class="btn danger" :disabled="busy" @click="remove('homepage-blocks',b.id)">Удалить</button></div>
      </div>
      <p v-if="!blocks.length" class="empty-state">Нет управляемых блоков.</p>
    </section>

    <section v-if="blockForm" class="admin-card editor" ref="blockEditor">
      <div class="card-head"><h2>{{ blockForm.id ? 'Редактирование блока' : 'Новый блок' }}</h2><button class="btn" :disabled="busy" @click="blockForm=null">Закрыть</button></div>
      <form @submit.prevent="saveBlock">
        <div class="form-grid">
          <label>Тип<select v-model="blockForm.blockType"><option v-for="b in blockTypes" :key="b.value" :value="b.value">{{ b.label }}</option></select></label>
          <label>Статус<select v-model="blockForm.status"><option v-for="s in statuses" :key="s.value" :value="s.value">{{ s.label }}</option></select></label>
          <label>Язык<select v-model="blockForm.locale"><option value="all">Все языки</option><option v-for="l in languages" :key="l" :value="l">{{ l.toUpperCase() }}</option></select></label>
          <label>Порядок<input v-model.number="blockForm.sortOrder" type="number" required step="1" /></label>
          <label>Заголовок<input v-model="blockForm.title" maxlength="150" /></label>
          <label>Подзаголовок<input v-model="blockForm.subtitle" maxlength="500" /></label>
          <label>Начало (местное время)<input v-model="blockForm.startsAt" type="datetime-local" /></label>
          <label>Окончание (местное время)<input v-model="blockForm.endsAt" type="datetime-local" /></label>
          <label v-if="blockForm.blockType === 'promotion'">Кампания<select v-model="blockForm.data.promotionId" required><option value="">Выберите баннер</option><option v-for="p in promotions" :key="p.id" :value="p.id">{{ p.translations?.ru?.title || p.slug }}</option></select></label>
          <template v-if="blockForm.blockType === 'image'"><label>Изображение<input v-model="blockForm.data.imageUrl" /></label><label>Ссылка<input v-model="blockForm.data.url" placeholder="/tours" /></label></template>
          <template v-if="['hero','text','image'].includes(blockForm.blockType)"><label>Надзаголовок<input v-model="blockForm.data.eyebrow" /></label></template>
          <template v-if="['hero','text'].includes(blockForm.blockType)"><label>Текст кнопки<input v-model="blockForm.data.ctaLabel" /></label><label>Ссылка<input v-model="blockForm.data.ctaUrl" /></label></template>
          <label v-if="['tours','guides'].includes(blockForm.blockType)">Количество карточек<input v-model.number="blockForm.data.limit" type="number" min="1" max="12" /></label>
        </div>
        <div v-if="blockForm.blockType === 'destinations'">
          <div class="card-head"><h3>Направления</h3><button class="btn" type="button" :disabled="blockForm.data.items.length>=12" @click="blockForm.data.items.push({name:'',country:'',image:'',size:'small',flag:''})">+ Направление</button></div>
          <div v-for="(item,i) in blockForm.data.items" :key="i" class="destination-editor">
            <div class="form-grid"><label>Название<input v-model="item.name" required /></label><label>Страна<input v-model="item.country" /></label><label>Изображение<input v-model="item.image" /></label><label>Формат<select v-model="item.size"><option value="small">Обычный</option><option value="wide">Широкий</option><option value="large">Высокий</option></select></label><label>Флаг<input v-model="item.flag" /></label></div>
            <button type="button" class="btn danger" @click="blockForm.data.items.splice(i,1)">Убрать направление</button>
          </div>
        </div>
        <p v-if="error" class="notice error" role="alert">{{ error }}</p>
        <div class="actions"><button class="btn primary" :disabled="busy">Сохранить блок</button><button type="button" class="btn" :disabled="busy" @click="blockForm=null">Отмена</button></div>
      </form>
    </section>
  </div>
</template>

<script setup lang="ts">
import CampaignBanner from '../../../features/home/ui/CampaignBanner.vue'
import { useApi } from '../../../composables/useApi'
definePageMeta({ layout:'admin', middleware:'admin' })
const api = useApi()
const languages = ['ru','en','es','kk'] as const
const statuses = [{value:'draft',label:'Черновик'},{value:'published',label:'Опубликован'},{value:'archived',label:'Архив'}]
const blockTypes = [{value:'promotion',label:'Баннер'},{value:'hero',label:'Заголовок'},{value:'text',label:'Текст'},{value:'image',label:'Фото'},{value:'tours',label:'Туры'},{value:'guides',label:'Гиды'},{value:'destinations',label:'Подборка направлений'}]
const stickers = [{value:'none',label:'Без стикера'},{value:'sun',label:'Солнце'},{value:'passport',label:'Паспорт'},{value:'bagage',label:'Чемодан'},{value:'coctail',label:'Коктейль'},{value:'sunglasses',label:'Очки'},{value:'map',label:'Карта'}]
const promotions = ref<any[]>([]), blocks = ref<any[]>([])
const promotionForm = ref<any>(null), blockForm = ref<any>(null)
const busy = ref(false), error = ref(''), message = ref('')
const editLocale = ref<typeof languages[number]>('ru'), mobile = ref(false)
const editor = ref<HTMLElement|null>(null), blockEditor = ref<HTMLElement|null>(null)
const defaults = () => ({theme:'photo',size:'card',align:'left',sticker:'none',placement:'automatic'})
const translations = () => Object.fromEntries(languages.map(l => [l,{ title:'',subtitle:'',cta:({ru:'Подробнее',en:'Explore',es:'Explorar',kk:'Толығырақ'})[l],ctaUrl:'/tours' }]))
const localDate = (value?:string) => { if(!value) return '';const d=new Date(value);return Number.isNaN(d.valueOf())?'':new Date(d.valueOf()-d.getTimezoneOffset()*60000).toISOString().slice(0,16) }
const iso = (value:string) => value ? new Date(value).toISOString() : null
const schedule = (form:any) => { const startsAt=iso(form.startsAt),endsAt=iso(form.endsAt);if(startsAt&&endsAt&&startsAt>=endsAt)throw new Error('Окончание должно быть позже начала.');return {startsAt,endsAt} }
const typeLabel = (t:string) => blockTypes.find(b=>b.value===t)?.label || t
const publication = (p:any) => p.status==='draft'?'Черновик':p.status==='archived'?'Архив':p.starts_at&&Date.parse(p.starts_at)>Date.now()?'Запланирован':p.ends_at&&Date.parse(p.ends_at)<=Date.now()?'Завершён':'Опубликован'
const ctr = (p:any) => p.impressions ? (100*p.clicks/p.impressions).toFixed(1)+'%' : '—'
const previewBanner = computed(()=>({...promotionForm.value,...promotionForm.value?.translations?.[editLocale.value]}))
const read = async () => { const [p,b]=await Promise.all([api<any>('/api/admin/promotions'),api<any>('/api/admin/homepage-blocks')]);promotions.value=p.items||[];blocks.value=b.items||[] }
const run = async (fn:()=>Promise<void>) => { if(busy.value)return;busy.value=true;error.value='';message.value='';try{await fn()}catch(e:any){error.value=e?.data?.error==='INVALID_INPUT'?'Проверьте данные, ссылки, статус, заголовок и расписание.':e?.data?.error||e?.message||'Не удалось выполнить запрос'}finally{busy.value=false} }
const load = () => run(read)
const focusEditor = async (target: typeof editor) => { await nextTick();target.value?.scrollIntoView({block:'start'}) }
const newPromotion = () => { blockForm.value=null;promotionForm.value={slug:'',status:'draft',imageUrl:'',mobileImageUrl:'',badge:'',priority:0,startsAt:'',endsAt:'',presentation:defaults(),translations:translations()};editLocale.value='ru';mobile.value=false;void focusEditor(editor) }
const editPromotion = (p:any) => {newPromotion();const copy=translations();for(const l of languages)copy[l]={...copy[l],...p.translations?.[l]};promotionForm.value={id:p.id,slug:p.slug,status:p.status,imageUrl:p.image_url||'',mobileImageUrl:p.mobile_image_url||'',badge:p.badge||'',priority:p.priority,startsAt:localDate(p.starts_at),endsAt:localDate(p.ends_at),presentation:{...defaults(),...p.presentation},translations:copy}}
const savePromotion = () => run(async()=>{const p=promotionForm.value;if(!p)return;if(p.status==='published'&&!languages.some(l=>p.translations[l].title.trim()))throw new Error('Введите заголовок хотя бы на одном языке.');await api('/api/admin/promotions',{method:'POST',body:{...p,...schedule(p)}});promotionForm.value=null;message.value='Баннер сохранён';await read()})
const blockData = (d:any={}) => ({...d,items:Array.isArray(d.items)?JSON.parse(JSON.stringify(d.items)):[]})
const newBlock = () => {promotionForm.value=null;blockForm.value={blockType:'text',status:'draft',locale:'all',sortOrder:Math.max(0,...blocks.value.map(b=>Number(b.sort_order)||0))+10,title:'',subtitle:'',startsAt:'',endsAt:'',data:blockData()};void focusEditor(blockEditor)}
const editBlock = (b:any) => {newBlock();blockForm.value={id:b.id,blockType:b.block_type,status:b.status,locale:b.locale,sortOrder:b.sort_order,title:b.title||'',subtitle:b.subtitle||'',startsAt:localDate(b.starts_at),endsAt:localDate(b.ends_at),data:blockData(b.data)}}
const saveBlock = () => run(async()=>{const b=blockForm.value;if(!b)return;await api('/api/admin/homepage-blocks',{method:'POST',body:{...b,...schedule(b)}});blockForm.value=null;message.value='Блок сохранён';await read()})
const remove = (resource:string,id:string) => { if(!confirm('Удалить эту запись?'))return;void run(async()=>{await api('/api/admin/'+resource+'/'+encodeURIComponent(id),{method:'DELETE'});if(promotionForm.value?.id===id)promotionForm.value=null;if(blockForm.value?.id===id)blockForm.value=null;message.value='Запись удалена';await read()}) }
onMounted(load)
</script>

<style scoped lang="scss">
.content-admin{max-width:1400px}.page-header,.card-head,.row-actions,.actions,.tabs{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.page-header{margin-bottom:20px}.page-header h1,.card-head h2,.card-head h3{margin:0}.page-header p,.card-head p,.preview p{color:var(--muted);font-size:13px;margin:6px 0}.admin-card{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:22px;margin-bottom:18px}.card-head{margin-bottom:18px}.content-row{display:flex;align-items:center;gap:16px;padding:15px 0;border-top:1px solid var(--line);flex-wrap:wrap}.row-copy{flex:1;min-width:150px;display:grid;gap:5px}.thumb{width:75px;height:60px;object-fit:cover;border-radius:8px}.metrics{display:flex;gap:20px}.metrics>div{display:grid;gap:4px;min-width:46px}small{color:var(--muted);font-size:11px}.btn.danger{color:#a83232}.editor-layout{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:25px}.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin-bottom:18px}label{display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;color:var(--muted)}input,select,textarea{min-width:0;width:100%;box-sizing:border-box;font:inherit;font-weight:500;color:var(--ink);background:#fff;border:1px solid var(--line-strong);border-radius:8px;padding:10px}input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--brand);outline-offset:2px}.locale-fields{display:grid;gap:12px;padding:14px;background:#f5f7f5;border-radius:10px;margin-top:10px}.preview{min-width:0;align-self:start;background:#f5f7f5;padding:14px;border-radius:12px}.mobile-frame{max-width:315px;margin:auto}.actions{justify-content:flex-start;margin-top:18px}.tabs{justify-content:flex-start}.empty-state{padding:20px;color:var(--muted)}.destination-editor{padding:16px 0;border-top:1px solid var(--line)}.notice{padding:12px;border-radius:8px}.error{background:#fff0ed;color:#a83232}.success{background:#e6f5e9;color:#205b35}
@media(max-width:1050px){.editor-layout{grid-template-columns:1fr}}@media(max-width:600px){.admin-card{padding:14px}.form-grid{grid-template-columns:1fr}.metrics{width:100%}}
</style>
