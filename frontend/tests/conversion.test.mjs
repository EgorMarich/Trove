import assert from 'node:assert/strict'
import test from 'node:test'
import { checkedQuote, galleryIndex, guestLabel, swipeDirection } from '../features/tour-detail/model/presentation.ts'
import { stickerOffset } from '../shared/motion/sticker.ts'

test('gallery wraps in both directions and remains safe when no images survive', () => {
  assert.equal(galleryIndex(0, -1, 4), 3)
  assert.equal(galleryIndex(3, 1, 4), 0)
  assert.equal(galleryIndex(2, 1, 0), 0)
  assert.equal(galleryIndex(0, -1, 1), 0)
})
test('only intentional horizontal swipes change the photo', () => {
  assert.equal(swipeDirection(-65, 10), 1)
  assert.equal(swipeDirection(65, -10), -1)
  assert.equal(swipeDirection(25, 0), 0)
  assert.equal(swipeDirection(65, 70), 0)
  assert.equal(swipeDirection(NaN, 0), 0)
})
test('quote is presented separately only when observed with a valid amount and currency', () => {
  const quote = { amount: 95_200, currency: 'RUB' }
  const observed = checkedQuote({ status: 'observed', quote, checkedAt: '2026-12-24T08:00:00Z' })
  assert.match(observed.label, /95[\s\u00a0]200.*₽/)
  assert.ok(observed.checkedAt)
  for (const status of ['pending', 'unavailable', 'error']) assert.equal(checkedQuote({ status, quote }), null)
  assert.equal(checkedQuote({ status: 'observed', quote: { amount: -1, currency: 'RUB' } }), null)
  assert.equal(checkedQuote({ status: 'observed', quote: { amount: 100, currency: 'invalid' } }), null)
  assert.equal(checkedQuote(null), null)
})
test('guest composition is shown only for known adults and children are not invented', () => {
  assert.equal(guestLabel(2, 1), '2 взр., 1 дет.')
  assert.equal(guestLabel(2, undefined), '2 взр.')
  assert.equal(guestLabel(undefined, 2), '')
  assert.equal(guestLabel(0, 0), '')
  assert.equal(guestLabel(2.5, 1), '')
})
test('sticker movement remains bounded and neutral at the center', () => {
  assert.deepEqual(stickerOffset(50, 40, 100, 80), { x: 0, y: 0, rotate: 0 })
  assert.deepEqual(stickerOffset(500, -500, 100, 80), { x: 8, y: -8, rotate: 5 })
  assert.deepEqual(stickerOffset(NaN, 1, 100, 0), { x: 0, y: 0, rotate: 0 })
})
