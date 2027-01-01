<template>
  <div class="tg-shell" :style="safeStyle">
    <template v-if="showApp">
      <header class="mini-topbar">
        <NuxtLink :to="root" aria-label="Trove, главная"><img src="/logo/trove-logo.svg" alt="" /><span class="mini-wordmark">Trove</span></NuxtLink>
        <span v-if="preview" class="preview-label">Локальный просмотр</span>
        <div class="top-tools">
        <NuxtLink :to="root + '/favorites'" class="top-action" aria-label="Избранное"><Heart :size="20"/></NuxtLink>
        <NuxtLink :to="root + '/compare'" class="top-action" aria-label="Сравнить туры"><Scale :size="21"/><span v-if="comparison.count.value">{{ comparison.count.value }}</span></NuxtLink>
        </div>
      </header>
      <main v-if="preview && !auth.user.value && protectedPreview" class="preview-login">
        <h1>Войди в Trove</h1>
        <p>В локальном просмотре данные аккаунта доступны только после обычного входа на сайте.</p>
        <NuxtLink to="/auth/login" class="trove-button">Войти на сайте</NuxtLink>
        <NuxtLink :to="root + '/search'">К поиску туров</NuxtLink>
      </main>
      <div v-else class="mini-content"><NuxtPage /></div>
      <MiniAppNavigation />
    </template>
    <main v-else class="tg-gate">
      <article class="tg-card">
        <img class="gate-logo" src="/logo/trove-logo.svg" alt="Trove" />
        <img class="gate-sticker" src="/images/bagage.png" alt="" aria-hidden="true" />
        <h1>Путешествия в Telegram</h1>
        <p v-if="busy" role="status">Подключаем приложение…</p>
        <template v-else-if="!enabled">
          <p>Интеграция пока недоступна.</p>
          <NuxtLink to="/" class="secondary">Перейти на сайт</NuxtLink>
          <NuxtLink v-if="devMode" :to="{path: root, query: {preview: '1'}}" class="secondary" @click="beginPreview">Локальный просмотр</NuxtLink>
        </template>
        <template v-else-if="!inside">
          <p>Откройте приложение из меню нашего Telegram-бота.</p>
          <NuxtLink to="/" class="secondary">Перейти на сайт</NuxtLink>
          <NuxtLink v-if="devMode" :to="{path: root, query: {preview: '1'}}" class="secondary" @click="beginPreview">Локальный просмотр</NuxtLink>
        </template>
        <template v-else-if="auth.user.value">
          <template v-if="linked">
            <p>Не удалось подтвердить, что Telegram соответствует текущему профилю. Закройте приложение, проверьте аккаунт и попробуйте снова.</p>
          </template>
          <template v-else>
            <p>Этот профиль ещё не связан с Telegram.</p>
            <button type="button" class="primary" @click="openAccountLink">Связать аккаунт на сайте</button>
          </template>
        </template>
        <template v-else>
          <p>Войдите под своей учётной записью Telegram.</p>
          <button v-if="!unlinked && initAvailable" class="primary" :disabled="submitting" @click="signIn(false)">Войти через Telegram</button>
          <p v-else-if="!initAvailable">Закройте и заново откройте приложение из бота, чтобы войти.</p>
          <template v-else>
            <p>Telegram ещё не связан с аккаунтом Trove. Если у вас уже есть профиль, лучше подключить его и не создавать дубликат.</p>
            <button class="primary" @click="openAccountLink">Подключить существующий профиль</button>
            <label class="consent"><input v-model="agreed" type="checkbox" /> Создать отдельный профиль Trove с именем и ID из Telegram.</label>
            <button class="secondary" :disabled="submitting || !agreed" @click="signIn(true)">Создать новый профиль</button>
          </template>
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </article>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Scale, Heart } from '@lucide/vue'
import { useAuth, type AuthUser } from '@composables/useAuth'
import { useApi } from '@composables/useApi'
import { useComparison } from '@composables/useComparison'
import { usePersonalization } from '@composables/usePersonalization'
import { useAnalytics } from '@composables/useAnalytics'
import { useCommerceAttribution } from '@composables/useCommerceAttribution'
import MiniAppNavigation from '@features/telegram/ui/MiniAppNavigation.vue'
import { canRenderMini, miniBackPath, miniRoot, miniSection } from '@features/telegram/model/navigation'
import { loadTelegramSdk, safeInset, type TelegramWebApp } from '@features/telegram/model/sdk'
import { buildCatalogQuery, parseCatalogQuery } from '@features/filters/model/catalogQuery'
definePageMeta({ layout: false })
useSeoMeta({ title: 'Trove Mini App', robots: 'noindex, nofollow' })
useHead({meta:[{name:'viewport',content:'width=device-width, initial-scale=1, viewport-fit=cover'}]})
const devMode = import.meta.dev
const auth = useAuth(), api = useApi(), comparison = useComparison(), personalization = usePersonalization()
const analytics = useAnalytics(), attribution = useCommerceAttribution(), route = useRoute()
const root = computed(() => miniRoot(route.path) ?? '/telegram')
const busy = ref(true), enabled = ref(false), inside = ref(false), linked = ref(false), preview = ref(false)
const verifiedId = ref<string | null>(null)
const submitting = ref(false), unlinked = ref(false), agreed = ref(false), error = ref('')
const initAvailable = ref(false)
const lastCatalog = useState<Record<string, string | undefined> | null>('trove-mini-catalog-query', () => null)
const safeStyle = ref<Record<string,string>>({})
let initData = ''
let sdk: TelegramWebApp | undefined
let disposed = false
const showApp = computed(() => canRenderMini({dev:devMode,preview:preview.value,busy:busy.value,inside:inside.value,linked:linked.value,verifiedUserId:verifiedId.value,activeUserId:auth.user.value?.id}))
const protectedPreview = computed(() => ['favorites','radar'].includes(miniSection(route.path) ?? ''))

function setInit(value: string) { initData = value; initAvailable.value = Boolean(value) }
function clearPersonalization() {
  personalization.favorites.value = []; personalization.viewed.value = []; personalization.savedSearches.value = []
  personalization.preferences.value = { destinations: [], departures: [] }; personalization.loaded.value = false
}
function updateInsets() {
  const edges = ['top','right','bottom','left'] as const
  safeStyle.value = Object.fromEntries(edges.map(edge => {
    const inset = safeInset(sdk?.safeAreaInset?.[edge], sdk?.contentSafeAreaInset?.[edge])
    return ['--tg-' + edge, 'max(env(safe-area-inset-' + edge + ', 0px), ' + inset + 'px)']
  }))
}
function nativeBack() {
  const destination = miniBackPath(route.path, Boolean(lastCatalog.value),route.query)
  void navigateTo(destination === root.value + '/tours' ? {path:destination,query:lastCatalog.value ?? {}} : destination)
}
function updateBack() {
  try {
    if (showApp.value && route.path !== root.value && route.path !== root.value + '/') sdk?.BackButton?.show()
    else sdk?.BackButton?.hide()
  } catch { /* SDK feature unavailable on older clients */ }
}
function attachSdk() {
  try { sdk?.ready?.(); sdk?.expand?.() } catch { /* older WebViews */ }
  try {
    sdk?.BackButton?.onClick(nativeBack)
    sdk?.onEvent?.('safeAreaChanged', updateInsets)
    sdk?.onEvent?.('contentSafeAreaChanged', updateInsets)
  } catch { /* optional SDK features */ }
  updateInsets()
}
async function status() {
  const result = await api<{ enabled: boolean; linked: boolean }>('/api/telegram/status')
  enabled.value = result.enabled; linked.value = result.linked
}
async function beginPreview() {
  if (!devMode || disposed) return
  // Only dev frontend presentation is bypassed. All API permissions remain normal.
  preview.value = true; error.value = ''; busy.value = true
  try { auth.initialized.value = false; await auth.load() }
  finally { busy.value = false }
}
function openAccountLink() {
  const url = new URL('/account/telegram', location.origin).href
  if (sdk?.openLink && location.protocol === 'https:') sdk.openLink(url)
  else void navigateTo('/account/telegram')
}
function enter(user: AuthUser) {
  // Always repopulate private user-specific state from the real account.
  clearPersonalization(); verifiedId.value = user.id; setInit('')
  void personalization.load(true)
  const tagged = route.query.utm_source
  attribution.capture(typeof tagged === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(tagged) ? route.query : {utm_source:'telegram',utm_medium:'mini_app'})
  void analytics.track('conversion_visit')
}
function loginError(e: any) {
  const code = e?.data?.error
  if (code === 'ACCOUNT_NOT_LINKED') unlinked.value = true
  else if (code === 'TELEGRAM_INIT_DATA_EXPIRED' || code === 'TELEGRAM_INIT_DATA_USED') {
    setInit(''); error.value = 'Закройте и заново откройте приложение из бота.'
  } else if (code === 'TELEGRAM_LINK_CONFLICT') error.value = 'Завершите привязку в личном кабинете или дождитесь истечения ссылки.'
  else if (code === 'ACTIVE_SESSION') error.value = 'Текущий аккаунт не соответствует Telegram. Откройте приложение в правильном аккаунте.'
  else error.value = 'Не удалось войти. Проверьте подключение и откройте приложение заново.'
}
async function signIn(create: boolean) {
  if (submitting.value || !initData || (create && !agreed.value) || disposed) return
  submitting.value = true; error.value = ''
  try {
    const result = await api<{user: AuthUser}>('/api/auth/telegram/login', {method:'POST',body:{initData,create}})
    setInit('')
    auth.initialized.value = false
    const account = await auth.load()
    if (!account || account.id !== result.user.id) throw new Error('COOKIE_UNAVAILABLE')
    await status()
    if (!linked.value) throw new Error('TELEGRAM_LINK_UNAVAILABLE')
    if (!disposed) enter(account)
  } catch (e) { loginError(e) }
  finally { submitting.value = false }
}
onMounted(async () => {
  if (devMode && route.query.preview === '1') { await beginPreview(); return }
  try {
    sdk = await loadTelegramSdk().catch(() => undefined)
    if (disposed) return
    setInit(sdk?.initData ?? ''); inside.value = Boolean(initData)
    attachSdk()
    await status()
    if (!enabled.value || !inside.value || disposed) return
    auth.initialized.value = false
    await auth.load()
    await status()
    if (auth.user.value && linked.value) await signIn(false)
  } catch { error.value = 'Не удалось подключиться. Попробуйте открыть приложение заново.' }
  finally { busy.value = false }
})
watch([() => route.fullPath, showApp], () => {
  if (showApp.value && route.path === root.value + '/tours') lastCatalog.value = buildCatalogQuery(parseCatalogQuery(route.query))
  updateBack()
}, {immediate:true, flush:'post'})
watch(() => auth.user.value?.id, (id, previous) => {
  if (previous && previous !== id) { verifiedId.value = null; clearPersonalization() }
})
onBeforeUnmount(() => {
  disposed = true; setInit('')
  try { sdk?.BackButton?.offClick(nativeBack); sdk?.BackButton?.hide(); sdk?.offEvent?.('safeAreaChanged',updateInsets); sdk?.offEvent?.('contentSafeAreaChanged',updateInsets) } catch { /* older WebViews */ }
})
</script>

<style scoped lang="scss">
.top-tools{display:flex;gap:6px;flex:none}.tg-shell{--tg-top:env(safe-area-inset-top,0px);--tg-bottom:env(safe-area-inset-bottom,0px);--tg-left:env(safe-area-inset-left,0px);--tg-right:env(safe-area-inset-right,0px);--mini-nav-height:calc(64px + var(--tg-bottom));--header-height:56px;min-height:100dvh;background:var(--canvas);color:var(--ink);padding:var(--tg-top) var(--tg-right) 0 var(--tg-left)}
.mini-topbar{position:sticky;top:var(--tg-top);z-index:90;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 16px;min-height:56px;background:var(--paper);border-bottom:1px solid var(--line);max-width:1280px;margin:auto}.mini-topbar img{width:42px;height:42px;object-fit:contain;background:none;display:block}.gate-logo{width:72px;height:72px;object-fit:contain;background:none;display:block}.mini-wordmark{font-family:var(--font-display);font-weight:850;font-size:23px;letter-spacing:-.05em;margin-left:4px}.mini-topbar a{display:flex;align-items:center;text-decoration:none}.top-action{position:relative;display:grid;place-items:center;min-width:42px;min-height:42px;justify-content:center;border-radius:11px;background:var(--surface);color:var(--forest)}.top-action span{position:absolute;top:-3px;right:-2px;min-width:18px;height:18px;padding:0 4px;display:grid;place-items:center;border-radius:999px;background:var(--brand);color:#fff;font-size:10px;font-weight:800}.preview-label{font-size:10px;color:var(--muted);max-width:124px;text-align:right}
.mini-content{min-width:0;max-width:1280px;margin:auto;padding-bottom:calc(var(--mini-nav-height) + 10px)}.mini-content :deep(.compare-tray){bottom:calc(var(--mini-nav-height) + 8px);max-width:740px}.mini-content :deep(.mobile-booking-bar){bottom:var(--mini-nav-height)}.mini-content :deep(.booking-column){top:74px}.mini-content :deep(.trove-container){max-width:calc(100% - 24px)}
@media(hover:none) and (prefers-reduced-motion:no-preference){.mini-content :deep(.tour-card:active){transform:scale(.987)}}
.tg-gate{min-height:calc(100dvh - var(--tg-top));display:grid;place-items:center;padding:24px;padding-bottom:calc(24px + var(--tg-bottom))}.tg-card{position:relative;width:min(100%,440px);display:grid;gap:14px;padding:24px;border:1px solid var(--line);border-radius:18px;background:var(--paper)}.gate-sticker{position:absolute;width:82px;height:82px;right:13px;top:8px;object-fit:contain;background:none;pointer-events:none}.tg-card h1{font-family:var(--font-display);font-size:28px;line-height:1.15;letter-spacing:-.04em;margin:0}.tg-card p{font-size:14px;margin:0;line-height:1.55}.tg-card button,.primary,.secondary{padding:12px 15px;border:1px solid var(--line-strong);border-radius:11px;font:inherit;font-weight:800;font-size:14px;text-align:center;cursor:pointer;text-decoration:none;background:var(--paper);color:var(--ink);min-height:46px}.tg-card .primary{background:#d8f49b;color:#152a11;border-color:#c0dd83}.tg-card button:disabled{opacity:.5;cursor:not-allowed}.consent{display:flex;align-items:flex-start;gap:8px;font-size:13px}.error{color:var(--danger)}.preview-login{max-width:640px;margin:auto;padding:28px 16px calc(var(--mini-nav-height) + 20px);display:grid;gap:14px}.preview-login h1{font-size:28px;line-height:1.1;margin:0}.preview-login p{color:var(--ink-2);margin:0}.preview-login .trove-button{width:fit-content}
</style>
