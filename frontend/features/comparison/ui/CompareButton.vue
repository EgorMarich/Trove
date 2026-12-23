<template>
  <button type="button" class="compare-pick" :class="{ selected }" :aria-pressed="selected" :disabled="disabled" @click="$emit('toggle')">
    <Check v-if="selected" :size="17" />
    <Scale v-else :size="17" />
    <span>{{ selected ? 'В сравнении' : 'Сравнить' }}</span>
  </button>
</template>

<script setup lang="ts">
import { Check, Scale } from '@lucide/vue'
defineProps<{ selected: boolean; disabled?: boolean }>()
defineEmits<{ toggle: [] }>()
</script>

<style scoped lang="scss">
.compare-pick { display:flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:42px;padding:8px 12px;border:1px solid var(--line-strong);border-radius:9px;background:var(--paper);color:var(--ink);font-size:13px;font-weight:700;cursor:pointer;transition:background .2s,border-color .2s,transform .2s; }
.compare-pick:hover { background:#f6f7f1;border-color:#79935d; }
.compare-pick.selected { color:#152a11;background:#f0f8df;border-color:#aacb77; }
.compare-pick:active:not(:disabled) { transform:scale(.98); }
.compare-pick:disabled { opacity:.6;cursor:wait; }
@media (prefers-reduced-motion:reduce){.compare-pick{transition:none}.compare-pick:active{transform:none}}
</style>
