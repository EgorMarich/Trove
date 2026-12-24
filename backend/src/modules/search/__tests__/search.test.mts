import test from 'node:test'
import assert from 'node:assert/strict'
import { searchTours, SearchExpiredError } from '../service.ts'
import { parseSearchQuery, SearchQueryError } from '../query.ts'
import type { NormalizedTour, SearchParams, TravelProvider } from '../../../shared/types/tour.ts'

const tour = (id: string, price: number, overrides: Partial<NormalizedTour> = {}): NormalizedTour => ({
  id, provider: 'test', providerOfferId: id, title: id, hotel: id, city: 'Анталья', destination: 'Турция',
  countryCode: 'TR', images: ['https://example.org/hotel.jpg'], rating: 4.7, reviews: 10,
  duration: 12, departureDate: '2027-02-10', departure: 'Москва', price, currency: 'RUB',
  meal: 'all-inclusive', room: 'Standard', flight: { departureAirport: '', departureTime: '', arrivalAirport: '', arrivalTime: '', direct: true },
  tags: ['5*'], troveScore: 90, reasons: [], priceUpdatedAt: '2027-01-01T00:00:00Z', ...overrides,
})
const provider = (id: string, search: TravelProvider['search']): TravelProvider => ({
  id, name: id, capabilities: { search: true, priceCheck: false, booking: false, redirect: true },
  search, async getOffer() { return null }, async checkPrice() { return null },
})

test('parses repeated countries, meal codes, flexible dates and price-desc', () => {
  const q = parseSearchQuery(new URLSearchParams('countryIds=4,40&countryIds=119&meals=AI,BB&stars=5&rating=4.5&sort=price-desc&dateFrom=2027-02-10&dateTo=2027-02-12&flexible=3'))
  assert.deepEqual(q.countryIds, [4,40,119])
  assert.deepEqual(q.meals, ['AI','BB'])
  assert.equal(q.dateFrom, '2027-02-07')
  assert.equal(q.dateTo, '2027-02-15')
  assert.equal(q.sort, 'price'); assert.equal(q.order, 'desc')
})

test('rejects invalid inputs and children whose ages cannot be passed to provider', () => {
  for (const q of ['page=-1','priceFrom=9&priceTo=1','dateFrom=2027-02-31','countryIds=0','children=1','guests=10','departure=Брянск']) {
    assert.throws(() => parseSearchQuery(new URLSearchParams(q)), SearchQueryError)
  }
})

test('stable pagination after server-side filtering and descending sort, no repeated provider call', async () => {
  let calls = 0
  const p = provider('test', async () => { calls++; return {
    items: [tour('a', 10), tour('b', 30), tour('c', 20), tour('other-meal', 1, { meal: 'BB' }), tour('different-stars', 100, { tags: ['3*'] }), tour('wrong-currency', 100, {currency:'EUR'})],
    requestId: 1, page: 1, hasMore: true,
  } })
  const params: SearchParams = { meals: ['AI'], stars: ['5'], priceTo: 100, rating: 4.5, duration: 'medium', sort: 'price', order: 'desc', limit: 2 }
  const first = await searchTours(params, [p])
  assert.deepEqual(first.items.map(t => t.id), ['b','c'])
  assert.equal(first.total, 3); assert.equal(first.hasMore,true); assert.equal(first.limited,true)
  const next = await searchTours({ ...params, page: 2, searchId: first.searchId }, [p])
  assert.deepEqual(next.items.map(t => t.id), ['a'])
  assert.equal(next.hasMore, false); assert.equal(calls,1)
  await assert.rejects(() => searchTours({ ...params, page: 2, priceTo: 5, searchId: first.searchId }, [p]), SearchExpiredError)
})

test('multi-country aggregation counts each provider once and discloses failures', async () => {
  const good = provider('good', async p => p.countryIds?.[0] === 4 ? [tour('a', 10)] : Promise.reject(new Error('network')))
  const bad = provider('bad', async () => { throw Error('network') })
  const booking = provider('booking-com', async () => { assert.fail('hotel-only API must not receive Sletat country IDs') })
  const first = await searchTours({ countryIds: [4,40], limit: 1 }, [good,bad,booking])
  assert.equal(first.providers,1); assert.equal(first.requestedProviders,2)
  assert.equal(first.providerStatus.find(p => p.id === 'good')?.partial,true)
  assert.equal(first.providerStatus.find(p => p.id === 'bad')?.ok,false)
  assert.equal(first.items.length,1)
})

test('star rating is not inferred from review score and hotel dedup happens after filtering', async () => {
  const p = provider('test', async () => [
    tour('cheap', 10, { hotelId:'123', meal:'BB' }),
    tour('match', 20, { hotelId:'123', meal:'AI' }),
    tour('not-5-star', 5, { rating: 5, tags: [] }),
  ])
  const result = await searchTours({ meals: ['AI'], stars: ['5'] }, [p])
  assert.deepEqual(result.items.map(t => t.id), ['match'])
})

test('Radar observation hook sees live provider results before filtering, not cached pages, and cannot break search', async () => {
  const p = provider('sletat', async () => ({items:[tour('a',10),tour('b',20,{meal:'BB'})],requestId:1,page:1,hasMore:false}))
  const seen: string[] = []
  const observe = (id: string, items: NormalizedTour[]) => { seen.push(id + ':' + items.map(t=>t.id).join(',')) }
  const params: SearchParams = {meals:['AI'],limit:1,sort:'price'}
  const first = await searchTours(params,[p],observe)
  assert.deepEqual(first.items.map(t=>t.id),['a'])
  assert.deepEqual(seen,['sletat:a,b'])
  await searchTours({...params,searchId:first.searchId,page:2},[p],observe)
  assert.deepEqual(seen,['sletat:a,b'])
  const next = await searchTours(params,[p],()=>{throw new Error('Radar storage unavailable')})
  assert.deepEqual(next.items.map(t=>t.id),['a'])
})
