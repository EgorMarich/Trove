import assert from 'node:assert/strict'
const base = new URL(process.argv[2] || 'http://localhost:3001')
if (!['localhost','127.0.0.1','[::1]'].includes(base.hostname)) throw new Error('Beta QA is restricted to a local disposable stack.')
const jar = new Map()
async function request(path, method='GET', payload, additional={}) {
  const headers=new Headers(additional)
  if(jar.size)headers.set('cookie',[...jar].map(([k,v])=>k+'='+v).join('; '))
  if(method!=='GET'&&!headers.has('X-CSRF-Token')&&jar.has('trove_csrf'))headers.set('X-CSRF-Token',jar.get('trove_csrf'))
  if(payload!==undefined)headers.set('content-type','application/json')
  const response=await fetch(new URL(path,base),{method,headers,body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(15000)})
  for(const line of response.headers.getSetCookie()){
    const pair=line.split(';',1)[0];const i=pair.indexOf('=');if(i>0)jar.set(pair.slice(0,i),pair.slice(i+1))
  }
  const body=await response.json().catch(()=>null)
  return {status:response.status,body,headers:response.headers}
}
const checks=[]
async function check(name,fn){await fn();checks.push(name);console.log('PASS '+name)}
await check('migrated database + Redis',async()=>{const r=await request('/api/ready');assert.equal(r.status,200);assert.equal(r.body.database.migrationsReady,true);assert.equal(r.body.redis.ok,true)})
await check('affiliate-only payment policy',async()=>{const r=await request('/api/health');assert.equal(r.body.payment.provider,null);assert.equal(r.body.payment.newRealCheckout,false);assert.equal(r.headers.get('x-frame-options'),'DENY')})
await check('public API and no private admin access',async()=>{assert.equal((await request('/api/providers/health')).status,200);assert.equal((await request('/api/commerce/partners')).status,200);assert.equal((await request('/api/admin/commerce')).status,401)})
await check('invalid referral input',async()=>{assert.equal((await request('/api/commerce/clicks','POST',{partnerId:'untrusted',offerId:'missing'})).status,400)})
await check('registration, CSRF and blocked native booking',async()=>{
  const email='beta-'+Date.now()+'@example.invalid', password='LocalTest-2027!'
  const registration=await request('/api/auth/register','POST',{firstName:'Local QA',email,password})
  assert.equal(registration.status,201,'Run only on an isolated beta stack; production registration is closed.')
  assert.equal(registration.body.verificationCode,undefined)
  assert.equal((await request('/api/auth/verify','POST',{code:registration.body.demoOnlyVerificationCode,type:registration.body.verificationType})).status,200)
  assert.equal((await request('/api/auth/login','POST',{identifier:email,password})).status,200)
  const data={providerId:'sletat',offerId:'missing',passengers:[{firstName:'Test',lastName:'User'}],contact:{email},consent:{termsAccepted:true,termsVersion:'test',privacyVersion:'test'}}
  assert.equal((await request('/api/bookings/preview','POST',data,{'Idempotency-Key':'csrf-'+Date.now(),'X-CSRF-Token':'wrong'})).status,403)
  const preview=await request('/api/bookings/preview','POST',data,{'Idempotency-Key':'blocked-'+Date.now()})
  assert.equal(preview.status,409)
  assert.equal(preview.body.error,'NATIVE_CHECKOUT_DISABLED')
})
console.log(JSON.stringify({ok:true,checks,total:checks.length},null,2))
