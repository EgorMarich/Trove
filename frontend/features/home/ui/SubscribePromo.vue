<template>
  <section class="subscribe">
    <div class="subscribe-inner trove-container">
      <div class="subscribe-copy">
        <span class="kicker">Промокод на первую поездку</span>
        <h2>Скидка на первый тур</h2>
        <p>
          Оставьте почту — пришлём код на скидку и будем присылать только лучшие
          подборки туров. Без спама.
        </p>
      </div>

      <form class="subscribe-form" @submit.prevent="submit">
        <div class="field">
          <label for="subscribe-email">Email</label>
          <input
            id="subscribe-email"
            v-model.trim="email"
            type="email"
            autocomplete="email"
            placeholder="you@example.com"
            :disabled="loading || success"
            required
          />
        </div>

        <label class="consent">
          <input
            v-model="consent"
            type="checkbox"
            :disabled="loading || success"
          />
          <span>
            Я даю согласие на обработку моих персональных данных для получения
            промокода и рекламных рассылок.
            <NuxtLink to="/legal/privacy" target="_blank">Политика конфиденциальности</NuxtLink>
          </span>
        </label>

        <button
          type="submit"
          class="subscribe-btn"
          :disabled="loading || success || !consent || !email"
        >
          {{ loading ? 'Отправляем…' : success ? 'Готово ✓' : 'Получить промокод' }}
        </button>

        <p v-if="error" class="subscribe-error">{{ error }}</p>

        <div v-if="success" class="subscribe-success">
          <strong>Промокод: {{ promo }}</strong>
          <span>Мы отправили его на {{ email }}. Проверьте почту.</span>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useApi } from '../../../composables/useApi'

const api = useApi()

const email = ref('')
const consent = ref(false)
const loading = ref(false)
const success = ref(false)
const error = ref('')
const promo = ref('')

const submit = async () => {
  if (!email.value || !consent.value) return
  loading.value = true
  error.value = ''
  try {
    const res = await api<{ ok: boolean; promo: string }>('/api/subscribe', {
      method: 'POST',
      body: {
        email: email.value,
        consent: consent.value,
        // IP и user-agent бекенд возьмёт из запроса сам
      },
    })
    promo.value = res.promo
    success.value = true
  } catch (e: any) {
    error.value = e?.data?.error === 'CONSENT_REQUIRED'
      ? 'Нужно согласие на обработку данных.'
      : e instanceof Error
        ? e.message
        : 'Не удалось отправить. Попробуйте позже.'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped lang="scss">
.subscribe {
  margin-top: 48px;
  background: linear-gradient(135deg, #0e3023 0%, #123c2b 100%);
  border-radius: 24px;
  overflow: hidden;
}
.subscribe-inner {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 40px;
  align-items: center;
  padding: 40px 0;
  color: #fff;
}

.kicker {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: .1em;
  color: #8bd1ac;
  font-weight: 800;
}
.subscribe-copy h2 {
  margin: 8px 0 12px;
  font-family: var(--font-display);
  font-size: clamp(28px, 3.4vw, 42px);
  line-height: 1.02;
  letter-spacing: -.04em;
  color: #fff;
}
.subscribe-copy p {
  margin: 0;
  color: #c8d8cf;
  font-size: 14px;
  line-height: 1.6;
  max-width: 460px;
}

.subscribe-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: #fff;
  padding: 24px;
  border-radius: 18px;
  color: var(--ink);
}
.field label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 800;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: .06em;
}
.field input {
  width: 100%;
  height: 48px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 11px;
  font-size: 14px;
  background: var(--paper);
}
.field input:focus {
  outline: none;
  border-color: var(--brand);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 20%, transparent);
}

.consent {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.5;
  cursor: pointer;
}
.consent input { margin-top: 3px; flex: 0 0 auto; }
.consent a {
  color: var(--brand-dark);
  font-weight: 700;
  text-decoration: underline;
}

.subscribe-btn {
  min-height: 48px;
  border: 0;
  border-radius: 11px;
  background: var(--brand);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background .2s, transform .2s;
}
.subscribe-btn:hover:not(:disabled) {
  background: var(--brand-dark);
  transform: translateY(-1px);
}
.subscribe-btn:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.subscribe-error {
  margin: 0;
  color: var(--danger);
  font-size: 12px;
}

.subscribe-success {
  padding: 12px 14px;
  border-radius: 11px;
  background: #eef8f2;
  border: 1px solid #cbe8d8;
  font-size: 12px;
}
.subscribe-success strong {
  display: block;
  font-size: 15px;
  color: #1f8a4c;
  letter-spacing: .04em;
}
.subscribe-success span {
  display: block;
  margin-top: 4px;
  color: var(--muted);
}

@media (max-width: 900px) {
  .subscribe-inner {
    grid-template-columns: 1fr;
    gap: 24px;
    padding: 32px 0;
  }
}
</style>