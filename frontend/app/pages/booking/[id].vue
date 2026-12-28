<template>
  <div v-if="tour" class="page journey-ui journey-enter">
    <NuxtLink :to="`/tours/${tour.id}`" class="back">← Вернуться к предложению</NuxtLink>
    <div class="layout">
      <div class="form-area">
        <h1>Оформление поездки</h1><div class="secure-line"><ShieldCheck :size="16" /><span>Перед оплатой проверим цену у поставщика</span></div>
      <p class="lead">Укажите имена и фамилии так, как они написаны в документах для поездки.</p>
        <section class="card"><h2>Контакты</h2><div class="fields"><label>Email<input v-model="contact.email" type="email" autocomplete="email"></label><label>Телефон<input v-model="contact.phone" type="tel" autocomplete="tel"></label></div></section>
        <section class="card"><h2>Адрес плательщика</h2><div class="fields"><label>Страна<input v-model="contact.address.country" autocomplete="country"></label><label>Город<input v-model="contact.address.city" autocomplete="address-level2"></label><label>Адрес<input v-model="contact.address.address" autocomplete="street-address"></label><label>Индекс<input v-model="contact.address.zip" autocomplete="postal-code"></label></div></section><section class="card"><h2>Скидка и промокод</h2><div class="promo-row"><input v-model="promoCode" aria-label="Промокод" placeholder="Введите промокод" @keyup.enter="checkPromo"><button type="button" @click="checkPromo" :disabled="promoLoading">{{ promoLoading ? "Проверяем…" : "Применить" }}</button></div><p v-if="promoMessage" :class="{promoError: !promoValid, promoSuccess: promoValid}" class="promo-message">{{ promoMessage }}</p><div v-if="loyaltyDiscount > 0 && !promoValid" class="loyalty-note">Скидка Trove Club — {{ loyaltyDiscount }}%.</div></section><section class="card"><div class="section-head"><h2>Путешественники</h2><button type="button" :disabled="passengers.length>=9" @click="addPassenger">+ Добавить</button></div><div v-for="(passenger,index) in passengers" :key="index" class="passenger"><strong>Путешественник {{index+1}}</strong><div class="fields"><label>Имя<input v-model="passenger.firstName" autocomplete="given-name"></label><label>Фамилия<input v-model="passenger.lastName" autocomplete="family-name"></label><label>Дата рождения<input v-model="passenger.birthDate" type="date"></label></div><button v-if="passengers.length>1" class="remove" type="button" @click="passengers.splice(index,1)">Удалить</button></div></section>
        <label class="consent"><input v-model="termsAccepted" type="checkbox"> <span>Я принимаю <NuxtLink to="/legal/terms" target="_blank">условия использования</NuxtLink> и <NuxtLink to="/legal/privacy" target="_blank">политику конфиденциальности</NuxtLink>.</span></label><div v-if="error" role="alert" class="error">{{ error }}</div><button class="journey-action primary" :disabled="loading" @click="submit">{{loading?'Проверяем цену и оформляем оплату…':'Проверить цену и перейти к оплате'}}</button>
      </div>
      <aside class="summary"><img v-if="tour.image" :src="tour.image" :alt="tour.title"><span class="kicker">Ваш выбор</span><h2>{{tour.title}}</h2><p v-if="tour.hotel !== tour.title">{{tour.hotel}}</p><div class="line"><span>{{tour.destination}}</span><strong>{{tour.duration}} ноч.</strong></div><div v-if="discount > 0" class="line"><span>Стоимость</span><strong>{{formatPrice(tour.price,tour.currency)}}</strong></div>
        <div v-if="discount > 0" class="line discount"><span>Скидка</span><strong>−{{formatPrice(discount,tour.currency)}}</strong></div>
        <div class="line total"><span>Итого</span><strong>{{formatPrice(displayPrice,tour.currency)}}</strong></div>
        <small>Предварительная стоимость</small></aside>
    </div>
  </div>
</template>
<script setup lang="ts">
import { ShieldCheck } from '@lucide/vue'
import { formatPrice } from '@entities/tours/model/tour'
import type { Tour } from '../../../types/tours'
import { useAnalytics } from '../../../composables/useAnalytics';
import { useAuth } from '../.././../composables/useAuth';
import { useTours } from '../../../composables/useTours';
import { useBookings } from '../../../composables/useBookings'
import { useLoyalty } from '../../../composables/useLoyalty'
const route=useRoute(); const analytics=useAnalytics(); const auth=useAuth(); const {getDetail}=useTours(); const bookings=useBookings(); const loyalty=useLoyalty(); const tour=ref<Tour|null>(null); const loading=ref(false); const error=ref(''); const promoCode=ref(''); const promoLoading=ref(false); const promoValid=ref(false); const promoMessage=ref(''); const promoDiscount=ref(0); const loyaltyDiscount=ref(0); const contact=reactive({email:'',phone:'',address:{country:'RU',city:'',address:'',zip:''}}); const passengers=ref([{firstName:'',lastName:'',birthDate:''}]); const termsAccepted=ref(false)
const discount=computed(()=>promoValid.value?promoDiscount.value:(tour.value?Math.round(tour.value.price*loyaltyDiscount.value/100):0)); const displayPrice=computed(()=>tour.value?Math.max(1,tour.value.price-discount.value):0);
const checkPromo=async()=>{if(!tour.value||!promoCode.value.trim())return;promoLoading.value=true;promoMessage.value='';promoValid.value=false;try{const q=await loyalty.validate(promoCode.value,tour.value.price,tour.value.destination);promoValid.value=q.valid;promoDiscount.value=q.discount;promoMessage.value=q.valid?`Промокод применён: −${formatPrice(q.discount,tour.value.currency)}`:(q.reason||'Промокод недействителен')}catch(e){promoMessage.value=e instanceof Error?e.message:'Промокод недействителен'}finally{promoLoading.value=false}};
const addPassenger=()=>{if(passengers.value.length<9)passengers.value.push({firstName:'',lastName:'',birthDate:''})}
onMounted(async()=>{
  const d=await getDetail(String(route.params.id));
  if(!d){await navigateTo('/tours');return}
  // Do not collect traveler details for search-only/partner offers.
  if(d.provider.commerce?.nativeCheckout!==true){await navigateTo(`/tours/${encodeURIComponent(d.item.id)}`,{replace:true});return}
  await auth.load();
  if(!auth.user.value){await navigateTo({path:'/auth/login',query:{redirect:`/booking/${route.params.id}`}});return}
  contact.email=auth.user.value.email||'';contact.phone=auth.user.value.phone||'';
  await loyalty.load().catch(()=>undefined);loyaltyDiscount.value=loyalty.profile.value?.personalDiscountPercent??0;
  tour.value=d.item
})
const submit=async()=>{if(!tour.value)return;error.value='';if(!termsAccepted.value){error.value='Подтвердите согласие с условиями использования и политикой конфиденциальности.';return};if(!contact.email||!contact.phone||!contact.address.country||!contact.address.city||!contact.address.address||passengers.value.some(p=>!p.firstName.trim()||!p.lastName.trim())){error.value='Заполните контакты, адрес плательщика, имена и фамилии путешественников.';return};void analytics.track('checkout_started',{offerId:tour.value.id});loading.value=true;try{const d=await getDetail(tour.value.id);if(!d)throw new Error('Предложение не найдено');if(d.provider.commerce?.nativeCheckout!==true)throw new Error('Оплата на Trove недоступна для этого предложения');const idempotencyKey=crypto.randomUUID();const preview=await bookings.preview({offerId:tour.value.id,providerId:d.provider.id,passengers:passengers.value,contact,promoCode:promoValid.value?promoCode.value.trim():undefined,idempotencyKey,consent:{termsAccepted:true,termsVersion:'2026-09-21',privacyVersion:'2026-09-21'}});const intent=await bookings.createPaymentIntent(preview.id);if (intent.checkoutUrl) { window.location.assign(intent.checkoutUrl); return }
    await navigateTo({path:`/payment/mock/${intent.id}`,query:{bookingId:preview.id,previewToken:preview.previewToken}})}catch(e){error.value=e instanceof Error?e.message:'Не удалось создать бронирование'}finally{loading.value=false}}
</script>
<style scoped>
.page { width:min(1120px,calc(100% - 48px)); margin:auto; padding:24px 0 84px }
.back { text-decoration:none; font-size:14px; display:inline-flex; align-items:center; min-height:44px }
.layout { display:grid; grid-template-columns:minmax(0,1.7fr) minmax(310px,1fr); align-items:start; gap:clamp(24px,5vw,64px); margin-top:16px }
.form-area,.fields>* { min-width:0 }
h1 { margin:0 0 15px; font-size:clamp(31px,3.8vw,47px) }
.secure-line { display:flex; align-items:center; gap:7px; color:var(--ink-2); font-size:14px }
.secure-line svg { flex:none }
.lead { margin:12px 0 26px; font-size:15px; color:var(--ink-2) }
.card,.summary { padding:24px; border:1px solid var(--line); background:var(--paper); border-radius:18px }
.card+.card { margin-top:14px }
h2 { font-size:22px; margin:0 0 18px }
.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px }
label,.passenger strong { font-size:14px; font-weight:600 }
input:not([type=checkbox]) { display:block; min-width:0; width:100%; min-height:48px; margin-top:6px; border:1px solid var(--line-strong); border-radius:10px; background:var(--canvas); padding:10px 12px; font-size:16px; font-weight:450 }
.section-head,.promo-row,.line { display:flex; align-items:center; justify-content:space-between; gap:12px; margin:0 }
.section-head { flex-wrap:wrap }
.section-head h2 { margin:0 }
.promo-row input:not([type=checkbox]) { margin:0 }
.card button { border:0; background:var(--surface); color:var(--ink); font-size:14px; padding:10px 14px; border-radius:10px; min-height:44px; cursor:pointer; font-weight:650 }
.card button:hover { background:var(--surface-2) }
.card button:disabled { opacity:.5 }
.passenger { margin-top:16px; border-top:1px solid var(--line); padding-top:16px }
.passenger strong { display:block; margin-bottom:10px }
.card .remove,.promoError,.error { color:var(--danger); margin-top:10px }
.consent { display:flex; gap:10px; align-items:flex-start; margin:20px 0; font-weight:450 }
.consent input { width:20px; height:20px; margin:0; flex:none; accent-color:var(--journey-forest) }
.error { margin-bottom:12px }
.primary { width:100%; min-height:54px }
.summary { position:sticky; top:calc(var(--header-height) + 18px); overflow:hidden; box-shadow:var(--journey-shadow) }
.summary img { width:calc(100% + 48px); max-width:none; height:194px; display:block; object-fit:cover; margin:-24px -24px 22px }
.kicker,.summary small { font-size:13px; color:var(--ink-2) }
.summary h2 { margin:7px 0 18px; font-size:24px }
.line { padding:12px 0; border-top:1px solid var(--line); font-size:15px }
.line strong { text-align:right }
.total { font-weight:700; font-size:21px; padding-bottom:0 }
.discount,.promoSuccess { color:var(--green) }
.loyalty-note,.promo-message { margin:10px 0 0; font-size:14px }
@media(max-width:800px){
 .page { width:calc(100% - 32px); padding-top:10px }
 .layout { grid-template-columns:minmax(0,1fr); margin-top:8px }
 .summary { order:-1; position:static; padding:18px }
 .summary img { float:right; width:78px; height:78px; margin:0 0 12px 12px; border-radius:10px }
 .summary h2 { font-size:20px }
 .line { clear:both; padding:8px 0 }
 .card { padding:18px }
}
@media(max-width:540px){.fields { grid-template-columns:minmax(0,1fr) }.promo-row { display:grid; grid-template-columns:minmax(0,1fr) }}
</style>
