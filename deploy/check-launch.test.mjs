import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { checkLaunch } from './check-launch.mjs'

const origin='https://trove.example.test'
const item={id:'sletat-1-2',provider:'Sletat',inventory:'package',priceCurrencyConfirmed:true,currency:'RUB',
  destination:'Турция',departure:'Москва',departureDate:'2027-02-01',duration:7,
  adults:2,children:0,fullPrice:125000,hotel:'Fixture',priceUpdatedAt:new Date().toISOString()}
const base={
  '/api/ready':{status:'ready',database:{ok:true,migrationsReady:true},redis:{ok:true}},
  '/api/health':{service:'trove-api',payment:{newRealCheckout:false,provider:null}},
  '/api/providers':{items:[{id:'sletat',enabled:true,capabilities:{search:true}}]},
  '/api/commerce/partners':{items:[{id:'travelata'}]},
  '/api/commerce/inquiries/config':{enabled:false},
  '/api/tours':{providerStatus:[{id:'sletat',ok:true}],items:[item]},
  '/api/tours/sletat-1-2':{item,provider:{id:'sletat',commerce:{mode:'partner-search',nativeCheckout:false}}},
}
function probe(patch={},destination='Турция') {
  return checkLaunch(origin,destination,async (url,options)=>{
    assert.equal(url.origin,origin)
    assert.equal(options.redirect,'error')
    assert.ok(url.pathname in base)
    assert.equal(options.method,undefined)
    if(url.pathname==='/api/tours') {
      assert.equal(url.searchParams.get('destination'),destination)
      assert.equal(url.searchParams.get('guests'),'2')
    }
    return Response.json(patch[url.pathname] ?? base[url.pathname])
  })
}
test('HTTP 200 alone does not establish launch readiness',async()=>{
  for (const [path,code] of [['/api/ready','INFRASTRUCTURE_NOT_READY'],['/api/providers','SLETAT_DISABLED'],
    ['/api/health','CHECK_PAYMENT_MODE'],['/api/commerce/partners','NO_PARTNER_SEARCH'],
    ['/api/commerce/inquiries/config','UNSTAFFED_INQUIRIES_ENABLED'],['/api/tours','SLETAT_INCOMPLETE'],
    ['/api/tours/sletat-1-2','PACKAGE_DETAIL_MISMATCH']])
    await assert.rejects(probe({[path]:{items:[]}}),new RegExp(code))
  await assert.rejects(probe({'/api/tours':{...base['/api/tours'],items:[]}}),/NO_FULL_PACKAGE_QUOTE/)
  for(const patch of [{destination:'Египет'},{departure:'Казань'},{priceUpdatedAt:null},{fullPrice:null},{adults:1}])
    await assert.rejects(probe({'/api/tours':{...base['/api/tours'],items:[{...item,...patch}]}}),/NO_FULL_PACKAGE_QUOTE/)
  await assert.rejects(probe({'/api/tours/sletat-1-2':{...base['/api/tours/sletat-1-2'],item:{...item,fullPrice:999}}}),/PACKAGE_DETAIL_MISMATCH/)
  await assert.rejects(probe({'/api/tours':{...base['/api/tours'],providerStatus:[{id:'sletat',ok:true,partial:true}]}}),/SLETAT_INCOMPLETE/)
  await assert.rejects(checkLaunch('http://localhost','',()=>assert.fail()),/INVALID_SITE_ORIGIN/)
  assert.match(await probe({'/api/tours':{}},''),/No live search/)
  assert.match(await probe(),/Live search/)
})
test('optional flags cannot silently enable incomplete delivery or partner settings',()=>{
  const env={TROVE_DOMAIN:'trove.example.test',TROVE_ORIGIN:origin,NUXT_PUBLIC_SITE_URL:origin,
    POSTGRES_DB:'test',POSTGRES_USER:'fixture',POSTGRES_PASSWORD:'fixture_db',REDIS_PASSWORD:'fixture_redis',
    OPS_METRICS_TOKEN:'ci_fixture_metrics_token_123456'}
  const preflight=patch=>spawnSync('sh',['preflight.sh'],{cwd:new URL('.',import.meta.url),env:{...env,...patch},encoding:'utf8'})
  assert.equal(preflight({}).status,0)
  const partner={COMMERCE_AFFILIATE_ENABLED:'true',SLETAT_LOGIN:'fixture',SLETAT_PASSWORD:'fixture'}
  for(const patch of [partner,{...partner,COMMERCE_TRAVELATA_LINK:'https://invalid.test/fake'},
    {TELEGRAM_RADAR_ENABLED:'true'},{SMART_EMAIL_ENABLED:'true'},{RADAR_SLETAT_ENABLED:'true'}])
    assert.equal(preflight(patch).status!==0,true)
  assert.equal(preflight({...partner,COMMERCE_TRAVELATA_LINK:'https://tp.st/FIXTURE'}).status,0)
})
