<template>
  <main class="tg-shell">
    <article class="tg-card">
      <span class="brand">Trove</span>
      <h1>Путешествия в Telegram</h1>
      <p v-if="busy">Подключаем приложение…</p>
      <template v-else-if="!enabled">
        <p>Интеграция пока недоступна.</p>
        <NuxtLink to="/">Перейти на сайт</NuxtLink>
      </template>
      <template v-else-if="!inside">
        <p>Откройте приложение из меню нашего Telegram-бота.</p>
        <NuxtLink to="/">Перейти на сайт</NuxtLink>
      </template>
      <template v-else-if="auth.user.value">
        <template v-if="linked && verified">
          <h2>Привет, {{ auth.user.value.firstName }}!</h2>
          <p>Ваш аккаунт подключён. Избранное и поездки будут доступны в едином профиле.</p>
          <NuxtLink class="primary" to="/">Открыть Trove</NuxtLink>
          <NuxtLink to="/account">Мой аккаунт</NuxtLink>
        </template>
        <template v-else>
          <p v-if="linked">Не удалось подтвердить, что открывший приложение Telegram соответствует текущему профилю. Закройте приложение, проверьте аккаунт и попробуйте снова.</p>
          <template v-else><p>Этот профиль ещё не связан с Telegram.</p>
          <NuxtLink to="/account/telegram" class="primary">Связать аккаунт</NuxtLink></template>
        </template>
      </template>
      <template v-else>
        <p>Войдите под своей учётной записью Telegram.</p>
        <button v-if="!unlinked" class="primary" :disabled="submitting" @click="signIn(false)">Войти через Telegram</button>
        <template v-else>
          <p>Telegram ещё не связан с аккаунтом Trove. Если у вас уже есть профиль, лучше подключить его и не создавать дубликат.</p>
          <NuxtLink class="primary" to="/account/telegram">Подключить существующий профиль</NuxtLink>
          <label class="consent"><input v-model="agreed" type="checkbox" /> Создать отдельный профиль Trove с именем и ID из Telegram.</label>
          <button :disabled="submitting || !agreed" @click="signIn(true)">Создать новый профиль</button>
        </template>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </article>
  </main>
</template>

<script setup lang="ts">
import { useAuth, type AuthUser } from '@composables/useAuth'
import { useApi } from '@composables/useApi'
definePageMeta({ layout: false })
type WebApp = { initData: string; ready: () => void; expand: () => void }
type TelegramWindow = Window & { Telegram?: { WebApp?: WebApp } }
const auth = useAuth()
const api = useApi()
const busy = ref(true), enabled = ref(false), inside = ref(false), linked = ref(false)
const verified = ref(false)
const submitting = ref(false), unlinked = ref(false), agreed = ref(false), error = ref('')
let initData = ''

function webApp() { return (window as TelegramWindow).Telegram?.WebApp }
function loadSdk() {
  if (webApp()) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-web-app.js'
    const timeout = window.setTimeout(() => reject(new Error('SDK_TIMEOUT')), 8000)
    script.onload = () => { clearTimeout(timeout); resolve() }
    script.onerror = () => { clearTimeout(timeout); reject(new Error('SDK_FAILED')) }
    document.head.appendChild(script)
  })
}
async function status() {
  const result = await api<{ enabled: boolean; linked: boolean }>('/api/telegram/status')
  enabled.value = result.enabled
  linked.value = result.linked
}
onMounted(async () => {
  try {
    await status()
    if (!enabled.value) return
    await loadSdk()
    const sdk = webApp()
    initData = sdk?.initData ?? ''
    inside.value = Boolean(initData)
    sdk?.ready()
    sdk?.expand()
    auth.initialized.value = false
    await auth.load()
    await status()
    if (inside.value && auth.user.value && linked.value) {
      await api('/api/auth/telegram/login', { method: 'POST', body: { initData, create: false } })
      verified.value = true; initData = ''
    }
  } catch { error.value = 'Не удалось подключиться. Попробуйте открыть приложение заново.' }
  finally { busy.value = false }
})
async function signIn(create: boolean) {
  if (submitting.value || !initData || (create && !agreed.value)) return
  submitting.value = true; error.value = ''
  try {
    await api<{ user: AuthUser }>('/api/auth/telegram/login', { method: 'POST', body: { initData, create } })
    initData = ''
    auth.initialized.value = false
    await auth.load()
    if (!auth.user.value) throw new Error('COOKIE_UNAVAILABLE')
    await status()
    verified.value = linked.value
  } catch (e: any) {
    const code = e?.data?.error
    if (code === 'ACCOUNT_NOT_LINKED') unlinked.value = true
    else if (code === 'TELEGRAM_INIT_DATA_EXPIRED' || code === 'TELEGRAM_INIT_DATA_USED') error.value = 'Закройте и заново откройте приложение из бота.'
    else if (code === 'TELEGRAM_LINK_CONFLICT') error.value = 'Завершите привязку в личном кабинете или дождитесь истечения ссылки.'
    else error.value = 'Не удалось войти. Проверьте подключение и откройте приложение заново.'
  } finally { submitting.value = false }
}
</script>

<style scoped lang="scss">
.tg-shell { min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: var(--tg-theme-bg-color, #f5f7f9); color: var(--tg-theme-text-color, #14221d); }
.tg-card { width: min(100%, 440px); display: grid; gap: 16px; padding: 24px; border-radius: 20px; background: var(--tg-theme-secondary-bg-color, #fff); }
.brand { font-size: 24px; font-weight: 800; } h1 { font-size: 28px; line-height: 1.15; } h2 { font-size: 20px; } p { line-height: 1.55; }
button, .primary { display: block; padding: 13px 15px; border: 0; border-radius: 12px; font: inherit; text-align: center; cursor: pointer; text-decoration: none; }
.primary { color: var(--tg-theme-button-text-color, #fff); background: var(--tg-theme-button-color, #14744b); }
button:disabled { opacity: .5; cursor: not-allowed; } .consent { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; } .error { color: #b94040; }
</style>
