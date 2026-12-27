import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceFunnel, clientStage, conversionOnlyEvent, emptyFunnel, parseJourney, reportDays } from '../conversion-model.ts'
const id = 'a1234567-1234-4abc-8abc-a12345678901'

test('journey metadata is bounded, anonymous and normalised; invalid identifiers rejected', () => {
  assert.deepEqual(parseJourney({ id, source: 'Telegram', medium: 'Social', campaign: 'Winter_2027', email:'ignored@example.test' }), {
    id, source:'telegram', medium:'social', campaign:'winter_2027',
  })
  assert.deepEqual(parseJourney({ id, source:'https://example.test',medium:'social',campaign:'a' }), {id,source:'direct',medium:null,campaign:null})
  assert.equal(parseJourney({id:'my_account_id'}),null)
  assert.equal(parseJourney({id,source:'A'.repeat(65)})?.source,'direct')
  assert.equal(parseJourney([]),null)
})
test('only actual meaningful client steps are admitted; referrals are server-only', () => {
  assert.equal(clientStage('conversion_visit',{}),'visit')
  assert.equal(clientStage('catalog_search_started',{}),'search')
  assert.equal(clientStage('offer_viewed',{offerId:'sletat-abc'}),'view')
  assert.equal(clientStage('offer_viewed',{offerId:'bad id'}),null)
  assert.equal(clientStage('comparison_opened',{count:1}),null)
  assert.equal(clientStage('comparison_opened',{count:2}),'compare')
  assert.equal(clientStage('comparison_share_opened',{count:3}),'compare')
  assert.equal(clientStage('comparison_opened',{count:4}),null)
  assert.equal(clientStage('partner',{clickId:'fake'}),null)
  assert.equal(clientStage('booking_confirmed',{}),null)
  assert.equal(conversionOnlyEvent('offer_viewed'),false)
})
test('optional comparison never blocks the main funnel; repeat actions deduplicate', () => {
  const searched = advanceFunnel(emptyFunnel(),'search')
  assert.deepEqual(advanceFunnel(searched,'search'),searched)
  const viewed = advanceFunnel(searched,'view')
  const direct = advanceFunnel(viewed,'partner')
  assert.equal(direct.referred_after_search_view,true)
  assert.equal(direct.referred_after_comparison,false)
  const compared = advanceFunnel(viewed,'compare')
  const viaCompare = advanceFunnel(compared,'partner')
  assert.equal(viaCompare.referred_after_search_view,true)
  assert.equal(viaCompare.referred_after_comparison,true)
  assert.deepEqual(advanceFunnel(viaCompare,'partner'),viaCompare)
})
test('direct entry and out-of-order actions never invent previous stages', () => {
  let state = advanceFunnel(emptyFunnel(),'view')
  state = advanceFunnel(state,'partner')
  assert.equal(state.viewed,true)
  assert.equal(state.referred,true)
  assert.equal(state.viewed_after_search,false)
  state = advanceFunnel(state,'search')
  assert.equal(state.viewed_after_search,false)
  assert.equal(state.referred_after_search_view,false)
  state = advanceFunnel(state,'view')
  assert.equal(state.viewed_after_search,true)
  assert.equal(state.referred_after_search_view,false)
})
test('report accepts only fixed periods',()=>{
  assert.equal(reportDays(undefined),30)
  assert.equal(reportDays('7'),7)
  assert.equal(reportDays('90'),90)
  assert.equal(reportDays('10000'),null)
  assert.equal(reportDays('30;DROP TABLE'),null)
})
