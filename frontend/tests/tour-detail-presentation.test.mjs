import assert from 'node:assert/strict'
import test from 'node:test'
import { coordinatesValid, mealName, offerPrice, priceDate, tourPhotos, webUrl } from '../features/tour-detail/model/presentation.ts'

test('gallery accepts the legacy single image and drops duplicate/invalid URLs', () => {
  assert.deepEqual(tourPhotos(undefined, 'https://example.com/hotel.jpg'), ['https://example.com/hotel.jpg'])
  assert.deepEqual(tourPhotos(['https://example.com/hotel.jpg', null, '', 'javascript:alert(1)'], 'https://example.com/hotel.jpg'), ['https://example.com/hotel.jpg'])
  assert.deepEqual(tourPhotos(undefined, undefined), [])
})

test('booking links accept only HTTP(S) without credentials', () => {
  assert.equal(webUrl('https://example.com/booking'), 'https://example.com/booking')
  for (const invalid of ['', undefined, 'javascript:alert(1)', '//example.com', 'https://a:b@example.com/']) assert.equal(webUrl(invalid), '')
})

test('price respects currency and prefers valid full price', () => {
  const euro = offerPrice(1234, 800, 'EUR')
  assert.equal(euro.full, true)
  assert.match(euro.label, /1[\s\u00a0]234.*€/)
  const usd = offerPrice(0, 100, 'USD')
  assert.equal(usd.full, false)
  assert.match(usd.label, /\$/)
  assert.equal(offerPrice(undefined, NaN, 'RUB').label, 'Цена уточняется')
  assert.equal(offerPrice(-1, 100, undefined).label, '100')
})

test('meal display covers provider codes and provider-provided text', () => {
  assert.equal(mealName('AI'), 'Всё включено')
  assert.equal(mealName('all-inclusive'), 'Всё включено')
  assert.equal(mealName('room-only'), 'Без питания')
  assert.equal(mealName('Необычный тариф'), 'Необычный тариф')
  assert.equal(mealName(''), '')
})

test('missing timestamps and coordinates have safe presentation', () => {
  assert.equal(priceDate('invalid'), '')
  assert.notEqual(priceDate('2026-12-01T10:00:00Z'), '')
  assert.equal(coordinatesValid(0, 45), true)
  assert.equal(coordinatesValid(null, 45), false)
  assert.equal(coordinatesValid(91, 45), false)
})
