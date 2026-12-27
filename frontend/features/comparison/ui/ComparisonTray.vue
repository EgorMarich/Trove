<template>
  <Transition name="compare-tray">
    <aside v-if="items.length" class="compare-tray" aria-label="Выбранные туры">
      <div class="tray-inner">
        <div class="tray-head">
          <Scale :size="22" />
          <div><strong>Сравнение</strong><small>{{ items.length }} из 3 туров</small></div>
        </div>
        <div class="tray-offers">
          <div v-for="item in items" :key="item.id" class="tray-offer">
            <img v-if="item.image && !failed.includes(item.image)" :src="item.image" alt="" loading="lazy" @error="markFailed(item.image)" />
            <ImageIcon v-else :size="19" />
            <span>{{ item.hotel }}</span>
            <button type="button" :aria-label="'Убрать ' + item.hotel" @click="$emit('remove', item.id)"><X :size="15" /></button>
          </div>
        </div>
        <div class="tray-actions">
          <button type="button" class="tray-clear" @click="$emit('clear')">Очистить</button>
          <NuxtLink v-if="items.length >= 2" :to="toTravel('/compare')" class="tray-open">Сравнить <ArrowRight :size="16" /></NuxtLink>
          <span v-else class="tray-hint">Выберите ещё тур</span>
        </div>
      </div>
      <p v-if="message" class="tray-status" aria-live="polite">{{ message }}</p>
    </aside>
  </Transition>
</template>

<script setup lang="ts">
import { useTravelNavigation } from '@composables/useTravelNavigation'
import { ref } from 'vue'
import { ArrowRight, Image as ImageIcon, Scale, X } from '@lucide/vue'
import type { ComparisonOffer } from '../model/comparison'
const { toTravel } = useTravelNavigation()
defineProps<{ items: ComparisonOffer[]; message?: string }>()
defineEmits<{ remove: [id: string]; clear: [] }>()
const failed = ref<string[]>([])
function markFailed(image?: string) { if (image && !failed.value.includes(image)) failed.value.push(image) }
</script>

<style scoped lang="scss">
.compare-tray { position:fixed;z-index:70;bottom:16px;left:50%;transform:translateX(-50%);width:min(1050px,calc(100% - 32px));background:var(--paper);color:var(--ink);border:1px solid var(--line-strong);border-radius:16px;box-shadow:0 12px 32px #10201922;padding:12px; }
.tray-inner,.tray-head,.tray-actions,.tray-offer {display:flex;align-items:center;gap:10px}
.tray-head {flex-shrink:0;color:#152a11}
.tray-head strong,.tray-head small{display:block}.tray-head small{font-size:11px;color:var(--muted)}
.tray-offers{display:flex;min-width:0;flex:1;gap:6px}
.tray-offer{min-width:0;flex:1;padding:5px;background:#f6f7f1;border-radius:8px;gap:6px}
.tray-offer img{width:34px;height:34px;object-fit:cover;border-radius:5px;flex-shrink:0}.tray-offer>svg{flex-shrink:0}
.tray-offer span{font-size:11px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.tray-offer button,.tray-clear{border:0;background:transparent;color:var(--muted);cursor:pointer;padding:7px}
.tray-offer button{display:grid;place-items:center;flex-shrink:0;padding:5px}
.tray-actions{flex-shrink:0}.tray-clear{font-size:12px}
.tray-open,.tray-hint{display:flex;align-items:center;justify-content:center;gap:5px;padding:11px 13px;border-radius:9px;background:#d8f49b;color:#152a11!important;font-size:13px;font-weight:800;text-decoration:none!important;white-space:nowrap}
.tray-open:hover{background:#c4e77b}.tray-hint{background:#f6f7f1;color:var(--muted)!important}
.tray-status{margin:7px 0 0;font-size:11px;color:var(--muted)}
.compare-tray-enter-active,.compare-tray-leave-active{transition:opacity .2s,transform .2s}.compare-tray-enter-from,.compare-tray-leave-to{opacity:0;transform:translate(-50%,12px)}
@media(max-width:760px){.compare-tray{width:calc(100% - 20px);bottom:calc(8px + env(safe-area-inset-bottom));padding:10px}.tray-inner{flex-wrap:wrap;gap:8px}.tray-head{flex:1}.tray-offers{order:3;flex-basis:100%}.tray-offer img{width:29px;height:29px}.tray-clear{padding:5px}.tray-open,.tray-hint{padding:10px;font-size:12px}.tray-status{margin-top:5px}}
@media(max-width:380px){.tray-offer img,.tray-offer>svg{display:none}.tray-offer span{font-size:10px}}
@media(prefers-reduced-motion:reduce){.compare-tray-enter-active,.compare-tray-leave-active{transition:none}}
</style>
