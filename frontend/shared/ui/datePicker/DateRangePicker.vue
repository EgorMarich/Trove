<template>
  <div ref="root" class="date-picker">
    <button
      ref="trigger"
      type="button"
      class="date-trigger"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="open = !open"
    >
      <CalendarDays :size="19" class="trigger-icon" />
      <span class="trigger-copy">
        <small>{{ mode === 'range' ? 'Даты поездки' : 'Дата поездки' }}</small>
        <strong>{{ displayValue }}</strong>
      </span>
      <ChevronDown :size="17" class="trigger-chevron" :class="{ rotated: open }" />
    </button>

    <Transition name="calendar-pop">
      <div v-if="open" class="calendar-popover" role="dialog" aria-label="Выбор даты">
        <div class="calendar-head">
          <div>
            <span class="calendar-kicker">Когда поедем?</span>
            <strong>{{ mode === 'range' ? 'Вылет и возвращение' : 'Выберите дату' }}</strong>
          </div>
          <button type="button" class="icon-button" aria-label="Закрыть календарь" @click="close">
            <X :size="18" />
          </button>
        </div>

        <div v-if="mode === 'range'" class="preset-row" aria-label="Быстрый выбор">
          <button
            v-for="preset in presets"
            :key="preset.key"
            type="button"
            class="preset"
            @click="applyPreset(preset.key)"
          >
            {{ preset.label }}
          </button>
        </div>

        <div class="calendar-toolbar">
          <button type="button" class="nav-button" aria-label="Предыдущий месяц" @click="shiftMonth(-1)">
            <ChevronLeft :size="18" />
          </button>
          <strong>{{ monthTitle(leftMonth) }}</strong>
          <strong class="desktop-month">{{ monthTitle(rightMonth) }}</strong>
          <button type="button" class="nav-button" aria-label="Следующий месяц" @click="shiftMonth(1)">
            <ChevronRight :size="18" />
          </button>
        </div>

        <div class="months">
          <CalendarMonth
            :month="leftMonth"
            :selected-from="draftFrom"
            :selected-to="draftTo"
            :range-mode="mode === 'range'"
            :focused-date="focusedDate"
            @select="selectDate"
            @focus-date="focusDate"
            @hover-date="hoverDate"
          />
          <CalendarMonth
            v-if="!isMobile"
            :month="rightMonth"
            :selected-from="draftFrom"
            :selected-to="draftTo"
            :range-mode="mode === 'range'"
            :focused-date="focusedDate"
            @select="selectDate"
            @focus-date="focusDate"
            @hover-date="hoverDate"
          />
        </div>

        <div class="calendar-footer">
          <div class="trip-summary">
            <span>{{ mode === 'range' ? 'Поездка' : 'Дата' }}</span>
            <strong>{{ footerValue }}</strong>
            <small v-if="nights !== null">{{ nights }} {{ pluralize(nights, 'ночь', 'ночи', 'ночей') }}</small>
          </div>
          <div class="footer-actions">
            <button type="button" class="clear-button" @click="clear">Сбросить</button>
            <button type="button" class="apply-button" :disabled="!draftFrom" @click="apply">Готово</button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from '@lucide/vue'

export interface DateRangeValue { from: string; to: string }

type CalendarCell = {
  date: Date
  key: string
  day: number
  disabled: boolean
  outside: boolean
}

const props = withDefaults(defineProps<{
  modelValue: DateRangeValue
  mode?: 'single' | 'range'
  placeholder?: string
}>(), { mode: 'range', placeholder: 'Когда вы хотите поехать?' })

const emit = defineEmits<{ 'update:modelValue': [DateRangeValue] }>()

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const open = ref(false)
const isMobile = ref(false)
const today = startOfDay(new Date())
const cursor = ref(new Date(today.getFullYear(), today.getMonth(), 1))
const draftFrom = ref(props.modelValue.from || '')
const draftTo = ref(props.modelValue.to || '')
const focusedDate = ref(props.modelValue.from || toKey(today))
const hoveredDate = ref('')

const presets = [
  { key: 'today', label: 'Сегодня' },
  { key: 'tomorrow', label: 'Завтра' },
  { key: 'weekend', label: 'На выходных' },
  { key: 'seven', label: '+7 дней' },
  { key: 'flexible', label: 'Гибкие даты' },
]

const leftMonth = computed(() => cursor.value)
const rightMonth = computed(() => new Date(cursor.value.getFullYear(), cursor.value.getMonth() + 1, 1))

const displayValue = computed(() => {
  if (!draftFrom.value) return props.placeholder
  if (props.mode === 'single' || !draftTo.value) return formatShort(draftFrom.value)
  return `${formatShort(draftFrom.value)} — ${formatShort(draftTo.value)}`
})

const footerValue = computed(() => displayValue.value)

const nights = computed(() =>
  draftFrom.value && draftTo.value
    ? diffDays(parseKey(draftFrom.value), parseKey(draftTo.value))
    : null
)

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}
function toKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function parseKey(value: string) {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function diffDays(a: Date, b: Date) {
  return Math.max(0, Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000))
}
function formatShort(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(parseKey(value))
}
function monthTitle(date: Date) {
  return new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
    .format(date)
    .replace(/^./, (c) => c.toUpperCase())
}
function pluralize(value: number, one: string, few: string, many: string) {
  const n = value % 100
  if (n >= 11 && n <= 14) return many
  const last = n % 10
  return last === 1 ? one : last >= 2 && last <= 4 ? few : many
}
function addDays(date: Date, amount: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

function shiftMonth(delta: number) {
  cursor.value = new Date(cursor.value.getFullYear(), cursor.value.getMonth() + delta, 1)
}

function selectDate(value: string) {
  const date = parseKey(value)

  // Если кликнули по дню соседнего месяца — перелистываем календарь
  if (
    date.getMonth() !== cursor.value.getMonth() ||
    date.getFullYear() !== cursor.value.getFullYear()
  ) {
    cursor.value = new Date(date.getFullYear(), date.getMonth(), 1)
  }

  if (props.mode === 'single') {
    draftFrom.value = value
    draftTo.value = ''
    return
  }

  // Начало нового диапазона
  if (!draftFrom.value || (draftFrom.value && draftTo.value)) {
    draftFrom.value = value
    draftTo.value = ''
    return
  }

  // Завершение диапазона (с нормализацией порядка)
  if (parseKey(value) < parseKey(draftFrom.value)) {
    draftTo.value = draftFrom.value
    draftFrom.value = value
  } else {
    draftTo.value = value
    hoveredDate.value = ''
  }
}

function hoverDate(value: string) {
  if (props.mode === 'range' && draftFrom.value && !draftTo.value) {
    hoveredDate.value = value
  }
}

function focusDate(value: string) {
  focusedDate.value = value
}

function applyPreset(key: string) {
  const base = startOfDay(new Date())
  if (key === 'flexible') {
    draftFrom.value = ''
    draftTo.value = ''
    emit('update:modelValue', { from: '', to: '' })
    close()
    return
  }

  let from = base
  let to = base

  if (key === 'tomorrow') { from = addDays(base, 1); to = addDays(from, 2) }
  if (key === 'today') { to = addDays(from, 2) }
  if (key === 'seven') { from = addDays(base, 7); to = addDays(from, 7) }
  if (key === 'weekend') {
    const day = base.getDay()
    const daysToSaturday = day === 6 ? 0 : (6 - day + 7) % 7
    from = addDays(base, daysToSaturday)
    to = addDays(from, 1)
  }

  draftFrom.value = toKey(from)
  draftTo.value = props.mode === 'range' ? toKey(to) : ''
  cursor.value = new Date(from.getFullYear(), from.getMonth(), 1)
}

function clear() {
  draftFrom.value = ''
  draftTo.value = ''
  hoveredDate.value = ''
}

function apply() {
  if (!draftFrom.value) return
  emit('update:modelValue', { from: draftFrom.value, to: draftTo.value })
  close()
}

function close() {
  open.value = false
  requestAnimationFrame(() => trigger.value?.focus())
}

function handleOutside(event: MouseEvent) {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false
}

function updateViewport() {
  isMobile.value = window.matchMedia('(max-width: 720px)').matches
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') { close(); return }
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return

  event.preventDefault()
  const current = parseKey(focusedDate.value)
  const delta =
    event.key === 'ArrowLeft' ? -1 :
    event.key === 'ArrowRight' ? 1 :
    event.key === 'ArrowUp' ? -7 : 7

  const next = addDays(current, delta)
  if (next < today) return

  focusedDate.value = toKey(next)
  nextTick(() => {
    root.value?.querySelector<HTMLElement>(`[data-date="${focusedDate.value}"]`)?.focus()
  })
  if (next.getMonth() !== cursor.value.getMonth()) {
    cursor.value = new Date(next.getFullYear(), next.getMonth(), 1)
  }
}

watch(() => props.modelValue, (value) => {
  draftFrom.value = value.from || ''
  draftTo.value = value.to || ''
}, { deep: true })

onMounted(() => {
  document.addEventListener('mousedown', handleOutside)
  window.addEventListener('resize', updateViewport)
  window.addEventListener('keydown', onKeydown)
  updateViewport()
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleOutside)
  window.removeEventListener('resize', updateViewport)
  window.removeEventListener('keydown', onKeydown)
})

/**
 * Календарная сетка одного месяца.
 * - outside-дни (соседние месяцы) кликабельны → эмитят select, родитель перелистывает месяц.
 * - outside-дни участвуют в диапазоне, но визуально приглушены.
 * - disabled-дни (прошлое) не кликаются и не участвуют в диапазоне.
 */
const CalendarMonth = defineComponent({
  props: {
    month: { type: Date, required: true },
    selectedFrom: { type: String, default: '' },
    selectedTo: { type: String, default: '' },
    rangeMode: Boolean,
    focusedDate: { type: String, default: '' },
  },
  emits: ['select', 'focusDate', 'hoverDate'],
  setup(p, { emit }) {
    const cells = computed<CalendarCell[]>(() => {
      const first = new Date(p.month.getFullYear(), p.month.getMonth(), 1)
      const offset = (first.getDay() + 6) % 7
      const start = addDays(first, -offset)
      return Array.from({ length: 42 }, (_, index) => {
        const date = addDays(start, index)
        const outside = date.getMonth() !== p.month.getMonth()
        return {
          date,
          key: toKey(date),
          day: date.getDate(),
          disabled: date < today,
          outside,
        }
      })
    })

    return () =>
      h('div', { class: 'calendar-month' }, [
        h(
          'div',
          { class: 'weekdays' },
          ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => h('span', d))
        ),
        h(
          'div',
          { class: 'days-grid' },
          cells.value.map((cell) => {
            const usable = !cell.disabled

            const rangeEnd = p.selectedTo || ''
            const previewEnd =
              !rangeEnd && p.selectedFrom && hoveredDate.value ? hoveredDate.value : ''
            const rangeMin =
              previewEnd && previewEnd < p.selectedFrom ? previewEnd : p.selectedFrom
            const rangeMax =
              previewEnd && previewEnd < p.selectedFrom
                ? p.selectedFrom
                : rangeEnd || previewEnd

            const inRange =
              usable && Boolean(rangeMin && rangeMax && cell.key >= rangeMin && cell.key <= rangeMax)
            const isStart = usable && Boolean(rangeMin && cell.key === rangeMin)
            const isEnd = usable && Boolean(rangeMax && cell.key === rangeMax)
            const isSingle =
              usable && Boolean(p.selectedFrom) && !p.selectedTo && cell.key === p.selectedFrom
            const selected =
              usable && (cell.key === p.selectedFrom || cell.key === p.selectedTo)
            const preview =
              usable &&
              Boolean(
                !p.selectedTo && p.selectedFrom && hoveredDate.value &&
                inRange && cell.key !== p.selectedFrom
              )

            return h(
              'button',
              {
                type: 'button',
                class: [
                  'day',
                  {
                    disabled: cell.disabled,
                    outside: cell.outside,
                    selected,
                    'in-range': inRange && !isSingle,
                    'range-start': isStart && !isSingle,
                    'range-end': isEnd && !isSingle,
                    'range-single': isSingle,
                    preview,
                    focused: cell.key === p.focusedDate && usable,
                  },
                ],
                'data-date': cell.key,
                disabled: cell.disabled,
                'aria-label': new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long' }).format(cell.date),
                'aria-selected': selected,
                'aria-disabled': cell.disabled,
                onClick: () => usable && emit('select', cell.key),
                onFocus: () => usable && emit('focusDate', cell.key),
                onMouseenter: () => usable && emit('hoverDate', cell.key),
              },
              h('span', { class: 'day-inner' }, cell.day)
            )
          })
        ),
      ])
  },
})
</script>

<style lang="scss">
.date-picker {
  position: relative;
  min-width: 0;
  /* Локальные фолбэки — если в проекте не объявлены глобальные переменные,
     подставляются эти значения. Если объявлены — используются твои. */
  --dp-brand: var(--brand, #16a34a);
  --dp-brand-soft: var(--brand-soft, #dcfce7);
  --dp-brand-dark: var(--brand-dark, #15803d);
  --dp-surface: var(--surface, #f6f7f6);
  --dp-paper: var(--paper, #ffffff);
  --dp-line: var(--line, #e6e9e7);
  --dp-ink: var(--ink, #14201a);
  --dp-ink-2: var(--ink-2, #2c3a33);
  --dp-muted: var(--muted, #7c8a83);
  --dp-muted-2: var(--muted-2, #a8b3ad);
  --dp-green: var(--green, #16a34a);
  --dp-ease: var(--ease, cubic-bezier(.2, .7, .3, 1));
  --dp-font-display: var(--font-display, inherit);

  * { box-sizing: border-box; }
}

/* ---------- Триггер ---------- */
.date-picker .date-trigger {
  width: 100%;
  min-height: 76px;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 15px;
  border: 0;
  background: #fff;
  color: var(--dp-ink);
  text-align: left;
  cursor: pointer;
  border-radius: 14px;
}
.date-picker .trigger-icon { color: var(--dp-green); flex: 0 0 auto; }
.date-picker .trigger-copy { min-width: 0; flex: 1; }
.date-picker .trigger-copy small,
.date-picker .trigger-copy strong { display: block; }
.date-picker .trigger-copy small {
  margin-bottom: 5px;
  color: var(--dp-muted);
  font-size: 11px;
  line-height: 1;
  font-weight: 800;
}
.date-picker .trigger-copy strong {
  overflow: hidden;
  font-size: 15px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.date-picker .trigger-chevron {
  color: var(--dp-muted-2);
  transition: transform .2s var(--dp-ease);
}
.date-picker .trigger-chevron.rotated { transform: rotate(180deg); }

/* ---------- Поповер ---------- */
.date-picker .calendar-popover {
  position: absolute;
  z-index: 120;
  top: calc(100% + 10px);
  left: 50%;
  width: min(760px, calc(100vw - 32px));
  padding: 18px;
  background: var(--dp-paper);
  border: 1px solid var(--dp-line);
  border-radius: 22px;
  box-shadow: 0 24px 70px rgba(16, 32, 25, .18);
  transform: translateX(-50%);
}

.date-picker .calendar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 2px 2px 14px;
}
.date-picker .calendar-kicker {
  display: block;
  color: var(--dp-green);
  font-size: 10px;
  font-weight: 900;
  letter-spacing: .09em;
  text-transform: uppercase;
}
.date-picker .calendar-head strong {
  display: block;
  margin-top: 4px;
  font-family: var(--dp-font-display);
  font-size: 19px;
  letter-spacing: -.03em;
}
.date-picker .icon-button,
.date-picker .nav-button {
  display: grid;
  place-items: center;
  border: 1px solid var(--dp-line);
  background: var(--dp-paper);
  color: var(--dp-ink);
  cursor: pointer;
}
.date-picker .icon-button {
  width: 36px;
  height: 36px;
  border-radius: 11px;
}
.date-picker .nav-button {
  width: 38px;
  height: 38px;
  border-radius: 11px;
}
.date-picker .icon-button:hover,
.date-picker .nav-button:hover {
  background: var(--dp-surface);
}

/* ---------- Пресеты ---------- */
.date-picker .preset-row {
  display: flex;
  gap: 7px;
  overflow: auto;
  padding: 0 0 14px;
}
.date-picker .preset {
  flex: 0 0 auto;
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--dp-line);
  border-radius: 999px;
  background: var(--dp-surface);
  color: var(--dp-ink-2);
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}
.date-picker .preset:hover {
  border-color: var(--dp-brand);
  background: var(--dp-brand-soft);
  color: var(--dp-brand-dark);
}

/* ---------- Тулбар ---------- */
.date-picker .calendar-toolbar {
  display: grid;
  grid-template-columns: 38px 1fr 1fr 38px;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--dp-line);
  border-bottom: 1px solid var(--dp-line);
}
.date-picker .calendar-toolbar strong {
  text-align: center;
  font-family: var(--dp-font-display);
  font-size: 14px;
  letter-spacing: -.01em;
  color: var(--dp-ink);
}

/* ---------- Месяцы ---------- */
.date-picker .months {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 28px;
  padding: 16px 4px 12px;
}
.date-picker .calendar-month { min-width: 0; }

/* ---------- Дни недели ---------- */
.date-picker .weekdays {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0;
  margin-bottom: 6px;
  padding: 0;
}
.date-picker .weekdays span {
  display: grid;
  place-items: center;
  height: 28px;
  color: var(--dp-muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
  user-select: none;
}

/* ---------- Сетка дней ---------- */
.date-picker .days-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0;
  padding: 0;
}

/* ---------- Базовая ячейка ---------- */
.date-picker .day {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1 / 1;
  min-height: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dp-ink);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  isolation: isolate;
  z-index: 0;
}

/* Подложка — «воздух» между днями и лента диапазона */
.date-picker .day::before {
  content: '';
  position: absolute;
  inset: 2px;
  border-radius: 10px;
  background: transparent;
  transition: background-color .15s var(--dp-ease);
  z-index: -1;
}

.date-picker .day-inner {
  position: relative;
  z-index: 1;
  pointer-events: none;
}

/* Ховер */
.date-picker .day:hover:not(:disabled):not(.selected):not(.in-range)::before {
  background: var(--dp-surface);
}

/* Нажатие */
.date-picker .day:active:not(:disabled) {
  transform: scale(.96);
}

/* Фокус клавиатурой */
.date-picker .day:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--dp-brand) 55%, transparent);
  outline-offset: 2px;
  border-radius: 10px;
}

/* ---------- Диапазон ---------- */
.date-picker .day.in-range::before {
  inset: 2px 0;
  border-radius: 0;
  background: var(--dp-brand-soft);
}
.date-picker .day.in-range {
  color: var(--dp-brand-dark);
}
.date-picker .day.in-range:hover:not(:disabled)::before {
  background: color-mix(in srgb, var(--dp-brand) 18%, var(--dp-brand-soft));
}

.date-picker .day.range-start::before { border-radius: 10px 0 0 10px; }
.date-picker .day.range-end::before { border-radius: 0 10px 10px 0; }
.date-picker .day.range-start.range-end::before { border-radius: 10px; }

/* Одиночный выбор — «таблетка» */
.date-picker .day.range-single::before {
  inset: 2px 4px;
  border-radius: 10px;
  background: var(--dp-brand);
}

/* Preview (наведение после первой даты) */
.date-picker .day.preview::before {
  inset: 2px 0;
  border-radius: 0;
  background: color-mix(in srgb, var(--dp-brand) 10%, transparent);
}
.date-picker .day.preview.range-start::before { border-radius: 10px 0 0 10px; }
.date-picker .day.preview.range-end::before { border-radius: 0 10px 10px 0; }

/* ---------- Выбранный день ---------- */
.date-picker .day.selected::before {
  inset: 2px 4px;
  border-radius: 10px;
  background: var(--dp-brand);
  box-shadow: 0 6px 16px color-mix(in srgb, var(--dp-brand) 32%, transparent);
  z-index: -1;
}
.date-picker .day.selected {
  color: #fff;
  font-weight: 800;
}
.date-picker .day.selected:hover:not(:disabled)::before {
  background: var(--dp-brand-dark);
}

/* Если selected совпал с краем диапазона — оставляем скругление края */
.date-picker .day.in-range.range-start::before { border-radius: 10px 0 0 10px; }
.date-picker .day.in-range.range-end::before { border-radius: 0 10px 10px 0; }
.date-picker .day.in-range.range-single::before { border-radius: 10px; }

/* ---------- Вне месяца ---------- */
.date-picker .day.outside {
  color: color-mix(in srgb, var(--dp-muted) 55%, transparent);
  font-weight: 500;
}
.date-picker .day.outside.in-range::before,
.date-picker .day.outside.preview::before {
  opacity: .55;
}

/* ---------- Недоступные ---------- */
.date-picker .day.disabled {
  color: color-mix(in srgb, var(--dp-muted) 35%, transparent);
  cursor: not-allowed;
}
.date-picker .day.disabled::before {
  background: transparent !important;
}

/* ---------- Футер ---------- */
.date-picker .calendar-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding-top: 14px;
  border-top: 1px solid var(--dp-line);
}
.date-picker .trip-summary span,
.date-picker .trip-summary strong,
.date-picker .trip-summary small { display: block; }
.date-picker .trip-summary span {
  color: var(--dp-muted);
  font-size: 10px;
  font-weight: 800;
}
.date-picker .trip-summary strong {
  margin-top: 2px;
  font-size: 13px;
}
.date-picker .trip-summary small {
  margin-top: 1px;
  color: var(--dp-green);
  font-size: 11px;
  font-weight: 800;
}
.date-picker .footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.date-picker .clear-button,
.date-picker .apply-button {
  min-height: 40px;
  padding: 0 14px;
  border-radius: 11px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}
.date-picker .clear-button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--dp-ink-2);
}
.date-picker .clear-button:hover { background: var(--dp-surface); }
.date-picker .apply-button {
  border: 0;
  background: var(--dp-brand);
  color: #fff;
}
.date-picker .apply-button:hover:not(:disabled) {
  background: var(--dp-brand-dark);
  transform: translateY(-1px);
}
.date-picker .apply-button:disabled {
  opacity: .45;
  cursor: not-allowed;
}

/* ---------- Анимация появления ---------- */
.date-picker .calendar-pop-enter-active,
.date-picker .calendar-pop-leave-active {
  transition: opacity .18s var(--dp-ease), transform .22s var(--dp-ease);
}
.date-picker .calendar-pop-enter-from,
.date-picker .calendar-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, -7px);
}

/* ---------- Мобилка ---------- */
@media (max-width: 720px) {
  .date-picker .calendar-popover {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100dvh;
    max-height: 100dvh;
    overflow: auto;
    padding: 18px;
    border: 0;
    border-radius: 0;
    transform: none;
    background: var(--dp-paper);
  }
  .date-picker .calendar-pop-enter-from,
  .date-picker .calendar-pop-leave-to {
    transform: translateY(12px);
  }
  .date-picker .months {
    grid-template-columns: 1fr;
    padding-top: 14px;
    gap: 0;
  }
  .date-picker .desktop-month { display: none; }
  .date-picker .calendar-toolbar {
    grid-template-columns: 38px 1fr 38px;
  }
  .date-picker .calendar-toolbar strong:nth-of-type(2) { display: none; }

  .date-picker .calendar-footer {
    position: sticky;
    bottom: 0;
    margin-inline: -18px;
    padding: 14px 18px;
    background: color-mix(in srgb, var(--dp-paper) 95%, transparent);
    backdrop-filter: blur(12px);
  }
  .date-picker .footer-actions { margin-left: auto; }
}
</style>