import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COMPARISON_TTL_SECONDS, validateOfferIds, toComparisonOffer, resolveComparisonOffers, SHARE_ID } from '../model.ts'
import type { NormalizedTour, TravelProvider } from '../../../shared/types/tour'

const fixture = (id = 'sletat:1', extra = {}) => ({
  id, hotel: 'Hotel One', provider: 'sletat', price: 105000, fullPrice: 110000, currency: 'RUB',
  adults: 2, children: 0, duration: 7, tags: ['4★'], images: ['javascript:alert(1)', 'https://example.com/hotel.jpg'],
  bookingUrl: 'https://example.com/reserve?private=1', priceUpdatedAt: '2026-12-22T12:00:00Z',
  ...extra,
}) as unknown as NormalizedTour

test('two or three unique, bounded IDs only', () => {
  assert.deepEqual(validateOfferIds(['sletat:1', 'b-2']), ['sletat:1', 'b-2'])
  assert.deepEqual(validateOfferIds(['a', 'b', 'c']), ['a', 'b', 'c'])
  for (const ids of [null, 'a', ['a'], ['a','a'], ['a','b','c','d'], ['../a','b'], ['a/b','c'], ['a'.repeat(129),'c'], [1,'b']]) {
    assert.equal(validateOfferIds(ids), null)
  }
})

test('snapshot is whitelisted and prefers explicitly supplied full price', () => {
  const item = toComparisonOffer(fixture())
  assert.equal(item.kind, 'package')
  assert.equal(item.amount, 110000)
  assert.equal(item.priceKind, 'full')
  assert.equal(item.children, 0)
  assert.equal(item.adults, 2)
  assert.equal(item.stars, 4)
  assert.equal(item.image, 'https://example.com/hotel.jpg')
  assert.equal(item.priceUpdatedAt, '2026-12-22T12:00:00.000Z')
  assert.ok(!('bookingUrl' in item))
})

test('unknown price, currency, age/party and images are not fabricated', () => {
  const item = toComparisonOffer(fixture('b', { fullPrice: undefined, adults: undefined, children: undefined, images: ['javascript:alert(1)'], image: 'data:image/svg+xml,foo' }))
  assert.equal(item.priceKind, 'offer')
  assert.equal(item.amount, 105000)
  assert.equal(item.adults, undefined)
  assert.equal(item.children, undefined)
  assert.equal(item.image, undefined)
  assert.equal(toComparisonOffer(fixture('b', { currency: 'XXX' })).amount, undefined)
  assert.equal(toComparisonOffer(fixture('b', { provider: 'Booking.com' })).kind, 'hotel')
})

test('resolve from providers in input order; ignore mismatched IDs and failures, reject incomplete share', async () => {
  const broken = { getOffer: async () => { throw Error('offline') } } as unknown as TravelProvider
  const provider = { getOffer: async (id: string) => id === 'missing' ? undefined : fixture(id === 'wrong' ? 'unexpected' : id) } as unknown as TravelProvider
  const result = await resolveComparisonOffers(['sletat:2','sletat:1'], [broken, provider])
  assert.deepEqual(result?.map(item => item.id), ['sletat:2','sletat:1'])
  assert.equal(await resolveComparisonOffers(['sletat:1','missing'], [provider]), null)
  assert.equal(await resolveComparisonOffers(['sletat:1','wrong'], [provider]), null)
})

test('share UUID format and seven-day TTL', () => {
  assert.equal(COMPARISON_TTL_SECONDS, 604800)
  assert.ok(SHARE_ID.test('00000000-0000-4000-a000-000000000000'))
  assert.ok(!SHARE_ID.test('../x'))
})
