import assert from 'node:assert/strict'
import test from 'node:test'
import { coordinatesValid, distinctLabels, guestLabel, mapLinks, mealName, nightsLabel, offerPrice, priceDate, roomTitle, showFlight, tourPhotos, webUrl } from '../features/tour-detail/model/presentation.ts'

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

test('price and travellers read naturally without invented guests or extra decimals', () => {
  assert.equal(guestLabel(2, 1, 'long'), '2 взрослых, 1 ребёнок')
  assert.equal(guestLabel(1, undefined, 'long'), '1 взрослый')
  assert.equal(guestLabel(undefined, 2, 'long'), '')
  assert.doesNotMatch(offerPrice(undefined, 125000, 'RUB').label, /,00/)
  assert.match(offerPrice(undefined, 120.5, 'RUB').label, /,50/)
})

test('room label removes only the occupancy suffix added by Sletat', () => {
  assert.equal(roomTitle(', 2 взр.', 'sletat'), '')
  assert.equal(roomTitle('Family, Garden, 2 взр. + 1 дет.', 'sletat'), 'Family, Garden')
  assert.equal(roomTitle('Garden, 2 взр.', 'other'), 'Garden, 2 взр.')
  assert.deepEqual(distinctLabels([' WiFi ', '', 2, null, 'wifi', 'Трансфер', 'Завтрак'], ['завтрак']), ['WiFi', 'Трансфер'])
  assert.deepEqual([1, 2, 5, 11, 21, 0].map(nightsLabel), ['1 ночь', '2 ночи', '5 ночей', '11 ночей', '21 ночь', ''])
})

test('hotel map is built only from meaningful numeric coordinates in correct map order', () => {
  assert.equal(mapLinks(0,0),null)
  assert.equal(mapLinks('45',0),null)
  assert.equal(mapLinks(46,195),null)
  const link = new URL(mapLinks(36.75,30.5).embed)
  assert.equal(link.hostname, 'www.openstreetmap.org')
  assert.equal(link.searchParams.get('marker'), '36.75,30.5')
  assert.equal(link.searchParams.get('bbox'), '30.487000,36.742000,30.513000,36.758000')
})

test('offer with ground transport or excluded transport does not promise a flight', () => {
  const pkg = { inventory:'package', departure:'Москва', destination:'Турция' }
  assert.equal(showFlight(pkg), true)
  assert.equal(showFlight(pkg, false), false)
  assert.equal(showFlight({...pkg, inventory:'hotel'}), false)
  assert.equal(showFlight({...pkg, tourFlags:['Автобус']}), false)
  assert.equal(showFlight({...pkg, tourFlags:['Ж/д', 'Чартер']}), true)
})
