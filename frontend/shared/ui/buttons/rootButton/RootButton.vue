<template>
  <button
    class="root-button"
    :class="[`root-button--${variant}`, `root-button--${size}`]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
  >
    <span v-if="loading" class="spinner" aria-hidden="true"></span>
    <slot v-else />
  </button>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: string
    size?: string
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    loading?: boolean
  }>(),
  { variant: 'primary', size: 'medium', type: 'button', disabled: false, loading: false },
)
</script>

<style scoped lang="scss">
@use '@shared/styles/variables/colors.scss';

.root-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 10px 16px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: colors.$btn-primary-bg;
  color: white;
  font-weight: 800;
  cursor: pointer;
  transition: transform 150ms cubic-bezier(.2,.8,.2,1), background-color 180ms ease, box-shadow 180ms ease, opacity 180ms ease;
}
.root-button:hover:not(:disabled) {
  transform: translateY(-2px);
  background: colors.$btn-primary-hover;
  box-shadow: 0 7px 18px rgba(16, 32, 25, .14);
}
.root-button:active:not(:disabled) { transform: translateY(0) scale(.98); box-shadow: none; }
.root-button:focus-visible { outline: 3px solid rgba(242, 100, 74, .3); outline-offset: 3px; }
.root-button:disabled { opacity: .58; cursor: not-allowed; transform: none; box-shadow: none; }
.root-button--small { min-height: 34px; padding: 8px 12px; font-size: 12px; }
.root-button--large { min-height: 48px; padding: 13px 20px; }
.spinner { width: 14px; height: 14px; border: 2px solid rgba(255,255,255,.4); border-top-color: #fff; border-radius: 50%; animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .root-button { transition: none; } .spinner { animation-duration: 1.5s; } }
</style>
