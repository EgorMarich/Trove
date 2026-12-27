<template>
  <main class="link-page">
    <NuxtLink to="/account">← Личный кабинет</NuxtLink>
    <h1>Telegram</h1>
    <p>Свяжите аккаунты, чтобы использовать Trove на сайте и в Telegram.</p>
    <p v-if="loading">Загрузка…</p>
    <p v-else-if="!enabled">Интеграция пока недоступна.</p>
    <template v-else-if="!auth.user.value">
      <NuxtLink to="/auth/login?redirect=/account/telegram" class="primary">Войти в свой аккаунт</NuxtLink>
    </template>
    <p v-else-if="linked" role="status">Telegram успешно подключён. Персональные рассылки пока не запущены.</p>
    <p v-else-if="!canLink">Привязка доступна только для обычного аккаунта с паролем.</p>
    <template v-else>
      <form v-if="!challenge" @submit.prevent="begin">
        <label>Подтвердите пароль<input v-model="password" type="password" autocomplete="current-password" maxlength="512" required /></label>
        <button class="primary" :disabled="busy">Получить ссылку для привязки</button>
      </form>
      <section v-else class="steps">
        <p>1. Откройте ссылку и нажмите «Запустить» в боте. Она действительна 10 минут.</p>
        <a class="primary" :href="challenge.url" target="_blank" rel="noopener noreferrer">Открыть Telegram</a>
        <p>2. Вернитесь сюда и проверьте, какой аккаунт Telegram ответил.</p>
        <button :disabled="busy" @click="check">Проверить подключение</button>
        <p v-if="state === 'pending'" role="status">Ожидаем подтверждения в Telegram.</p>
        <template v-if="state === 'claimed'">
          <p role="status">Telegram: <strong>{{ displayName }}</strong> · ID …{{ idSuffix }}</p>
          <p>Подтверждайте только если это ваш аккаунт.</p>
          <button class="primary" :disabled="busy" @click="confirm">Подтвердить привязку</button>
        </template>
        <button :disabled="busy" @click="reset">Получить новую ссылку</button>
      </section>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </main>
</template>

<script setup lang="ts">
import { useAuth } from '@composables/useAuth'
import { useApi } from '@composables/useApi'
const api = useApi(), auth = useAuth()
const loading = ref(true), busy = ref(false), enabled = ref(false), linked = ref(false), canLink = ref(false)
const password = ref(''), state = ref(''), error = ref(''), displayName = ref(''), idSuffix = ref('')
const challenge = ref<{ id: string; url: string; expiresAt: string } | null>(null)
async function refresh() {
  const result = await api<{enabled: boolean; linked: boolean; canLink: boolean}>('/api/telegram/status')
  enabled.value = result.enabled; linked.value = result.linked; canLink.value = result.canLink
}
onMounted(async () => {
  try { await auth.load(); await refresh() }
  catch { error.value = 'Не удалось получить статус подключения.' }
  finally { loading.value = false }
})
function failure(e: any) {
  const code = e?.data?.error
  error.value = code === 'INVALID_CREDENTIALS' ? 'Неверный пароль.'
    : code === 'TELEGRAM_LINK_EXPIRED' ? 'Ссылка истекла. Получите новую.'
    : code === 'TELEGRAM_LINK_CONFLICT' ? 'Этот Telegram уже связан с другим профилем. Автоматическое объединение недоступно.'
    : 'Не удалось выполнить действие. Попробуйте ещё раз.'
}
function reset() { challenge.value = null; state.value = ''; error.value = ''; displayName.value = ''; idSuffix.value = '' }
async function begin() {
  busy.value = true; error.value = ''
  try { challenge.value = await api<{ id: string; url: string; expiresAt: string }>('/api/auth/telegram/link/start', { method: 'POST', body: { password: password.value } }) }
  catch (e) { failure(e) }
  finally { password.value = ''; busy.value = false }
}
async function check() {
  if (!challenge.value) return
  busy.value = true; error.value = ''
  try {
    const item = await api<{state: string; displayName?: string; idSuffix?: string}>('/api/auth/telegram/link/status', { query: { id: challenge.value.id } })
    state.value = item.state; displayName.value = item.displayName ?? ''; idSuffix.value = item.idSuffix ?? ''
  } catch (e) { state.value = ''; failure(e) } finally { busy.value = false }
}
async function confirm() {
  if (!challenge.value || state.value !== 'claimed') return
  busy.value = true; error.value = ''
  try {
    await api('/api/auth/telegram/link/confirm', { method: 'POST', body: { id: challenge.value.id } })
    linked.value = true; canLink.value = false; reset()
  } catch (e) { failure(e) } finally { busy.value = false }
}
</script>

<style scoped lang="scss">
.link-page { max-width: 720px; margin: 0 auto; padding: 40px 20px 72px; display: grid; gap: 16px; }
h1 { font-size: 36px; } p { line-height: 1.6; } form, .steps { display: grid; gap: 16px; max-width: 480px; } label { display: grid; gap: 8px; }
input, button, .primary { font: inherit; padding: 12px 16px; border: 1px solid #dfe5e1; border-radius: 10px; }
.primary { display: inline-block; background: #14744b; color: white; text-align: center; text-decoration: none; border: 0; width: fit-content; }
button { cursor: pointer; } button:disabled { opacity: .5; cursor: not-allowed; } .error { color: #b94040; }
</style>
