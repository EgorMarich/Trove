<template>
  <div>
    <div class="admin-page-head">
      <div>
        <NuxtLink to="/admin/tours" class="back-link">← Все туры</NuxtLink>
        <h1>{{ form.titleOverride || item?.offer?.hotel || 'Тур' }}</h1>
        <p>{{ item?.offer?.provider }} · {{ item?.offer?.providerOfferId }}</p>
      </div>
      <div class="actions">
        <span class="pill" :class="form.isActive ? 'success' : 'warn'">
          {{ form.isActive ? 'Активен' : 'Скрыт' }}
        </span>
        <button class="btn primary" :disabled="saving" @click="save">
          {{ saving ? 'Сохраняем…' : 'Сохранить' }}
        </button>
      </div>
    </div>

    <div v-if="item" class="tour-admin-grid">
      <!-- БЛОК 1: ТУР -->
      <section class="admin-card tour-card">
        <div class="gallery">
          <img :src="activeImage" :alt="item.offer.hotel" class="gallery-main" />
          <div v-if="item.offer.images?.length > 1" class="gallery-thumbs">
            <button
              v-for="(img, i) in item.offer.images"
              :key="i"
              type="button"
              class="thumb"
              :class="{ active: i === activeIndex }"
              @click="activeIndex = i"
            >
              <img :src="img" alt="" />
            </button>
          </div>
        </div>

        <div class="tour-body">
          <div class="tour-head">
            <div>
              <span class="pill">{{ item.offer.provider }}</span>
              <h2>{{ form.titleOverride || item.offer.hotel }}</h2>
              <p>{{ item.offer.destination }} · {{ item.offer.city }}</p>
            </div>
            <div class="rating">
              ★ {{ (item.offer.rating / 2).toFixed(1) }} / 5
              <small v-if="item.offer.reviews">· {{ item.offer.reviews }} отзывов</small>
            </div>
          </div>

          <div v-if="item.offer.services?.length" class="chips">
            <span v-for="s in item.offer.services" :key="s" class="chip">{{ s }}</span>
          </div>

          <div v-if="item.offer.tourFlags?.length" class="chips">
            <span v-for="f in item.offer.tourFlags" :key="f" class="chip chip--flag">{{ f }}</span>
          </div>

          <p v-if="item.offer.description" class="desc" :class="{ expanded: descExpanded }">
            {{ item.offer.description }}
          </p>
          <button
            v-if="item.offer.description && item.offer.description.length > 200"
            type="button"
            class="link-btn"
            @click="descExpanded = !descExpanded"
          >
            {{ descExpanded ? 'Свернуть' : 'Читать полностью' }}
          </button>

          <div class="tour-meta">
            <div><small>Вылет</small><strong>{{ item.offer.departureDate }}</strong></div>
            <div><small>Ночей</small><strong>{{ item.offer.duration }}</strong></div>
            <div><small>Питание</small><strong>{{ mealLabel[item.offer.meal] ?? item.offer.meal }}</strong></div>
            <div><small>Номер</small><strong>{{ item.offer.room }}</strong></div>
          </div>

          <div class="price-row">
            <div>
              <small>{{ item.offer.fullPrice ? 'Полная цена' : 'Цена поиска' }}</small>
              <strong>{{ money(item.offer.fullPrice ?? item.offer.price) }} {{ item.offer.currency }}</strong>
            </div>
            <a
              v-if="item.offer.tourUrl"
              :href="item.offer.tourUrl"
              target="_blank"
              rel="noopener"
              class="btn"
            >
              Открыть у оператора →
            </a>
          </div>
        </div>
      </section>

      <!-- БЛОК 2: УПРАВЛЕНИЕ -->
      <section class="admin-card">
        <h2>Управление витриной</h2>

        <div class="field">
          <label>Название в Trove</label>
          <input v-model="form.titleOverride" class="input" :placeholder="item.offer.hotel" />
        </div>

        <div class="field">
          <label>Описание в Trove</label>
          <textarea
            v-model="form.descriptionOverride"
            class="textarea small"
            :placeholder="item.offer.description || 'Короткое описание'"
          />
        </div>

        <div class="field">
          <label>Badge</label>
          <select v-model="form.badgeOverride" class="select">
            <option value="">Без badge</option>
            <option value="recommended">Recommended</option>
            <option value="hot">Hot</option>
            <option value="sale">Sale</option>
            <option value="new">New</option>
          </select>
        </div>

        <div class="field">
          <label>Теги, через запятую</label>
          <input v-model="tagsText" class="input" placeholder="Пляж, All Inclusive, Прямой рейс" />
        </div>

        <label class="check"><input v-model="form.isActive" type="checkbox" /> Показывать в каталоге</label>
        <label class="check"><input v-model="form.isFeatured" type="checkbox" /> Выделять как featured</label>

        <div class="field">
          <label>Заметка для команды</label>
          <textarea v-model="form.adminNotes" class="textarea small" placeholder="Например: проверить комиссию" />
        </div>
      </section>

      <!-- БЛОК 3: ИСТОЧНИК -->
      <section class="admin-card source-card">
        <h2>Источник</h2>
        <dl>
          <dt>Provider</dt><dd>{{ item.offer.provider }}</dd>
          <dt>Offer ID</dt><dd>{{ item.offer.providerOfferId }}</dd>
          <dt>Hotel ID</dt><dd>{{ item.offer.hotelId }}</dd>
          <dt>Направление</dt><dd>{{ item.offer.destination }}</dd>
          <dt>Курорт</dt><dd>{{ item.offer.city }}</dd>
          <dt>Вылет</dt><dd>{{ item.offer.departure }} · {{ item.offer.departureDate }}</dd>
          <dt>Номер</dt><dd>{{ item.offer.room }}</dd>
          <dt>Питание</dt><dd>{{ mealLabel[item.offer.meal] ?? item.offer.meal }}</dd>
          <dt v-if="item.offer.beachLine">Пляжная линия</dt>
          <dd v-if="item.offer.beachLine">{{ item.offer.beachLine }}-я линия</dd>
          <dt>Обновлено</dt><dd>{{ item.offer.priceUpdatedAt }}</dd>
          <dt v-if="item.offer.tripAdvisorRating">TripAdvisor</dt>
          <dd v-if="item.offer.tripAdvisorRating">
            ★ {{ item.offer.tripAdvisorRating }} · {{ item.offer.tripAdvisorReviews }} отзывов
          </dd>
          <dt v-if="item.offer.latitude">Координаты</dt>
          <dd v-if="item.offer.latitude">
            <a
              :href="`https://maps.google.com/?q=${item.offer.latitude},${item.offer.longitude}`"
              target="_blank"
              rel="noopener"
            >
              {{ item.offer.latitude.toFixed(4) }}, {{ item.offer.longitude?.toFixed(4) }}
            </a>
          </dd>
          <dt v-if="item.offer.phone">Телефон</dt>
          <dd v-if="item.offer.phone">{{ item.offer.phone }}</dd>
        </dl>
      </section>
    </div>

    <div v-else class="admin-card empty">Предложение не найдено или поставщик недоступен.</div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useApi } from '~/composables/useApi'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const route = useRoute()
const api = useApi()

const item = ref<{ offer: any; admin: any } | null>(null)
const saving = ref(false)

const activeIndex = ref(0)
const descExpanded = ref(false)
const tagsText = ref('')

const activeImage = computed(
  () => item.value?.offer?.images?.[activeIndex.value] || item.value?.offer?.image || ''
)

const mealLabel: Record<string, string> = {
  AI: 'Всё включено',
  UAI: 'Ультра всё включено',
  BB: 'Завтраки',
  HB: 'Полупансион',
  FB: 'Полный пансион',
  RO: 'Без питания',
}

const form = reactive({
  isActive: true,
  isFeatured: false,
  titleOverride: '',
  descriptionOverride: '',
  badgeOverride: '',
  adminNotes: '',
})

const load = async () => {
  item.value = await api(`/api/admin/tours/${route.params.providerId}/${route.params.offerId}`)
  const a = item.value?.admin
  if (a) {
    Object.assign(form, {
      isActive: a.is_active !== false,
      isFeatured: Boolean(a.is_featured),
      titleOverride: a.title_override || '',
      descriptionOverride: a.description_override || '',
      badgeOverride: a.badge_override || '',
      adminNotes: a.admin_notes || '',
    })
    tagsText.value = Array.isArray(a.tags_override) ? a.tags_override.join(', ') : ''
  }
}

await load()

const save = async () => {
  saving.value = true
  try {
    await api(`/api/admin/tours/${route.params.providerId}/${route.params.offerId}`, {
      method: 'PATCH',
      body: {
        isActive: form.isActive,
        isFeatured: form.isFeatured,
        titleOverride: form.titleOverride || null,
        descriptionOverride: form.descriptionOverride || null,
        badgeOverride: form.badgeOverride || null,
        tagsOverride: tagsText.value.split(',').map((v) => v.trim()).filter(Boolean),
        adminNotes: form.adminNotes || null,
      },
    })
    await load()
  } finally {
    saving.value = false
  }
}

const money = (v: number) => new Intl.NumberFormat('ru-RU').format(Number(v || 0))
</script>

<style scoped>
.back-link { display: inline-block; color: #687386; text-decoration: none; font-size: 13px; margin-bottom: 10px; }

.tour-admin-grid { display: grid; grid-template-columns: 2fr 1fr; gap: 16px; }

.tour-card { padding: 0; overflow: hidden; grid-column: 1 / -1; }

.gallery { position: relative; }
.gallery-main { display: block; width: 100%; height: 360px; object-fit: cover; }
.gallery-thumbs { display: flex; gap: 6px; padding: 10px; overflow-x: auto; background: #f7f8fa; }
.thumb {
  flex: 0 0 auto; width: 72px; height: 56px; padding: 0;
  border: 2px solid transparent; border-radius: 8px; overflow: hidden;
  cursor: pointer; background: #fff;
}
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb.active { border-color: #2563eb; }

.tour-body { padding: 22px; }
.tour-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
.tour-head h2 { margin: 8px 0 6px; font-size: 26px; }
.tour-head p { margin: 0; color: #778296; }
.rating { color: #f59e0b; font-weight: 800; white-space: nowrap; }
.rating small { color: #778296; font-weight: 500; }

.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
.chip { padding: 5px 9px; border-radius: 8px; background: #eef2ff; color: #3730a3; font-size: 12px; font-weight: 700; }
.chip--flag { background: #fef3c7; color: #92400e; }

.desc {
  margin: 16px 0 0; color: #4b5563; font-size: 14px; line-height: 1.55;
  max-height: 4.6em; overflow: hidden; position: relative;
}
.desc.expanded { max-height: none; }
.link-btn {
  margin-top: 6px; border: 0; background: transparent; color: #2563eb;
  font-size: 13px; font-weight: 700; cursor: pointer; padding: 0;
}

.tour-meta {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px;
  margin-top: 20px; padding: 16px; border: 1px solid #e5e7eb; border-radius: 12px;
}
.tour-meta small { display: block; color: #8792a3; font-size: 11px; text-transform: uppercase; font-weight: 800; }
.tour-meta strong { display: block; margin-top: 4px; font-size: 14px; }

.price-row {
  display: flex; justify-content: space-between; align-items: end; gap: 16px;
  margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb;
}
.price-row small { display: block; color: #8792a3; font-size: 12px; }
.price-row strong { display: block; margin-top: 4px; font-size: 28px; font-weight: 800; }

.field { margin-bottom: 16px; }
.field label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 700; }
.input, .textarea, .select {
  width: 100%; padding: 10px 12px; border: 1px solid #d1d5db;
  border-radius: 10px; font-size: 14px; background: #fff;
}
.textarea.small { min-height: 100px; }
.check { display: flex; gap: 9px; align-items: center; margin: 14px 0; font-size: 13px; }

.source-card { grid-column: 1 / -1; }
.source-card dl { display: grid; grid-template-columns: 150px 1fr; gap: 10px; margin: 0; }
.source-card dt { color: #8792a3; font-size: 12px; }
.source-card dd { margin: 0; font-size: 13px; }
.source-card a { color: #2563eb; }

.btn {
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px;
  border: 1px solid #d1d5db; border-radius: 10px; background: #fff;
  color: #111827; font-size: 13px; font-weight: 700; text-decoration: none; cursor: pointer;
}
.btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.btn:disabled { opacity: 0.6; cursor: not-allowed; }

@media (max-width: 900px) {
  .tour-admin-grid { grid-template-columns: 1fr; }
  .tour-meta { grid-template-columns: 1fr 1fr; }
  .price-row { flex-direction: column; align-items: stretch; }
  .source-card { grid-column: auto; }
}
</style>