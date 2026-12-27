<template>
  <div class="comparison-page trove-container">
    <nav class="comparison-crumbs" aria-label="Хлебные крошки">
      <NuxtLink :to="toTravel('/')">Главная</NuxtLink><ChevronRight :size="14" />
      <NuxtLink :to="travelLink('/tours')">Туры</NuxtLink><ChevronRight :size="14" /><span>Сравнение</span>
    </nav>

    <header class="comparison-header">
      <div>
        <h1>{{ sharedMode ? 'Подборка туров' : 'Сравнение туров' }}</h1>
        <p v-if="sharedMode && shared">Снимок от {{ dateLabel(shared.createdAt) }} · доступен до {{ dateLabel(shared.expiresAt) }}</p>
        <p v-else>Сравните условия поездки и решите, какой вариант подходит именно вам.</p>
      </div>
      <div class="header-actions">
        <NuxtLink :to="travelLink('/tours')" class="secondary"><Plus :size="17" /> {{ sharedMode ? 'Найти туры' : 'Добавить тур' }}</NuxtLink>
        <button v-if="!sharedMode && displayed.length >= 2" type="button" class="primary" :disabled="sharing" @click="createShare">
          <Share2 :size="18" /> {{ sharing ? 'Создаём ссылку…' : 'Поделиться' }}
        </button>
        <button v-if="sharedMode && shared" type="button" class="primary" @click="copyCurrentLink"><Share2 :size="18" /> Поделиться</button>
      </div>
    </header>

    <section v-if="isLoading" class="comparison-empty" role="status">
      <div class="comparison-loader"></div><h2>Загружаем подборку</h2>
    </section>
    <section v-else-if="loadError" class="comparison-empty" role="alert">
      <img src="/images/map.png" alt="" />
      <h2>Подборка недоступна</h2><p>{{ loadError }}</p>
      <div class="empty-actions"><button type="button" class="secondary" @click="loadShared">Повторить</button><NuxtLink :to="travelLink('/tours')" class="primary">К поиску туров</NuxtLink></div>
    </section>
    <section v-else-if="displayed.length === 0" class="comparison-empty">
      <img src="/images/bagage.png" alt="" />
      <h2>Пока нет выбранных туров</h2><p>Добавьте из каталога два или три тура, чтобы увидеть цены и условия рядом.</p>
      <NuxtLink :to="travelLink('/tours')" class="primary">Подобрать тур <ArrowRight :size="17" /></NuxtLink>
    </section>

    <template v-else>
      <section v-if="shareUrl || shareMessage" class="share-panel" aria-label="Ссылка на сравнение">
        <div v-if="shareUrl">
          <label for="share-url">Ссылка на сохранённую подборку</label>
          <div class="share-input">
            <input id="share-url" ref="shareInput" :value="shareUrl" readonly @focus="selectShareInput" />
            <button type="button" class="secondary" @click="copyLink"><Copy :size="16" /> Копировать</button>
          </div>
          <small v-if="shareExpiry">Ссылка доступна до {{ dateLabel(shareExpiry) }}. В ней сохранены данные источников на момент создания ссылки; они могут отличаться от текущего сравнения.</small>
        </div>
        <p v-if="shareMessage" role="status">{{ shareMessage }}</p>
      </section>

      <div class="comparison-toolbar">
        <div class="toolbar-summary"><strong>{{ displayed.length }} из 3 туров</strong>
          <span v-if="displayed.length === 1">Добавьте ещё один вариант для сравнения.</span>
          <span v-else>Сравнивайте условия, а не только стоимость.</span>
        </div>
        <div class="toolbar-actions">
          <label class="difference-toggle"><input v-model="differencesOnly" type="checkbox" :disabled="displayed.length < 2" /> Только различия</label>
          <button v-if="!sharedMode" type="button" class="clear-button" @click="comparison.clear">Очистить список</button>
          <NuxtLink v-else :to="toTravel('/compare')" class="clear-button">Мои сравнения</NuxtLink>
        </div>
      </div>

      <div v-if="cheapest" class="comparison-insight" role="status">
        <Scale :size="22" />
        <div><strong>{{ cheapestName }} — меньшая полная стоимость</strong>
          <p>На {{ formatComparisonPrice(cheapest.difference, displayed[0]?.currency) }} дешевле ближайшего по цене варианта. Состав туристов совпадает; длительность и условия могут отличаться.</p></div>
      </div>
      <div v-else-if="displayed.length > 1 && !comparable" class="comparison-note">
        <Info :size="19" /> <span>Цены могут отражать разные условия или неполную стоимость. Trove не выделяет самый дешёвый тур без сопоставимых данных.</span>
      </div>

      <p class="mobile-scroll-note"><MoveHorizontal :size="15" /> Пролистайте таблицу в сторону, чтобы увидеть все туры.</p>
      <div class="comparison-scroll" tabindex="0" aria-label="Таблица сравнения туров">
        <table class="comparison-table">
          <thead>
            <tr>
              <th scope="col" class="row-label first-col"><div class="table-intro">Характеристики</div></th>
              <th v-for="item in displayed" :key="item.id" scope="col" class="offer-col">
                <div class="offer-heading">
                  <div class="offer-image">
                    <img v-if="item.image && !failedImages.includes(item.id)" :src="item.image" :alt="item.hotel" loading="lazy" @error="failedImages.push(item.id)" />
                    <ImageIcon v-else :size="30" />
                    <button v-if="!sharedMode" type="button" class="remove-offer" :aria-label="'Убрать ' + item.hotel" @click="comparison.remove(item.id)"><X :size="19" /></button>
                  </div>
                  <p class="offer-place">{{ [item.destination, item.city].filter(Boolean).join(' · ') || 'Направление не указано' }}</p>
                  <h2>{{ item.hotel }}</h2>
                  <strong class="offer-price">{{ formatComparisonPrice(item.amount, item.currency) }}</strong>
                  <small class="offer-price-type">{{ priceType(item) }}</small>
                  <span v-if="cheapest?.id === item.id" class="lowest"><Check :size="14" /> Меньшая полная цена</span>
                  <NuxtLink :to="toTravel('/tours/' + encodeURIComponent(item.id))" class="offer-link" @click="trackOffer(item.id)">Открыть тур <ArrowRight :size="16" /></NuxtLink>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="row.label">
              <th scope="row" class="row-label">{{ row.label }}</th>
              <td v-for="(value, index) in row.values" :key="displayed[index]?.id || index">{{ value }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!visibleRows.length" class="table-empty">В доступных характеристиках различий нет.</p>
      </div>

      <div class="comparison-footer-note">
        <ShieldCheck :size="20" />
        <p>Цены и условия указаны на момент получения данных от поставщика. Наличие, итоговую стоимость и бронирование необходимо уточнить в актуальном предложении. Сохранённая подборка не гарантирует доступность тура.</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowRight, Check, ChevronRight, Copy, Image as ImageIcon, Info, MoveHorizontal, Plus, Scale, Share2, ShieldCheck, X } from '@lucide/vue'
import { useComparison } from '../../composables/useComparison'
import { useApi } from '../../composables/useApi'
import { useAnalytics } from '../../composables/useAnalytics'
import { canComparePrice, cheapestOffer, formatComparisonPrice, pricePerNight, restoreSelection, SHARE_ID, type ComparisonOffer, type ComparisonShare } from '../../features/comparison/model/comparison'
import { mealName } from '../../features/tour-detail/model/presentation'

const { toTravel, travelLink } = useTravelNavigation()
useSeoMeta({ title: 'Сравнение туров — Trove', robots: 'noindex, nofollow' })
const route = useRoute()
const router = useRouter()
const api = useApi()
const analytics = useAnalytics()
const comparison = useComparison()
const sharedMode = computed(() => route.query.share !== undefined)
const shared = ref<ComparisonShare | null>(null)
const sharedLoading = ref(true)
const loadError = ref('')
const sharing = ref(false)
const shareUrl = ref('')
const shareExpiry = ref('')
const shareMessage = ref('')
const shareInput = ref<HTMLInputElement | null>(null)
const differencesOnly = ref(false)
const failedImages = ref<string[]>([])
let mounted = false
let readVersion = 0
let shareVersion = 0
const displayed = computed(() => sharedMode.value ? shared.value?.items ?? [] : comparison.items.value)
const isLoading = computed(() => sharedMode.value ? sharedLoading.value : !comparison.ready.value)
const comparable = computed(() => canComparePrice(displayed.value))
const cheapest = computed(() => cheapestOffer(displayed.value))
const cheapestName = computed(() => displayed.value.find(item => item.id === cheapest.value?.id)?.hotel || '')
const unknown = 'Не указано'
const dateLabel = (value?: string) => value && Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : unknown
const priceType = (item: ComparisonOffer) => item.priceKind === 'full' ? 'Полная цена из источника' : item.priceKind === 'offer' ? 'Цена предложения, состав уточняется' : 'Стоимость не подтверждена'
const priceTimestamp = (value?: string) => value && Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : unknown

const rows = computed(() => [
  { label: 'Тип предложения', value: (t: ComparisonOffer) => t.kind === 'package' ? 'Пакетный тур' : t.kind === 'hotel' ? 'Проживание' : unknown },
  { label: 'Дата вылета / заезда', value: (t: ComparisonOffer) => t.departureDate || unknown },
  { label: 'Длительность', value: (t: ComparisonOffer) => t.duration ? t.duration + ' ноч.' : unknown },
  { label: 'Город вылета', value: (t: ComparisonOffer) => t.kind === 'hotel' ? 'Не входит' : t.departure || unknown },
  { label: 'Туристы', value: (t: ComparisonOffer) => t.adults !== undefined && t.children !== undefined ? `${t.adults} взр.${t.children ? ' + ' + t.children + ' дет.' : ''}` : unknown },
  { label: 'Средняя цена пакета за ночь', value: (t: ComparisonOffer) => { const amount = pricePerNight(t); return amount === undefined ? 'Недостаточно данных' : formatComparisonPrice(amount, t.currency) } },
  { label: 'Звёздность', value: (t: ComparisonOffer) => t.stars ? t.stars + ' ★' : unknown },
  { label: 'Рейтинг источника', value: (t: ComparisonOffer) => t.rating ? t.rating.toLocaleString('ru-RU') : unknown },
  { label: 'Отзывы', value: (t: ComparisonOffer) => t.reviews !== undefined ? t.reviews.toLocaleString('ru-RU') : unknown },
  { label: 'Питание', value: (t: ComparisonOffer) => mealName(t.meal) || unknown },
  { label: 'Размещение', value: (t: ComparisonOffer) => t.room || unknown },
  { label: 'Прямой перелёт', value: (t: ComparisonOffer) => t.kind === 'hotel' ? 'Не входит' : t.direct ? 'Да' : 'Не подтверждён' },
  { label: 'Источник', value: (t: ComparisonOffer) => t.provider || unknown },
  { label: 'Цена обновлена', value: (t: ComparisonOffer) => priceTimestamp(t.priceUpdatedAt) },
].map(row => ({ label: row.label, values: displayed.value.map(row.value) })))
const visibleRows = computed(() => differencesOnly.value && displayed.value.length >= 2 ? rows.value.filter(row => new Set(row.values).size > 1) : rows.value)

function resetShare() { shareVersion++; sharing.value = false; shareUrl.value = ''; shareExpiry.value = ''; shareMessage.value = '' }
function selectShareInput() { shareInput.value?.select() }

function errorCode(error: unknown) { return (error as { data?: { error?: string } })?.data?.error }
async function loadShared() {
  const version = ++readVersion
  shared.value = null; loadError.value = ''; sharedLoading.value = true
  resetShare()
  if (!sharedMode.value) { sharedLoading.value = false; return }
  const id = route.query.share
  if (typeof id !== 'string' || !SHARE_ID.test(id)) {
    loadError.value = 'Некорректная ссылка.'
    sharedLoading.value = false
    return
  }
  try {
    const response = await api<ComparisonShare>('/api/comparisons/' + encodeURIComponent(id))
    if (version !== readVersion) return
    const items = restoreSelection(response.items)
    if (items.length < 2 || items.length !== response.items.length) throw new Error('INVALID_SNAPSHOT')
    shared.value = { ...response, items }
    void analytics.track('comparison_share_opened', { count: items.length })
  } catch (error) {
    if (version !== readVersion) return
    loadError.value = errorCode(error) === 'COMPARISON_NOT_FOUND'
      ? 'Срок действия ссылки истёк или подборка уже удалена.'
      : 'Не удалось загрузить сохранённые предложения. Попробуйте позже.'
  } finally {
    if (version === readVersion) sharedLoading.value = false
  }
}

async function copyLink() {
  if (!shareUrl.value) return
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    shareMessage.value = 'Ссылка скопирована.'
  } catch {
    shareMessage.value = 'Скопируйте ссылку вручную из поля со ссылкой.'
    await nextTick()
    shareInput.value?.focus(); selectShareInput()
  }
}
async function createShare() {
  if (displayed.value.length < 2 || sharing.value || sharedMode.value) return
  if (shareUrl.value) { await copyLink(); return }
  sharing.value = true; shareMessage.value = ''
  const version = ++shareVersion
  try {
    const response = await api<ComparisonShare>('/api/comparisons', { method: 'POST', body: { ids: displayed.value.map(item => item.id) } })
    if (version !== shareVersion) return
    shareUrl.value = new URL(router.resolve({ path: '/compare', query: { share: response.id } }).href, window.location.origin).href
    shareExpiry.value = response.expiresAt
    shareMessage.value = 'Ссылка создана. Скопируйте её или отправьте близким.'
    void analytics.track('comparison_shared', { count: displayed.value.length })
  } catch (error) {
    if (version !== shareVersion) return
    shareMessage.value = errorCode(error) === 'COMPARISON_OFFER_UNAVAILABLE'
      ? 'Одно из предложений уже недоступно у источника. Обновите поиск и добавьте актуальные туры.'
      : errorCode(error) === 'COMPARISON_STORAGE_UNAVAILABLE'
        ? 'Сервис сохранения ссылок временно недоступен. Сравнение на этом устройстве сохранено.'
        : 'Не удалось создать ссылку. Попробуйте ещё раз.'
  } finally { if (version === shareVersion) sharing.value = false }
}
async function copyCurrentLink() {
  shareUrl.value = new URL(router.resolve({path:'/compare',query:{share:route.query.share}}).href, window.location.origin).href
  shareExpiry.value = shared.value?.expiresAt || ''
  await copyLink()
}
function trackOffer(offerId: string) { void analytics.track('comparison_offer_clicked', { offerId, shared: sharedMode.value }) }
watch(() => comparison.items.value.map(item => item.id).join(','), () => { if (!sharedMode.value) resetShare() })
watch(() => route.query.share, () => { if (mounted) void loadShared() })
onMounted(() => {
  mounted = true
  if (sharedMode.value) void loadShared()
  else void analytics.track('comparison_opened', { count: comparison.count.value })
})
onBeforeUnmount(() => { mounted = false; readVersion++; shareVersion++ })
</script>

<style scoped lang="scss">
.comparison-page { --compare-forest:#152a11;--compare-accent:#d8f49b;--compare-canvas:#f6f7f1; padding-top:24px;padding-bottom:64px;color:var(--ink); }
.comparison-crumbs { display:flex;align-items:center;flex-wrap:wrap;gap:7px;font-size:12px;color:var(--muted); }
.comparison-crumbs a { color:inherit;text-decoration:none; }.comparison-crumbs a:hover { text-decoration:underline; }
.comparison-header { display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin:22px 0; }
.comparison-header h1 { font-family:var(--font-display);font-size:clamp(28px,4vw,44px);letter-spacing:-.045em;line-height:1.08;margin:0 0 8px }
.comparison-header p { margin:0;color:var(--muted);font-size:14px;line-height:1.5 }
.header-actions,.empty-actions,.toolbar-actions { display:flex;align-items:center;flex-wrap:wrap;gap:8px; }
.primary,.secondary,.offer-link { display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:10px 14px;border-radius:10px;font-size:13px;font-weight:800;text-decoration:none!important;cursor:pointer;transition:background .2s,border-color .2s,transform .2s;color:var(--compare-forest)!important; }
.primary { border:1px solid #bddf80;background:var(--compare-accent); }.primary:hover:not(:disabled) {background:#c6e981}.primary:disabled{opacity:.6;cursor:wait}
.secondary,.offer-link {border:1px solid var(--line-strong);background:var(--paper)}.secondary:hover,.offer-link:hover{background:var(--compare-canvas)}
.primary:active,.secondary:active,.offer-link:active{transform:scale(.98)}
.comparison-empty {display:grid;justify-items:center;text-align:center;gap:12px;padding:46px 20px;background:var(--paper);border:1px solid var(--line);border-radius:16px;min-height:300px;align-content:center}
.comparison-empty img{width:130px;height:115px;object-fit:contain;background:transparent}.comparison-empty h2{font-size:23px;margin:0}.comparison-empty p{max-width:400px;margin:0 0 4px;color:var(--muted);font-size:14px;line-height:1.5}
.comparison-loader{width:36px;height:36px;border:3px solid var(--line);border-top-color:var(--compare-forest);border-radius:50%;animation:spin .75s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
.comparison-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:18px 0 12px}
.toolbar-summary strong,.toolbar-summary span{display:block}.toolbar-summary strong{font-size:14px}.toolbar-summary span{font-size:12px;color:var(--muted);margin-top:4px}
.toolbar-actions{gap:16px}.difference-toggle{font-size:13px;display:flex;align-items:center;gap:6px;cursor:pointer}.difference-toggle input{accent-color:#52783e}
.clear-button{border:0;background:none;color:var(--muted)!important;font-size:12px;padding:7px;cursor:pointer;text-decoration:underline}
.comparison-insight,.comparison-note{display:flex;align-items:flex-start;gap:10px;border-radius:11px;padding:14px;background:#edf5db;color:var(--compare-forest);font-size:13px;line-height:1.5;margin-bottom:15px}
.comparison-insight svg,.comparison-note svg{flex-shrink:0}.comparison-insight strong{font-size:14px}.comparison-insight p{margin:3px 0 0}
.comparison-note{background:var(--compare-canvas);border:1px solid var(--line);color:var(--ink-2)}
.mobile-scroll-note{display:none}
.comparison-scroll{overflow-x:auto;border:1px solid var(--line);background:var(--paper);border-radius:14px}
.comparison-table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}
.comparison-table th,.comparison-table td{text-align:left;vertical-align:top;padding:13px 16px;border-bottom:1px solid var(--line);word-wrap:break-word;overflow-wrap:anywhere}
.comparison-table th+th,.comparison-table td{border-left:1px solid var(--line)}
.comparison-table thead th{padding-top:16px;padding-bottom:16px}.row-label{position:sticky;left:0;z-index:1;background:var(--compare-canvas);width:170px;color:var(--muted);font-size:12px;font-weight:700}
.comparison-table td{font-size:13px;color:var(--ink)}.comparison-table tbody tr:last-child td,.comparison-table tbody tr:last-child th{border-bottom:0}.table-intro{font-size:14px;color:var(--compare-forest);padding:4px 0}
.offer-col{min-width:0}.offer-heading{display:flex;flex-direction:column;align-items:stretch;gap:5px;height:100%}.offer-image{position:relative;display:grid;place-items:center;aspect-ratio:16/10;background:var(--compare-canvas);border-radius:9px;overflow:hidden;color:var(--muted)}
.offer-image img{width:100%;height:100%;object-fit:cover}.remove-offer{position:absolute;right:7px;top:7px;display:grid;place-items:center;width:35px;height:35px;border:1px solid var(--line);border-radius:50%;background:#fff;color:var(--ink);cursor:pointer}
.remove-offer:hover{background:var(--compare-accent)}
.offer-place{margin:5px 0 0;color:var(--muted);font-size:11px;font-weight:500}
.offer-heading h2{margin:0;font-size:17px;line-height:1.25;font-weight:800;overflow-wrap:anywhere}
.offer-price{font-family:var(--font-display);font-size:clamp(17px,2.4vw,27px);letter-spacing:-.03em;color:var(--compare-forest);margin-top:6px}
.offer-price-type{font-size:11px;font-weight:500;color:var(--muted)}
.lowest{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;font-size:11px;color:#355922;background:#e6f3ca;padding:4px 6px;border-radius:6px}
.offer-link{min-height:39px;margin-top:8px;font-size:12px}.table-empty{padding:15px;font-size:13px;color:var(--muted)}
.comparison-footer-note{display:flex;gap:8px;align-items:flex-start;margin:18px 0;color:var(--muted);font-size:12px;line-height:1.55}.comparison-footer-note svg{flex-shrink:0;color:#51733d}.comparison-footer-note p{margin:0}
.share-panel{padding:14px;border:1px solid var(--line-strong);border-radius:12px;background:var(--paper);margin:14px 0}.share-panel label{display:block;font-size:13px;font-weight:700;margin-bottom:8px}
.share-input{display:flex;align-items:stretch;gap:8px}.share-input input{min-width:0;flex:1;border:1px solid var(--line);border-radius:9px;padding:10px;color:var(--ink);font-size:13px}
.share-panel small,.share-panel p{font-size:12px;color:var(--muted);line-height:1.5}.share-panel small{display:block;margin-top:7px}.share-panel p{margin:7px 0 0}
@media(max-width:900px){.comparison-scroll table{min-width:calc(130px + 210px * 2);table-layout:auto}.row-label{width:130px;min-width:130px}.offer-col{width:210px;min-width:210px}.comparison-table th,.comparison-table td{padding:11px 12px}.mobile-scroll-note{display:flex;align-items:center;gap:7px;color:var(--muted);font-size:12px;margin:0 0 7px}}
@media(max-width:600px){.comparison-header{align-items:flex-start;flex-direction:column;gap:12px}.comparison-toolbar{align-items:flex-start;flex-direction:column;gap:8px}.toolbar-actions{gap:8px}.comparison-table .row-label{width:100px;min-width:100px}.comparison-table .offer-col{min-width:177px}.comparison-scroll table{min-width:454px}.offer-heading h2{font-size:15px}.comparison-table th,.comparison-table td{padding:10px}.share-input{flex-direction:column}.header-actions{width:100%}.header-actions>*{flex:1}.comparison-page{padding-top:18px}}
@media(prefers-reduced-motion:reduce){.primary,.secondary,.offer-link{transition:none}.primary:active,.secondary:active,.offer-link:active{transform:none}.comparison-loader{animation:none}}
</style>
