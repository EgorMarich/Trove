import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

// Explicit guard: this test writes fixture users and orders, and must never run
// against a shared production database. CI provisions disposable service containers.
if (process.env.NODE_ENV !== 'test' || process.env.TROVE_DISPOSABLE_TEST_DB !== 'true'
  || !process.env.DATABASE_URL || !process.env.REDIS_URL
  || process.env.PAYMENT_PROVIDER !== 'disabled') throw new Error('DISPOSABLE_TEST_DATABASE_REQUIRED')
process.env.COMMERCE_AFFILIATE_ENABLED = 'false'
process.env.COMMERCE_TRAVELATA_LINK = 'https://tp.st/TEST_ONLY'
process.env.COMMERCE_LEVEL_TRAVEL_LINK = 'https://tp.st/TEST_ONLY_B'
const { default: app } = await import('../index')
const { query, closeDatabase } = await import('../infrastructure/database/client')
const { closeRedis, redis } = await import('../infrastructure/redis/client')
const { providerById } = await import('../modules/providers')
const { bookingStore } = await import('../modules/bookings/store')
const { consumeRateLimit } = await import('../modules/security/rate-limit')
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
  provider.getOffer=async (id)=>id===offerId ? ({id,inventory:'package'} as Awaited<ReturnType<typeof provider.getOffer>>) : null
  try {
    const guest=client()
    assert.equal((await guest('/api/ready')).status,200)
    const health=await guest('/api/health')
    assert.equal(health.body.payment.provider,null)
    assert.equal(health.body.payment.newRealCheckout,false)
    assert.deepEqual((await guest('/api/commerce/partners')).body,{items:[]})
    assert.equal((await guest('/api/admin/commerce')).status,401)
    assert.equal((await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId})).status,503)
    process.env.COMMERCE_AFFILIATE_ENABLED='true'
    assert.equal((await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId:'missing'})).status,409)
    const partnerList=await guest('/api/commerce/partners')
    assert.deepEqual(partnerList.body.items.map((item:any)=>item.id),['travelata','level-travel'])
    const click=await guest('/api/commerce/clicks','POST',{partnerId:'travelata',offerId,attribution:{source:'telegram',campaign:'fixture'}})
    assert.equal(click.status,201)
    clickIds.push(click.body.clickId)
    assert.equal(new URL(click.body.url).searchParams.get('sub_id'),click.body.clickId)
    const row=await query('SELECT source,campaign,offer_id FROM commerce_clicks WHERE id=$1',[click.body.clickId])
    assert.deepEqual(row.rows,[{source:'telegram',campaign:'fixture',offer_id:offerId}])
    // No external destination is visited.
    const account=client()
    const email='qa-'+suffix+'@example.invalid', password='FixturePass-2027!'
    const registered=await account('/api/auth/register','POST',{firstName:'QA',email,password})
    assert.equal(registered.status,201)
    assert.equal(registered.body.verificationCode,undefined)
    userIds.push(registered.body.user.id)
    assert.equal((await account('/api/auth/verify','POST',{code:registered.body.demoOnlyVerificationCode,type:registered.body.verificationType})).status,200)
    assert.equal((await account('/api/auth/login','POST',{identifier:email,password})).status,200)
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
    await query("UPDATE users SET role='admin' WHERE id=$1",[userIds[0]])
    const sale={partnerId:'travelata',clickId:click.body.clickId,orderId:'fixture-'+suffix,status:'confirmed',currency:'RUB',commission:'10.50'}
    assert.equal((await account('/api/admin/commerce/sales','POST',sale)).status,200)
    assert.equal((await account('/api/admin/commerce/sales','POST',sale)).status,200)
    assert.equal((await account('/api/admin/commerce/sales','POST',{...sale,partnerId:'level-travel'})).status,409)
    const report=await account('/api/admin/commerce')
    assert.equal(report.status,200)
    assert.ok(report.body.sales.some((r:any)=>r.partner_id==='travelata'&&r.source==='telegram'&&r.status==='confirmed'))
    assert.equal((await account('/api/admin/commerce/sales','POST',{...sale,status:'rejected'})).status,200)
    assert.equal((await query('SELECT count(*)::int AS count FROM commerce_sales WHERE order_id=$1',[sale.orderId])).rows[0].count,1)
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
