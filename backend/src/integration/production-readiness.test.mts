import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

// Explicit guard: this test writes fixture users and orders, and must never run
// against a shared production database. CI provisions disposable service containers.
if (process.env.NODE_ENV !== 'test' || process.env.TROVE_DISPOSABLE_TEST_DB !== 'true'
  || !process.env.DATABASE_URL || !process.env.REDIS_URL
  || process.env.PAYMENT_PROVIDER !== 'disabled') throw new Error('DISPOSABLE_TEST_DATABASE_REQUIRED')
process.env.SLETAT_LOGIN = ''
process.env.SLETAT_PASSWORD = ''
process.env.COMMERCE_AFFILIATE_ENABLED = 'false'
process.env.COMMERCE_TRAVELATA_LINK = 'https://tp.st/TEST_ONLY'
process.env.COMMERCE_LEVEL_TRAVEL_LINK = 'https://tp.st/TEST_ONLY_B'
const { default: app } = await import('../index')
const { query, closeDatabase } = await import('../infrastructure/database/client')
const { closeRedis, redis } = await import('../infrastructure/redis/client')
const { providerById } = await import('../modules/providers')
const { bookingStore } = await import('../modules/bookings/store')
const { consumeRateLimit } = await import('../modules/security/rate-limit')
const { purgeConversionJourneys } = await import('../modules/analytics/conversion-service')
const suffix = randomUUID().slice(0, 12)
const userIds: string[] = []
const clickIds: string[] = []

function client() {
  const jar = new Map<string, string>()
  return async (path: string, method='GET', body?: unknown, extraHeaders: Record<string,string>={}) => {
    const headers = new Headers(extraHeaders)
    if(jar.size) headers.set('cookie', [...jar].map(([key,value])=>key+'='+value).join('; '))
    if(method!=='GET' && !headers.has('X-CSRF-Token') && jar.has('trove_csrf')) headers.set('X-CSRF-Token',jar.get('trove_csrf')!)
    if(body!==undefined) headers.set('content-type','application/json')
    const response = await app.request(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)})
    for(const line of response.headers.getSetCookie()){
      const pair=line.split(';',1)[0];const index=pair.indexOf('=')
      if(index>0)jar.set(pair.slice(0,index),pair.slice(index+1))
    }
    return {status:response.status, body:await response.json().catch(()=>null) as any}
  }
}
test('affiliate launch: real DB, Redis, API permissions and checkout boundary',async()=>{
  const provider=providerById('sletat')!
  const originalGetOffer=provider.getOffer.bind(provider)
  const offerId='sletat-fixture-'+suffix
  // Simulate one cached observed package, without querying Sletat or following links.
  provider.getOffer=async (id)=>id===offerId ? ({id,inventory:'package',price:123456,title:'Fixture'} as Awaited<ReturnType<typeof provider.getOffer>>) : null
  try {
    const guest=client()
    assert.equal((await guest('/api/ready')).status,200)
    // CI only, isolated database. Simulate an incomplete migration ledger without changing application data.
    for (const migration of ['024_telegram_radar_queue.sql','031_offer_prices.sql']) {
      const temp='qa_'+suffix+'_'+migration
      const changed=await query('UPDATE schema_migrations SET version=$1 WHERE version=$2',[temp,migration])
      assert.equal(changed.rowCount,1)
      try {
        const response=await guest('/api/ready')
        assert.equal(response.status,503)
        assert.equal(response.body.database.migrationsReady,false)
      } finally {
        await query('UPDATE schema_migrations SET version=$1 WHERE version=$2',[migration,temp])
      }
    }
    assert.equal((await guest('/api/ready')).status,200)
    // In-process requests have no remote address. Seed the shared quota without calling providers.
    const countries=await guest('/api/countries')
    assert.equal(countries.status,503)
    assert.deepEqual(countries.body,{error:'COUNTRIES_UNAVAILABLE'})
    const firstPage=await guest('/api/tours')
    assert.equal(firstPage.status,200)
    assert.equal(firstPage.body.requestedProviders,0)
    const bucket=(process.env.REDIS_KEY_PREFIX || 'trove:')+'rate:unknown:package-search'
    await redis!.set(bucket,'30','EX',60)
    try {
      for (const path of ['/api/tours','/api/personalization/recommendations']) {
        const limited=await guest(path)
        assert.equal(limited.status,429)
        assert.equal(limited.body.error,'RATE_LIMITED')
        assert.ok(limited.body.retryAfter>0)
      }
      const next=await guest('/api/tours?page=2&searchId='+firstPage.body.searchId)
      assert.equal(next.status,200)
      assert.equal(next.body.page,2)
      assert.equal(next.body.searchId,firstPage.body.searchId)
      const expired=await guest('/api/tours?searchId='+randomUUID())
      assert.equal(expired.status,409)
      assert.equal(expired.body.code,'SEARCH_EXPIRED')
    } finally {
      await redis!.del(bucket)
    }
    const health=await guest('/api/health')
    assert.equal(health.body.payment.provider,null)
    assert.equal(health.body.payment.newRealCheckout,false)
    assert.deepEqual((await guest('/api/commerce/partners')).body,{items:[]})
    const inbox='/api/admin/commerce/inquiries'
    const send=(extra={})=>guest('/api/commerce/inquiries','POST',{
      name:'QA',channel:'phone',contact:'8 (999) 123-45-67',offerId,consent:'selection-v1',price:1,...extra})
    assert.equal((await guest(inbox)).status,401)
    assert.equal((await send()).status,503)
    process.env.TOUR_INQUIRIES_ENABLED='true'
    assert.equal((await send({consent:false})).status,400)
    assert.equal((await send({contact:'bad'})).status,400)
    assert.equal((await send({offerId:'expired'})).status,409)
    const [first,retry]=await Promise.all([send(),send({contact:'+79991234567'})])
    assert.equal(first.status,201)
    assert.deepEqual(Object.keys(first.body),['id'])
    assert.deepEqual(first.body,retry.body)
    process.env.TOUR_INQUIRIES_ENABLED='false'
    assert.equal((await guest('/api/admin/commerce')).status,401)
    assert.equal((await guest('/api/admin/conversion')).status,401)
    const conversion={id:randomUUID(),source:'telegram',medium:'social',campaign:'qa-'+suffix}
    const event=(event:string,payload:Record<string,unknown>={},journey=conversion)=>guest('/api/events','POST',{event,payload,conversion:journey})
    assert.equal((await event('conversion_visit')).status,202)
    assert.equal((await event('catalog_search_started')).status,202)
    assert.equal((await event('catalog_search_started')).status,202)
    assert.equal((await event('offer_viewed',{offerId})).status,202)
    assert.equal((await event('comparison_opened',{count:1})).status,202)
    assert.equal((await query('SELECT compared FROM conversion_journeys WHERE id=$1',[conversion.id])).rows[0].compared,false)
    assert.equal((await event('comparison_opened',{count:2})).status,202)
    assert.equal((await event('partner_clicked')).status,400)
    assert.equal((await event('conversion_visit',{}, {...conversion,id:'invalid'})).status,400)
    assert.equal((await guest('/api/events','POST',{event:'conversion_visit',conversion},{origin:'https://invalid.example'})).status,403)
    // A later inconsistent tag cannot rewrite the original journey's campaign.
    await event('conversion_visit',{}, {...conversion,source:'vk'})
    const direct={id:randomUUID(),source:'direct',medium:'social',campaign:'qa-direct-'+suffix}
    assert.equal((await event('offer_viewed',{offerId},direct)).status,202)
    const old={...conversion,id:randomUUID()}
    await event('conversion_visit',{},old)
    await query("UPDATE conversion_journeys SET updated_at=now()-interval '31 minutes' WHERE id=$1",[old.id])
    await event('catalog_search_started',{},old)
    assert.equal((await query('SELECT searched FROM conversion_journeys WHERE id=$1',[old.id])).rows[0].searched,false)
    await query("UPDATE conversion_journeys SET updated_at=now()-interval '121 days' WHERE id=$1",[old.id])
    await purgeConversionJourneys()
    assert.equal((await query('SELECT id FROM conversion_journeys WHERE id=$1',[old.id])).rowCount,0)
    assert.equal((await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId,conversion})).status,503)
    assert.equal((await query('SELECT referred FROM conversion_journeys WHERE id=$1',[conversion.id])).rows[0].referred,false)
    process.env.COMMERCE_AFFILIATE_ENABLED='true'
    assert.equal((await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId:'missing'})).status,409)
    const partnerList=await guest('/api/commerce/partners')
    assert.deepEqual(partnerList.body.items.map((item:any)=>item.id),['travelata','level-travel'])
    const click=await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId,attribution:{source:'telegram',campaign:'fixture'},conversion})
    assert.equal(click.status,201)
    clickIds.push(click.body.clickId)
    assert.equal(new URL(click.body.url).searchParams.get('sub_id'),click.body.clickId)
    const row=await query('SELECT source,campaign,offer_id FROM commerce_clicks WHERE id=$1',[click.body.clickId])
    assert.deepEqual(row.rows,[{source:'telegram',campaign:'fixture',offer_id:offerId}])
    const journeyRow=await query('SELECT searched,viewed,compared,referred,viewed_after_search,compared_after_search_view,referred_after_search_view,referred_after_comparison,source,campaign FROM conversion_journeys WHERE id=$1',[conversion.id])
    assert.deepEqual(journeyRow.rows,[{ searched:true,viewed:true,compared:true,referred:true,viewed_after_search:true,compared_after_search_view:true,referred_after_search_view:true,referred_after_comparison:true,source:'telegram',campaign:'qa-'+suffix }])
    assert.equal((await query('SELECT journey_id FROM conversion_journey_clicks WHERE click_id=$1',[click.body.clickId])).rows[0].journey_id,conversion.id)
    const directClick=await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId,conversion:direct})
    assert.equal(directClick.status,201)
    const directRow=await query('SELECT referred,referred_after_search_view FROM conversion_journeys WHERE id=$1',[direct.id])
    assert.deepEqual(directRow.rows,[{referred:true,referred_after_search_view:false}])
    // No external destination is visited.
    const account=client()
    const email='qa-'+suffix+'@example.invalid', password='FixturePass-2027!'
    const registered=await account('/api/auth/register','POST',{firstName:'QA',email,password})
    assert.equal(registered.status,201)
    assert.equal(registered.body.verificationCode,undefined)
    userIds.push(registered.body.user.id)
    assert.equal((await account('/api/auth/verify','POST',{code:registered.body.demoOnlyVerificationCode,type:registered.body.verificationType})).status,200)
    assert.equal((await account('/api/auth/login','POST',{identifier:email,password})).status,200)
    // No provider traffic: real worker persistence, with a deterministic search adapter.
    const { refreshPackages }=await import('../modules/radar/package-refresh')
    const { createWatch }=await import('../modules/radar/repository')
    const { sletatCandidate }=await import('../modules/radar/model')
    const departureDate=new Date(Date.now()+14*86400000).toISOString().slice(0,10)
    const pkg={id:'sletat-22-33',providerOfferId:'22:33',hotelId:'456',hotel:'Test',destination:'Турция',
      departure:'Москва',city:'Анталья',departureDate,duration:7,adults:2,children:0,price:100000,
      currency:'RUB',priceCurrencyConfirmed:true,room:'Standard',meal:'AI',images:[],
      priceUpdatedAt:new Date(Date.now()-7*3600000).toISOString()}
    const otherRoom={...pkg,room:'Deluxe'}
    const saved=await createWatch(userIds[0],sletatCandidate(pkg as any)!,5)
    const second=await createWatch(userIds[0],sletatCandidate(otherRoom as any)!,5)
    const ids=[saved.item.id,second.item.id]
    let calls=0
    const cheap={...pkg,price:90000,priceUpdatedAt:new Date().toISOString()}
    const fake={enabled:true,radarSearch:async (params:any,nights:number,hotelId?:string)=>{
      calls++
      assert.equal(params.dateFrom,departureDate)
      assert.equal(params.dateTo,departureDate)
      assert.equal(params.guests,2)
      assert.equal(hotelId,'456')
      assert.equal(nights,7)
      return {page:1,items:[cheap as any],requestId:11,hasMore:false,partial:false}
    }}
    const unlock=async()=>{
      await query('UPDATE radar_sletat_gate SET available_at=now()')
      await query('UPDATE radar_watches SET next_check_at=now() WHERE id=ANY($1::text[])',[ids])
    }
    const read=async(id:string)=>(await query('SELECT refresh_result,last_price FROM radar_watches WHERE id=$1',[id])).rows[0]
    await refreshPackages({...fake,enabled:false})
    assert.equal(calls,0)
    await refreshPackages({...fake,radarSearch:async(...args)=>({...await fake.radarSearch(...args),partial:true})})
    assert.equal((await read(ids[0])).refresh_result,'partial')
    await unlock()
    await refreshPackages({...fake,radarSearch:async()=>{throw new Error('test timeout')}})
    assert.equal((await read(ids[0])).refresh_result,'error')
    assert.equal(Number((await read(ids[0])).last_price),100000)
    await unlock()
    const attempts=await Promise.all([refreshPackages(fake),refreshPackages(fake)])
    assert.equal(attempts.filter(Boolean).length,1)
    assert.equal(calls,2)
    assert.equal(Number((await read(ids[0])).last_price),90000)
    assert.equal((await read(ids[1])).refresh_result,'missing')
    assert.equal(Number((await read(ids[1])).last_price),100000)
    assert.equal((await query('SELECT * FROM radar_price_points WHERE watch_id=$1 AND alert_from IS NOT NULL',[ids[0]])).rowCount,1)
    assert.equal(await refreshPackages(fake),undefined)
    // History is public only through the exact active provider quote.
    const {recordObserved}=await import('../modules/radar/repository')
    const {offerPrices}=await import('../modules/radar/offer-prices')
    const fingerprint=sletatCandidate(pkg as any)!.fingerprint
    assert.equal(Number((await query('SELECT last_amount FROM offer_prices WHERE fingerprint=$1',[fingerprint])).rows[0].last_amount),90000)
    const distinct={...pkg,id:'sletat-22-55',providerOfferId:'22:55',inventory:'package'}
    const instant=Date.now()-400000
    const sample=(amount:number,offset:number)=>sletatCandidate({...distinct,price:amount,priceUpdatedAt:new Date(instant+offset).toISOString()} as any)!
    await recordObserved([sample(90000,1)])
    await recordObserved([sample(90000,4)])
    await recordObserved([sample(111000,3)])
    await recordObserved([sample(91000,5),sample(82000,5)])
    await recordObserved([sample(89000,6)])
    await recordObserved([{...sample(40000,7),fingerprint:'another-room'}])
    const offerNow={...distinct,price:85000,priceUpdatedAt:new Date(instant+8).toISOString()}
    const prevGet=provider.getOffer
    provider.getOffer=async id=>id===distinct.id ? offerNow as any : prevGet(id)
    const path='/api/tours/'+distinct.id+'/history?seenAt='
    assert.deepEqual((await guest(path+'wrong')).body.points,[])
    const series=(await guest(path+encodeURIComponent(offerNow.priceUpdatedAt))).body
    assert.deepEqual(series.points.map((p:any)=>p.amount),[90000,89000,85000])
    assert.deepEqual(Object.keys(series.points[0]).sort(),['amount','observedAt'])
    assert.deepEqual((await offerPrices(sample(90000,4))).points.map(p=>p.amount),[90000])
    for(let i=10;i<112;i++) await recordObserved([sample(90000+i,i)])
    const historyCap=await offerPrices(sample(90111,112))
    assert.equal(historyCap.points.length,100)
    assert.equal(historyCap.points[0].amount,90012)
    provider.getOffer=prevGet
    const { refreshSmart }=await import('../modules/radar/smart')
    const smart='/api/me/smart-searches'
    const conditions={countries:['Турция','Египет'],departure:'Москва',from:departureDate,to:departureDate,
      min:7,max:12,adults:2,budget:110000,stars:4,allInclusive:true}
    assert.equal((await guest(smart)).status,401)
    assert.equal((await account(smart,'POST',{...conditions,min:13})).status,400)
    const sub=await account(smart,'POST',conditions)
    assert.equal(sub.status,201)
    const repeated=await account(smart,'POST',{...conditions,countries:['Египет','Турция']})
    assert.equal(repeated.body.id,sub.body.id)
    const {buildFeed}=await import('../modules/radar/deals')
    const forMe={...cheap,provider:'Sletat',inventory:'package',tags:['5*'],fullPrice:95000} as any
    assert.deepEqual(await buildFeed([forMe]),[])
    assert.equal((await buildFeed([forMe],userIds[0]))[0].reason,'search')
    assert.deepEqual(await buildFeed([{...forMe,fullPrice:120000}],userIds[0]),[])
    const {saveOfferPrices}=await import('../modules/radar/offer-prices')
    await saveOfferPrices([{...sletatCandidate(forMe)!,amount:100000,observedAt:new Date(Date.now()-86400000).toISOString()}])
    const [discount]=await buildFeed([forMe])
    assert.equal(discount.drop,5)
    assert.equal(discount.reason,null)
    const smartProvider={smartSearch:async (params:any,min:number,max:number)=>{
      assert.equal(min,7)
      assert.equal(max,12)
      return {page:1,items:[{...cheap,inventory:'package',destination:params.destination,tags:['5*'],fullPrice:95000} as any],
        requestId:1,hasMore:false,partial:false}
    }}
    assert.equal(await refreshSmart(smartProvider),undefined)
    for (let round=0;round<2;round++) {
      await unlock()
      assert.equal((await refreshSmart(smartProvider))?.matches,1)
    }
    const mine=(await account(smart)).body.items[0]
    assert.equal(mine.hits.length,2)
    assert.equal(mine.hits.find((h:any)=>h.offer.country==='Турция').offer.drop,5)
    assert.equal((await account('/api/me/radar')).body.smartUnread,2)
    assert.equal((await guest(smart+'/'+mine.id,'DELETE')).status,401)
    assert.equal((await account(smart+'/'+mine.id,'POST')).status,200)
    await query("UPDATE smart_jobs SET due_at=now()")
    await unlock()
    await refreshSmart(smartProvider)
    assert.equal((await account('/api/me/radar')).body.smartUnread,0)
    assert.equal((await account(smart+'/'+mine.id,'DELETE')).status,200)
    assert.deepEqual((await account(smart)).body.items,[])
    assert.equal((await account('/api/admin/commerce')).status,401)
    const bookingBody={offerId,providerId:'sletat',passengers:[{firstName:'QA',lastName:'Tester'}],contact:{email},consent:{termsAccepted:true,termsVersion:'test',privacyVersion:'test'}}
    assert.equal((await account('/api/bookings/preview','POST',bookingBody,{'Idempotency-Key':'preview-'+suffix,'X-CSRF-Token':'wrong'})).status,403)
    const preview=await account('/api/bookings/preview','POST',bookingBody,{'Idempotency-Key':'preview-'+suffix})
    assert.equal(preview.status,409)
    assert.equal(preview.body.error,'NATIVE_CHECKOUT_DISABLED')
    assert.equal((await account('/api/bookings','POST',bookingBody,{'Idempotency-Key':'create-'+suffix})).status,409)
    // Simulate a historical unpaid booking, ensuring payment intent creation is blocked too.
    const legacy=await bookingStore.create({userId:userIds[0],offerId,providerId:'sletat',title:'QA',hotel:'QA',destination:'QA',departureDate:'2027-02-01',duration:7,price:100,originalPrice:100,discount:0,currency:'RUB',passengers:bookingBody.passengers,contact:{email},status:'pending_payment',paymentStatus:'pending'})
    const intent=await account('/api/payments/intents','POST',{bookingId:legacy.id})
    assert.equal(intent.status,409)
    assert.equal(intent.body.error,'NATIVE_CHECKOUT_DISABLED')
    // Admin permission, idempotent order reconciliation, mismatched partner rejection.
    await query("UPDATE users SET role='manager' WHERE id=$1",[userIds[0]])
    assert.equal((await account('/api/admin/commerce')).status,403)
    assert.equal((await account('/api/admin/conversion')).status,403)
    assert.equal((await account(inbox)).status,403)
    await query("UPDATE users SET role='admin' WHERE id=$1",[userIds[0]])
    const sale={partnerId:'travelata',clickId:click.body.clickId,orderId:'fixture-'+suffix,status:'confirmed',currency:'RUB',commission:'10.50'}
    assert.equal((await account('/api/admin/commerce/sales','POST',sale)).status,200)
    assert.equal((await account('/api/admin/commerce/sales','POST',sale)).status,200)
    assert.equal((await account('/api/admin/commerce/sales','POST',{...sale,partnerId:'level-travel'})).status,409)
    const queued=(await account(inbox)).body.items.find((i:any)=>i.id===first.body.id)
    assert.equal(queued.snapshot.price,123456)
    const endpoint=inbox+'/'+first.body.id
    const change=(revision:number, extra={})=>account(endpoint,'POST',{
      revision,owner:userIds[0],agency:'Fixture agency',note:'',outcome:null,...extra})
    assert.equal((await change(0,{owner:'missing'})).status,409)
    assert.equal((await change(0,{outcome:'lost',reason:'price'})).status,409)
    assert.equal((await change(0)).status,200)
    assert.equal((await account(inbox+'?mine=1&filter=working')).body.items[0].id,first.body.id)
    const concurrent=await Promise.all([change(1,{note:'Call'}),change(1,{note:'Meeting'})])
    assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409])
    assert.equal((await change(2,{outcome:'lost',reason:'  '})).status,400)
    const deal={outcome:'sold',sale:'120000.50',commission:'7500.25',currency:'RUB'}
    assert.equal((await change(2,{...deal,commission:'120001'})).status,400)
    assert.equal((await change(2,deal)).status,200)
    assert.equal((await change(3,{note:'late'})).status,409)
    assert.equal((await account(inbox)).body.items.some((i:any)=>i.id===first.body.id),false)
    const sold=(await account(inbox+'?filter=sold')).body.items[0]
    assert.equal(sold.commission,deal.commission)
    const history=(await account(endpoint+'/history')).body.items
    assert.deepEqual(history.map((e:any)=>e.revision),[3,2,1])
    assert.equal(history[0].changes.sale,deal.sale)
    assert.equal(history[2].changes.agency,'Fixture agency')
    assert.equal((await guest(endpoint+'/history')).status,401)
    const other=(await query(`INSERT INTO tour_inquiries(offer_id,snapshot,customer_name,channel,contact,note,consent_version)
      VALUES ($1,'{}','QA','telegram','fixture','','test') RETURNING id`,[offerId])).rows[0].id
    const loss={owner:userIds[0],agency:'',note:'',revision:0,outcome:null}
    assert.equal((await account(inbox+'/'+other,'POST',loss)).status,200)
    assert.equal((await account(inbox+'/'+other,'POST',{...loss,revision:1,outcome:'lost',reason:'Dates changed'})).status,200)
    assert.equal((await account(inbox+'?filter=lost')).body.items[0].reason,'Dates changed')
    const report=await account('/api/admin/commerce')
    assert.equal(report.status,200)
    assert.ok(report.body.sales.some((r:any)=>r.partner_id==='travelata'&&r.source==='telegram'&&r.status==='confirmed'))
    assert.equal((await account('/api/admin/conversion?days=365')).status,400)
    const analytics=await account('/api/admin/conversion?days=7')
    assert.equal(analytics.status,200)
    const campaign=analytics.body.channels.find((r:any)=>r.campaign==='qa-'+suffix)
    assert.equal(campaign.sessions,1)
    assert.equal(campaign.searched,1)
    assert.equal(campaign.referred_after_comparison,1)
    assert.ok(analytics.body.sales.some((r:any)=>r.status==='confirmed'&&r.currency==='RUB'&&Number(r.commission)>=10.5))
    assert.ok(analytics.body.coverage.linked_clicks>=2)
    assert.equal((await account('/api/admin/commerce/sales','POST',{...sale,status:'rejected'})).status,200)
    assert.equal((await query('SELECT count(*)::int AS count FROM commerce_sales WHERE order_id=$1',[sale.orderId])).rows[0].count,1)
    const corrected=await account('/api/admin/conversion?days=7')
    assert.equal(corrected.status,200)
    assert.ok(corrected.body.sales.some((r:any)=>r.status==='rejected'&&r.currency==='RUB'))
    await query("UPDATE users SET status='suspended' WHERE id=$1",[userIds[0]])
    assert.equal((await account('/api/admin/commerce')).status,401)
    // Repair a pre-existing rate counter without TTL, verify Redis expiry and rejection.
    const label='fixture:'+suffix, redisKey=(process.env.REDIS_KEY_PREFIX||'trove:')+'rate:'+label
    await redis!.set(redisKey,'1')
    assert.equal((await consumeRateLimit(label,2,60000)).allowed,true)
    assert.ok(await redis!.pttl(redisKey)>0)
    assert.equal((await consumeRateLimit(label,2,60000)).allowed,false)
    await redis!.del(redisKey)
  } finally {
    provider.getOffer=originalGetOffer
    // The entire database is explicitly disposable. Keep fixture rows for
    // debugging failed CI runs instead of deleting potentially linked audit rows.
    await Promise.allSettled([closeDatabase(),closeRedis()])
  }
})
