import test from 'node:test'
import assert from 'node:assert/strict'
import { canRenderMini, miniRoot, miniSection, miniBackPath, travelPath } from '../features/telegram/model/navigation.ts'
import { safeInset, loadTelegramSdk, webApp, selectionFeedback } from '../features/telegram/model/sdk.ts'

test('normal website links are not rewritten', () => {
  for (const route of ['/', '/tours', '/tours/offer', '/en/account', '/telegram-other']) {
    assert.equal(miniRoot(route), null)
    for (const target of ['/', '/tours', '/tours/offer', '/account/radar', '/compare'])
      assert.equal(travelPath(route,target),target)
  }
})
test('mini navigation keeps catalog, details, favorites, Radar and comparison inside parent route', () => {
  const links = {'/':'/telegram','/#search':'/telegram/search','/tours':'/telegram/tours','/tours/test:42':'/telegram/tours/test%3A42','/favorites':'/telegram/favorites','/compare':'/telegram/compare','/account/radar':'/telegram/radar','/account':'/telegram/profile'}
  for (const [site,mini] of Object.entries(links)) assert.equal(travelPath('/telegram/favorites',site),mini)
  assert.equal(travelPath('/en/telegram/tours/a','/account/radar'),'/en/telegram/radar')
})
test('only allowlisted routes are mapped; never rewrite privileged or malformed routes', () => {
  for (const target of ['/admin','/auth/login','/booking/a','/payment/mock/a','//evil.example','https://example.test','/tours/../admin','/tours/%2e%2e','/tours/%2fadmin','/tours/%bad']) {
    assert.equal(travelPath('/telegram', target),target)
  }
  assert.equal(miniRoot('/en/telegram-other'),null)
})
test('native back returns to last catalog or search, never leaves the mini app', () => {
  assert.equal(miniBackPath('/telegram/tours/a',true),'/telegram/tours')
  assert.equal(miniBackPath('/telegram/tours/a',false),'/telegram/search')
  assert.equal(miniBackPath('/telegram/tours',true),'/telegram/search')
  assert.equal(miniBackPath('/en/telegram/radar',true),'/en/telegram')
  assert.equal(miniSection('/telegram/'),'home')
  assert.equal(miniSection('/telegram/tours/a'),'search')
  assert.equal(miniSection('/telegram/compare'),'compare')
  assert.equal(miniSection('/telegram/favorites'),'favorites')
  assert.equal(miniSection('/telegram/admin'),null)
})
test('SDK optional fields, old clients and SSR are safe', async () => {
  assert.equal(safeInset(undefined, -4, Number.NaN, 999),0)
  assert.equal(safeInset(12, 31, 0),31)
  assert.equal(webApp(),undefined)
  assert.equal(await loadTelegramSdk(),undefined)
  assert.doesNotThrow(selectionFeedback)
})

test('production preview never bypasses the verified matching account gate', () => {
  const guest = {dev:false,preview:true,busy:false,inside:false,linked:false}
  assert.equal(canRenderMini(guest),false)
  assert.equal(canRenderMini({...guest,dev:true}),true)
  assert.equal(canRenderMini({...guest,dev:true,busy:true}),false)
  const verified = {...guest,inside:true,linked:true,verifiedUserId:'usr_a',activeUserId:'usr_a'}
  assert.equal(canRenderMini(verified),true)
  assert.equal(canRenderMini({...verified,activeUserId:'usr_b'}),false)
  assert.equal(canRenderMini({...verified,activeUserId:null}),false)
  assert.equal(canRenderMini({...verified,inside:false}),false)
})

import { shortlist } from '../features/telegram/model/shortlist.ts'

test('shortlist skips expired and hotel-only offers and deduplicates hotels',()=>{
  const base={hotel:'A',provider:'sletat',price:100,currency:'RUB',rating:4,departureDate:'2030-04-02'}
  const picks=shortlist([base,{...base,hotel:'B',price:80},{...base,hotel:'C',rating:5},
    {...base,hotel:'D',inventory:'hotel',price:1},{...base,hotel:'E',departureDate:'2029-01-01',price:2},
    {...base,hotel:' a ',rating:5}],'2030-04-01')
  assert.deepEqual(picks.map(x=>x.tour.hotel),['A','B','C'])
  assert.match(picks[1].reason,/Дешевле/)
  const mixed=shortlist([base,{...base,hotel:'B',price:1,currency:'EUR'}],'2030-04-01')
  assert.ok(!mixed.some(x=>x.reason.includes('Дешевле')))
  assert.deepEqual(shortlist([],'2030-04-01'),[])
})

test('deal and radar return routes retain filters and never use an external return URL',()=>{
  assert.equal(travelPath('/en/telegram','/hot'),'/en/telegram/hot')
  assert.equal(miniSection('/telegram/hot'),'hot')
  assert.equal(miniBackPath('/telegram/tours/a',true,{feed:'mine'}),'/telegram/hot?filter=mine')
  assert.equal(miniBackPath('/telegram/tours/a',true,{feed:'//bad.test'}),'/telegram/hot?filter=all')
  assert.equal(miniBackPath('/ru/telegram/tours/a',false,{radar:'abc'}),'/ru/telegram/radar')
})
