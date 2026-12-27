<template>
  <main class="mini-profile">
    <h1>Мой Trove</h1>
    <section v-if="auth.user.value" class="profile-card">
      <div class="avatar"><UserRound :size="25" /></div>
      <div><h2>{{ auth.user.value.firstName }} {{ auth.user.value.lastName }}</h2><p>Единый аккаунт Trove</p></div>
    </section>
    <p v-else class="profile-note">Для избранного и Radar войди в аккаунт Trove. В локальном режиме можно использовать обычную авторизацию на сайте.</p>
    <section class="profile-links">
      <NuxtLink v-for="link in links" :key="link.path" :to="root + link.path"><component :is="link.icon" :size="21"/><span>{{ link.label }}</span><ChevronRight :size="17" /></NuxtLink>
      <a href="/account" @click.prevent="openSite"><Globe :size="21"/><span>Личный кабинет на сайте</span><ArrowUpRight :size="17" /></a>
      <button v-if="auth.user.value" type="button" class="logout" :disabled="busy" @click="logout"><LogOut :size="21"/><span>{{ busy ? 'Выходим…' : 'Выйти' }}</span><ChevronRight :size="17"/></button>
    </section>
    <p v-if="logoutError" role="alert">{{ logoutError }}</p>
  </main>
</template>

<script setup lang="ts">
import { UserRound, Heart, TrendingDown, Scale, ChevronRight, LogOut, Globe, ArrowUpRight } from '@lucide/vue'
import { useAuth } from '@composables/useAuth'
import { useApi } from '@composables/useApi'
import { miniRoot } from '@features/telegram/model/navigation'
import { webApp } from '@features/telegram/model/sdk'
definePageMeta({ layout: false })
const auth = useAuth(), api = useApi(), route = useRoute()
const root = computed(() => miniRoot(route.path) ?? '/telegram')
const busy = ref(false)
const links = [
  { path: '/favorites', label: 'Избранное', icon: Heart },
  { path: '/compare', label: 'Сравнение туров', icon: Scale },
  { path: '/radar', label: 'Отслеживание цены', icon: TrendingDown },
]
function openSite() {
  const sdk = webApp()
  if (sdk?.initData && sdk.openLink && location.protocol === 'https:') sdk.openLink(new URL('/account', location.origin).href)
  else void navigateTo('/account')
}
async function logout() {
  busy.value = true; logoutError.value = ''
  try {
    // Don't report logout success if the server failed to revoke the session.
    await api('/api/auth/logout', { method: 'POST' })
    auth.user.value = null
    auth.initialized.value = true
    await navigateTo(root.value)
  } catch {
    // A server-side session remains valid until revocation succeeds.
    logoutError.value = 'Не удалось выйти. Попробуй ещё раз.'
  } finally { busy.value = false }
}
const logoutError = ref('')
</script>
<style scoped lang="scss">
.mini-profile{width:min(640px,100%);margin:auto;padding:14px 16px 28px;display:grid;gap:16px}h1{margin:0;font-family:var(--font-display);font-size:30px;letter-spacing:-.035em}.profile-card{display:flex;gap:13px;align-items:center;padding:16px;background:var(--paper);border:1px solid var(--line);border-radius:16px}.avatar{display:grid;place-items:center;width:50px;height:50px;flex-shrink:0;border-radius:14px;background:var(--green-soft);color:var(--forest)}h2{font-size:19px;line-height:1.2;margin:0;overflow-wrap:anywhere}p{color:var(--muted);font-size:13px;margin:5px 0 0}.profile-links{display:grid;border:1px solid var(--line);background:var(--paper);border-radius:16px;overflow:hidden}.profile-links a,.profile-links button{display:flex;align-items:center;gap:12px;padding:15px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);text-decoration:none;font-size:14px;cursor:pointer;text-align:left;min-height:52px}.profile-links span{flex:1}.profile-links > :last-child{border-bottom:0}.profile-links button.logout{color:var(--danger)}.profile-links a:active,.profile-links button:active{background:var(--surface)}.profile-links button:disabled{opacity:.6}
</style>
