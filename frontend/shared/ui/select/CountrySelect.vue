<template>
  <div ref="root" class="country-select" :class="{ open }" @keydown.esc="closeAndFocus">
    <button ref="trigger" type="button" class="cs-trigger" :aria-expanded="open" @click="open = !open">
      <MapPin :size="18" class="cs-icon" />
      <span class="cs-value" :class="{ 'cs-value--labelled': label }">
        <span v-if="label" class="cs-label">{{ label }}</span>
        <span v-if="!selectedNames.length" class="cs-placeholder">{{ placeholder }}</span>
        <span v-for="name in selectedNames" :key="name" class="cs-chip">{{ name }}</span>
      </span>
      <ChevronDown :size="16" class="cs-chevron" />
    </button>

    <div v-if="open" class="cs-dropdown">
      <div class="cs-search">
        <Search :size="14" />
        <input v-model="query" placeholder="Найти страну" aria-label="Найти страну" @click.stop @keydown.enter.prevent />
      </div>
      <div class="cs-list">
        <button
          v-for="country in filtered"
          :key="country.id"
          type="button"
          class="cs-item"
          :class="{ active: modelValue.includes(country.id) }"
          :aria-pressed="modelValue.includes(country.id)"
          @click="toggle(country.id)"
        >
          <span class="cs-name">{{ country.name }}</span>
          <Check v-if="modelValue.includes(country.id)" :size="16" />
        </button>
        <div v-if="!filtered.length" class="cs-empty">Не нашли страну</div>
      </div>
      <div v-if="modelValue.length" class="cs-footer">
        <button type="button" @click="emit('update:modelValue', [])">Очистить</button>
        <button type="button" class="primary" @click="open = false">Готово</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronDown, MapPin, Search, Check } from '@lucide/vue'

const props = withDefaults(defineProps<{
  modelValue: number[]
  countries: { id: number; name: string }[]
  placeholder?: string
  label?: string
  multiple?: boolean
}>(), { multiple: true, placeholder: 'Любая страна' })

const emit = defineEmits<{ (e: 'update:modelValue', v: number[]): void }>()

const open = ref(false)
const query = ref('')
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)

const closeAndFocus = () => {
  if (!open.value) return
  open.value = false
  trigger.value?.focus()
}

const selectedNames = computed(() =>
  props.countries.filter((c) => props.modelValue.includes(c.id)).map((c) => c.name),
)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? props.countries.filter((c) => c.name.toLowerCase().includes(q)) : props.countries
})

const toggle = (id: number) => {
  if (!props.multiple) {
    emit('update:modelValue', [id])
    closeAndFocus()
    return
  }
  emit('update:modelValue',
    props.modelValue.includes(id)
      ? props.modelValue.filter((x) => x !== id)
      : [...props.modelValue, id],
  )
}

const onClickOutside = (e: MouseEvent) => {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('click', onClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', onClickOutside))
</script>

<style scoped lang="scss">
.country-select { position: relative; width: 100%; }

.cs-trigger {
  display: flex; align-items: center; gap: 10px;
  width: 100%; min-height: 54px; padding: 10px 14px;
  border: 1px solid var(--line); border-radius: 11px;
  background: var(--paper); cursor: pointer;
}
.cs-icon { color: var(--green); flex: 0 0 auto; }
.cs-value { display: flex; flex-wrap: wrap; gap: 5px; flex: 1; min-width: 0; }
.cs-value--labelled { text-align: left; }
.cs-label { flex-basis: 100%; color: var(--muted); font-size: 11px; font-weight: 800; }
.cs-placeholder { color: var(--muted-2); font-size: 13px; }
.cs-chip {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 3px 7px; border-radius: 7px;
  background: var(--brand-soft); color: var(--brand-dark);
  font-size: 12px; font-weight: 700;
}
.cs-chevron { color: var(--muted-2); transition: transform .2s; flex: 0 0 auto; }
.country-select.open .cs-chevron { transform: rotate(180deg); }

.cs-dropdown {
  position: absolute; left: 0; right: 0; top: calc(100% + 6px);
  z-index: 100; padding: 8px;
  background: #fff; border: 1px solid var(--line-strong);
  border-radius: 14px; box-shadow: var(--shadow-lg);
  max-height: 420px; display: flex; flex-direction: column;
}
.cs-search {
  display: flex; align-items: center; gap: 7px;
  padding: 8px 10px; margin-bottom: 6px;
  border: 1px solid var(--line); border-radius: 9px;
  background: var(--surface); color: var(--muted);
}
.cs-search input { flex: 1; border: 0; outline: 0; background: transparent; font-size: 13px; }
.cs-list { overflow: auto; flex: 1; }
.cs-item {
  display: flex; align-items: center; gap: 10px; width: 100%;
  padding: 9px 10px; border: 0; border-radius: 9px;
  background: transparent; color: var(--ink); text-align: left;
  font-size: 13px; font-weight: 700; cursor: pointer;
}
.cs-item:hover, .cs-item.active { background: var(--surface); }
.cs-item.active { color: var(--brand-dark); }
.cs-name { flex: 1; }
.cs-empty { padding: 16px; text-align: center; color: var(--muted); font-size: 12px; }
.cs-footer {
  display: flex; gap: 6px; padding-top: 8px; margin-top: 6px;
  border-top: 1px solid var(--line);
}
.cs-footer button {
  flex: 1; min-height: 38px; border: 1px solid var(--line);
  border-radius: 9px; background: var(--paper);
  font-size: 12px; font-weight: 800; cursor: pointer;
}
.cs-footer .primary { background: var(--brand); border-color: var(--brand); color: #fff; }
</style>