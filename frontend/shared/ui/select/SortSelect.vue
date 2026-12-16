<template>
  <div ref="root" class="sort-select">
    <span class="sort-select__label">Сортировка</span>

    <button
      ref="trigger"
      type="button"
      class="sort-select__trigger"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
      @keydown.down.prevent="openAndFocusFirst"
      @keydown.up.prevent="openAndFocusLast"
    >
      <span class="sort-select__value">{{ currentLabel }}</span>
      <ChevronDown :size="16" class="sort-select__chevron" :class="{ rotated: open }" />
    </button>

    <Transition name="sort-pop">
      <ul
        v-if="open"
        ref="menu"
        class="sort-select__menu"
        role="listbox"
        tabindex="-1"
        @keydown.esc.stop.prevent="close"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="selectActive"
        @keydown.tab="close"
      >
        <li
          v-for="(opt, i) in options"
          :key="opt.value"
          class="sort-select__option"
          :class="{
            'is-active': opt.value === modelValue,
            'is-focused': i === focusedIndex,
          }"
          role="option"
          :aria-selected="opt.value === modelValue"
          @click="select(opt.value)"
          @mouseenter="focusedIndex = i"
        >
          <span>{{ opt.label }}</span>
          <Check v-if="opt.value === modelValue" :size="15" />
        </li>
      </ul>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronDown, Check } from '@lucide/vue'

export interface SortOption {
  value: string
  label: string
}

const props = defineProps<{
  modelValue: string
  options: SortOption[]
}>()

const emit = defineEmits<{ 'update:modelValue': [string] }>()

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const open = ref(false)
const focusedIndex = ref(0)

const currentLabel = computed(
  () => props.options.find((o) => o.value === props.modelValue)?.label ?? ''
)

function toggle() {
  open.value = !open.value
  if (open.value) {
    focusedIndex.value = Math.max(
      0,
      props.options.findIndex((o) => o.value === props.modelValue)
    )
    nextTick(() => menu.value?.focus())
  }
}

function close() {
  open.value = false
  trigger.value?.focus()
}

function select(value: string) {
  emit('update:modelValue', value)
  close()
}

function move(delta: number) {
  const len = props.options.length
  if (!len) return
  focusedIndex.value = (focusedIndex.value + delta + len) % len
}

function selectActive() {
  const opt = props.options[focusedIndex.value]
  if (opt) select(opt.value)
}

function openAndFocusFirst() {
  open.value = true
  focusedIndex.value = 0
  nextTick(() => menu.value?.focus())
}

function openAndFocusLast() {
  open.value = true
  focusedIndex.value = props.options.length - 1
  nextTick(() => menu.value?.focus())
}

function onDocClick(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('mousedown', onDocClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocClick))
</script>

<style lang="scss">
.sort-select {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  white-space: nowrap;
  font-size: 14px;
}

.sort-select__label {
  color: var(--muted, #7c8a83);
  font-size: 14px;
  font-weight: 700;
}

.sort-select__trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 12px 0 14px;
  border: 1px solid var(--line, #e6e9e7);
  border-radius: 12px;
  background: var(--paper, #fff);
  color: var(--ink, #14201a);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color .18s cubic-bezier(.2, .7, .3, 1),
              background-color .18s cubic-bezier(.2, .7, .3, 1),
              box-shadow .18s cubic-bezier(.2, .7, .3, 1);
}
.sort-select__trigger:hover {
  border-color: color-mix(in srgb, var(--brand, #f2644a) 40%, var(--line, #e6e9e7));
  background: var(--surface, #f6f7f6);
}
.sort-select__trigger:focus-visible {
  outline: none;
  border-color: var(--brand, #f2644a);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand, #f2644a) 22%, transparent);
}

.sort-select__chevron {
  color: var(--muted, #7c8a83);
  transition: transform .2s cubic-bezier(.2, .7, .3, 1);
}
.sort-select__chevron.rotated { transform: rotate(180deg); }

/* Меню */
.sort-select__menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 60;
  min-width: 220px;
  margin: 0;
  padding: 6px;
  list-style: none;
  background: var(--paper, #fff);
  border: 1px solid var(--line, #e6e9e7);
  border-radius: 14px;
  box-shadow: 0 18px 44px rgba(16, 32, 25, .14);
  outline: none;
}

.sort-select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 10px;
  color: var(--ink-2, #2c3a33);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color .14s cubic-bezier(.2, .7, .3, 1),
              color .14s cubic-bezier(.2, .7, .3, 1);
}
.sort-select__option.is-focused {
  background: var(--surface, #f6f7f6);
  color: var(--ink, #14201a);
}
.sort-select__option.is-active {
  background: var(--brand-soft, #ffe9e3);
  color: var(--brand-dark, #d94a32);
  font-weight: 800;
}
.sort-select__option.is-active svg { color: var(--brand, #f2644a); }

/* Анимация */
.sort-pop-enter-active,
.sort-pop-leave-active {
  transition: opacity .16s cubic-bezier(.2, .7, .3, 1),
              transform .18s cubic-bezier(.2, .7, .3, 1);
}
.sort-pop-enter-from,
.sort-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>