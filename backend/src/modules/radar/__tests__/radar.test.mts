import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchPackagePrices, sletatCandidate, bookingCandidate, bookingDisplayPrice, validBookingReference, travelDate, dropFromAnchor, planObservation, amountOf, type BookingReference } from '../model.ts'
import type { NormalizedTour } from '../../../shared/types/tour'

const date = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0,10)
const start = date(10), end = date(17)
const quoteTime = new Date().toISOString()
const tour = (patch: Partial<NormalizedTour> = {}) => ({
  id:'sletat-123', provider:'Sletat', providerOfferId:'123', hotelId:'456', title:'Hotel', hotel:'Hotel', destination:'Турция', city:'Анталья',
  departure:'Москва', departureDate:start, duration:7, adults:2, children:0, price:100000, fullPrice:105000, currency:'RUB', priceCurrencyConfirmed:true,
  meal:'AI', room:'Standard, 2 взр.', images:['javascript:alert(1)','https://example.com/hotel.jpg'],
  priceUpdatedAt:quoteTime, bookingUrl:'https://example.com/secret', ...patch,
}) as NormalizedTour

test('calendar dates are validated, including invalid days', () => {
  assert.equal(travelDate('05.07.2027'), '2027-07-05')
  assert.equal(travelDate('05/07/2027'), '2027-07-05')
  assert.equal(travelDate('2027-02-29'), undefined)
  assert.equal(travelDate('2027-2-3'), undefined)
  assert.equal(travelDate(null), undefined)
})

test('Sletat snapshots only valid exact offers; updated amount keeps fingerprint', () => {
  const first = sletatCandidate(tour())!
  assert.equal(first.amount, 105000)
  assert.equal(first.mode, 'observed')
  assert.equal(first.basis, 'full')
  assert.equal(first.snapshot.image, 'https://example.com/hotel.jpg')
  assert.ok(!('bookingUrl' in first.snapshot))
  const later = sletatCandidate(tour({fullPrice:95000, priceUpdatedAt:new Date(Date.now()+100).toISOString()}))!
  assert.equal(first.fingerprint,later.fingerprint)
  assert.notEqual(first.fingerprint, sletatCandidate(tour({room:'Deluxe'}))?.fingerprint)
  assert.notEqual(first.fingerprint, sletatCandidate(tour({currency:'EUR'}))?.fingerprint)
  assert.notEqual(first.fingerprint, sletatCandidate(tour({meal:'BB'}))?.fingerprint)
  assert.notEqual(first.fingerprint, sletatCandidate(tour({departureDate:date(11)}))?.fingerprint)
  assert.notEqual(first.fingerprint, sletatCandidate(tour({fullPrice:undefined}))?.fingerprint)
  for (const patch of [{children:1},{priceCurrencyConfirmed:false},{adults:undefined},{children:undefined},{hotelId:undefined},{room:''},{duration:0},{departureDate:date(-1)},{priceUpdatedAt:'invalid'},{price:0,fullPrice:0}]) {
    assert.equal(sletatCandidate(tour(patch)),null)
  }
})

const ref: BookingReference = {accommodationId:1001, productId:'P-1', checkin:start, checkout:end, adults:2, currency:'EUR', bookerCountry:'ru'}
test('Booking identity includes occupancy and stay; must have the exact product', () => {
  const b = tour({ id:'booking-1001-P-1',provider:'Booking.com',providerOfferId:'1001:P-1',currency:'EUR',price:420,fullPrice:undefined,departure:'Отель' })
  assert.ok(validBookingReference(ref))
  assert.equal(bookingCandidate(b,ref)?.amount,420)
  assert.notEqual(bookingCandidate(b,ref)?.fingerprint,bookingCandidate(b,{...ref,adults:3})?.fingerprint)
  assert.equal(bookingCandidate(b,{...ref,productId:'P-2'}),null)
  assert.equal(bookingCandidate(b,{...ref,checkin:date(11)}),null)
  assert.ok(!validBookingReference({...ref,checkout:'bad'}))
})

test('Booking recheck selects exact product rather than cheapest or first room', () => {
  const payload = { id:1001,currency:'EUR',products:[{id:'P-2',price:{display:10}},{id:'P-1',price:{display:410}}] }
  assert.deepEqual(bookingDisplayPrice(payload,ref),{status:'tracking',amount:410})
  assert.deepEqual(bookingDisplayPrice([payload],ref),{status:'tracking',amount:410})
  assert.deepEqual(bookingDisplayPrice({...payload,products:[payload.products[0]]},ref),{status:'unavailable'})
  assert.deepEqual(bookingDisplayPrice({...payload,currency:'USD'},ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice({...payload,currency:undefined},ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice({...payload,currency:undefined},ref,true),{status:'tracking',amount:410})
  assert.deepEqual(bookingDisplayPrice({...payload,products:[{id:'P-1',price:{total:410}}]},ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice({...payload,products:[{id:'P-1',price:{display:410,currency:'USD'}}]},ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice({...payload,products:undefined},ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice({...payload,products:[payload.products[1],payload.products[1]]},ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice({...payload,id:1002},ref),{status:'error'})
})

test('threshold uses cents, no alert on increase, equal price or subthreshold drop', () => {
  assert.ok(dropFromAnchor(100,95,5))
  assert.ok(dropFromAnchor(0.2,0.19,5))
  assert.ok(!dropFromAnchor(100,95.01,5))
  assert.ok(!dropFromAnchor(100,105,5))
  assert.ok(!dropFromAnchor(100,100,1))
  assert.ok(!dropFromAnchor(100,0,5))
  assert.ok(!dropFromAnchor(100,50,7))
  assert.equal(amountOf(NaN),undefined)
})

test('history and alert anchor: ignore old observations, no duplicate points, accumulate small drops', () => {
  const before='2026-01-01T12:00:00Z', after='2026-01-01T13:00:00Z'
  assert.equal(planObservation(100,100,5,before,90,before),null)
  assert.deepEqual(planObservation(100,100,5,before,100,after),{changed:false,alert:false,nextAnchor:100})
  assert.deepEqual(planObservation(100,100,5,before,98,after),{changed:true,alert:false,nextAnchor:100})
  assert.deepEqual(planObservation(98,100,5,before,95,after),{changed:true,alert:true,nextAnchor:95})
  assert.deepEqual(planObservation(95,95,5,before,100,after),{changed:true,alert:false,nextAnchor:95})
  assert.deepEqual(planObservation(100,95,5,before,96,after),{changed:true,alert:false,nextAnchor:95})
})

test('package refresh isolates other rooms, dates, currency and operators; conflicts stay ambiguous', () => {
  const base = sletatCandidate(tour())!
  assert.equal(base.snapshot.hotelId,'456')
  const cheaper = tour({fullPrice:90000})
  const others = [tour({room:'Deluxe'}),tour({departureDate:end}),tour({providerOfferId:'999'}),
    tour({fullPrice:undefined}),tour({currency:'EUR'}),tour({children:1})]
  assert.equal(matchPackagePrices(others).has(base.fingerprint),false)
  assert.equal(matchPackagePrices([...others,cheaper,cheaper]).get(base.fingerprint),90000)
  assert.equal(matchPackagePrices([cheaper,tour(),cheaper]).get(base.fingerprint),null)
})

import { bestMatches, parseCriteria } from '../smart-model.ts'
test('smart search validates limits, full group price, meals, departure, guests and stars',()=>{
  const criteria=parseCriteria({countries:['Турция'],departure:'Москва',from:start,to:end,
    min:7,max:12,adults:2,budget:105000,stars:4,allInclusive:true})!
  assert.ok(criteria)
  for(const patch of [{min:15},{from:end,to:start},{adults:0},{countries:[]},{budget:0},{stars:6},{to:date(52)}])
    assert.equal(parseCriteria({...criteria,...patch}),null)
  const offer=tour({inventory:'package',tags:['4*']})
  const match=(items:NormalizedTour[])=>bestMatches(items,criteria,'Турция')
  assert.equal(match([offer,offer]).length,1)
  for(const patch of [{inventory:'hotel'},{tags:['3*']},{meal:'HB'},{fullPrice:105001},{fullPrice:undefined},
    {adults:1},{duration:13},{departureDate:date(19)},{departure:'Казань'},{destination:'Египет'},{currency:'USD'}])
    assert.equal(match([{...offer,...patch} as NormalizedTour]).length,0)
  assert.equal(match([offer,{...offer,fullPrice:110000}]).length,0)
})

import { priceSignal, dealQuotes, selectDeals } from '../deal-model.ts'
test('feed compares recent changes without promoting unchanged or sparse histories',()=>{
  const point=(amount:number,days=0)=>({amount,observedAt:new Date(Date.now()-days*86400000).toISOString()})
  const now=point(95000)
  assert.deepEqual(priceSignal(now,[point(115000,3),point(100000,1)]),{drop:5,previous:100000,low:true})
  assert.equal(priceSignal(point(95000.01),[point(100000,1)]).drop,0)
  assert.equal(priceSignal(now,[point(100000,1)]).low,false)
  assert.equal(priceSignal(now,[point(100000,31)]).drop,0)
  assert.equal(priceSignal(now,[point(100000,11),point(95000,9)]).drop,0)
  assert.equal(priceSignal(now,[point(91000,5),point(100000,3),now]).low,false)
  assert.equal(priceSignal(now,[]).low,false)
})
test('feed gates full prices, cache age, superseded quotes, upcoming dates and private matches',()=>{
  const now=Date.now()
  const item=tour({inventory:'package',tags:['5*']})
  const visitor={watched:new Set<string>(),searches:[]}
  const offers=dealQuotes([item],now)
  const {fingerprint}=offers[0].quote
  const filter=(patch:Partial<NormalizedTour>)=>selectDeals(dealQuotes([{...item,...patch}],now),new Map(),visitor,now)
  assert.equal(filter({departureDate:date(7)})[0].soon,true)
  assert.equal(filter({departureDate:date(8)}).length,0)
  for(const patch of [{inventory:'hotel' as const},{fullPrice:undefined},{currency:'USD' as const},
    {priceUpdatedAt:new Date(now-900000).toISOString()},{priceCurrencyConfirmed:false}])
    assert.equal(filter({...patch,departureDate:date(1)}).length,0)
  const watched={watched:new Set([fingerprint]),searches:[]}
  const [deal]=selectDeals(offers,new Map(),watched,now)
  assert.equal(deal.reason,'watch')
  assert.ok(!('fingerprint' in deal || 'bookingUrl' in deal))
  const newer=new Map([[fingerprint,{last_seen:new Date(now+1),last_amount:'123456',points:[]}]])
  assert.equal(selectDeals(offers,newer,watched,now).length,0)
  assert.equal(selectDeals(offers,new Map(),visitor,now).length,0)
})
