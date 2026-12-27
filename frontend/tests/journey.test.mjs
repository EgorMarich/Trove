import test from 'node:test'
import assert from 'node:assert/strict'
import { IDLE_MS, nextJourney, parseCampaign, publicJourneyPath, shouldAttachJourney } from '../shared/analytics/journey.ts'
const firstId = 'a1234567-1234-4abc-8abc-a12345678901'
const nextId = 'b1234567-1234-4abc-9abc-a12345678901'
const telegram = {source:'telegram',medium:'social',campaign:'winter'}
test('a journey persists while active and rotates at the idle boundary',()=>{
  const first = nextJourney(null,telegram,1000,()=>firstId)
  assert.equal(first.id,firstId)
  const active = nextJourney(first,telegram,1000+IDLE_MS-1,()=>nextId)
  assert.equal(active.id,firstId)
  const expired = nextJourney(first,telegram,1000+IDLE_MS,()=>nextId)
  assert.equal(expired.id,nextId)
  assert.equal(nextJourney(first,telegram,999,()=>nextId).id,nextId)
})
test('campaign changes rotate the session instead of overwriting attribution',()=>{
  const first=nextJourney(null,telegram,1000,()=>firstId)
  const next=nextJourney(first,{...telegram,campaign:'summer'},1100,()=>nextId)
  assert.equal(next.id,nextId)
  assert.equal(first.campaign,'winter')
  assert.equal(next.campaign,'summer')
})
test('invalid tags and ids are rejected or safely reset; arbitrary metadata is discarded',()=>{
  assert.deepEqual(parseCampaign({...telegram, source:'Telegram', campaign:'Winter', email:'a@b.test'}),telegram)
  assert.equal(parseCampaign({source:'a@b.test'}),null)
  assert.equal(parseCampaign({source:'x'.repeat(65)}),null)
  assert.equal(nextJourney(null,telegram,1000,()=> 'not-a-uuid'),null)
  assert.equal(nextJourney({id:'bad',...telegram,lastSeen:1000},telegram,1100,()=>nextId).id,nextId)
})
test('attach only to conversion events and actual partner click requests',()=>{
  assert.equal(shouldAttachJourney('/api/events','POST',{event:'offer_viewed'}),true)
  assert.equal(shouldAttachJourney('/api/events','post',{event:'conversion_visit'}),true)
  assert.equal(shouldAttachJourney('/api/commerce/clicks','POST',{partnerId:'travelata'}),true)
  for(const [path,method,body] of [
    ['/api/events','POST',{event:'booking_confirmed'}],['/api/events','GET',{event:'offer_viewed'}],
    ['/api/auth/login','POST',{email:'a'}],['/api/admin/conversion','GET',{}],
    ['/api/commerce/clicks','POST',null],
  ]) assert.equal(shouldAttachJourney(path,method,body),false)
})
test('public visits exclude admin, authentication and account pages',()=>{
  for(const path of ['/','/tours','/tours/abc','/compare','/hot','/guides/egypt']) assert.equal(publicJourneyPath(path),true)
  for(const path of ['/admin','/admin/marketing/analytics','/auth/login','/profile','/tours-other']) assert.equal(publicJourneyPath(path),false)
})
