import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toComparisonOffer, changeSelection, restoreSelection, canComparePrice, cheapestOffer, pricePerNight, formatComparisonPrice } from '../features/comparison/model/comparison.ts'

const offer = (id, amount = 100000, extra = {}) => ({
  id, hotel: 'Hotel ' + id, kind: 'package', priceKind: 'full', amount, currency: 'RUB', adults: 2, children: 0, duration: 7,
  ...extra,
})

test('toggle selection, cap at three, remove and add again', () => {
  let items = []
  for (const id of ['a', 'b', 'c']) {
    const result = changeSelection(items, offer(id))
    assert.equal(result.action, 'added')
    items = result.items
  }
  assert.equal(changeSelection(items, offer('d')).action, 'full')
  const removed = changeSelection(items, offer('b'))
  assert.equal(removed.action, 'removed')
  assert.deepEqual(removed.items.map(i => i.id), ['a','c'])
  assert.equal(changeSelection(removed.items, offer('d')).action, 'added')
})

test('restore public snapshots: no malformed IDs, duplicates, unsafe images or hidden data', () => {
  const restored = restoreSelection([null, offer('../a'), offer('a', 100, { image: 'javascript:alert(1)', bookingUrl: 'secret' }), offer('a'), offer('b'), offer('c'), offer('d')])
  assert.deepEqual(restored.map(i => i.id), ['a','b','c'])
  assert.equal(restored[0].image, undefined)
  assert.ok(!('bookingUrl' in restored[0]))
  assert.deepEqual(restoreSelection({}), [])
  assert.equal(restoreSelection([offer('a', -10)])[0].amount, undefined)
})

test('only comparable full package prices can be ranked', () => {
  const a = offer('a', 100000), b = offer('b', 120000), c = offer('c', 160000)
  assert.equal(canComparePrice([a,b,c]), true)
  assert.deepEqual(cheapestOffer([c,a,b]), { id:'a', difference: 20000 })
  assert.equal(cheapestOffer([a, offer('b',100000)]), null)
  for (const patch of [{currency:'EUR'}, {kind:'hotel'}, {kind:'unknown'}, {priceKind:'offer'}, {adults:undefined}, {adults:1}, {children:undefined}, {children:1}, {amount:undefined}]) {
    assert.equal(cheapestOffer([a,{...b,...patch}]), null)
  }
  assert.equal(cheapestOffer([a]), null)
})

test('average package price per night needs known composition, duration and full price', () => {
  assert.equal(pricePerNight(offer('a', 70000)), 10000)
  for (const patch of [{duration:undefined}, {children:undefined}, {kind:'hotel'}, {priceKind:'offer'}, {currency:undefined}, {adults:undefined}, {children:1}]) {
    assert.equal(pricePerNight(offer('a',70000,patch)), undefined)
  }
  assert.match(formatComparisonPrice(123456,'RUB'), /123\s456/)
  assert.equal(formatComparisonPrice(undefined, 'RUB'), 'Уточняется')
})

test('projection prefers full amount and does not infer guest count', () => {
  const source = { id:'a', hotel:'Hotel', provider:'sletat', price:100000, fullPrice:120000, currency:'RUB', images:[], tags:['4★'] }
  const item = toComparisonOffer(source)
  assert.equal(item.amount, 120000)
  assert.equal(item.priceKind, 'full')
  assert.equal(item.children, undefined)
  assert.equal(item.stars, 4)
  assert.equal(cheapestOffer([item,offer('b')]), null)
  assert.equal(toComparisonOffer({...source,fullPrice:0}).priceKind, 'offer')
})
