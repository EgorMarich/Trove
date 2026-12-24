import test from 'node:test'
import assert from 'node:assert/strict'
import { validateEnvironment } from '../env'
import { registrationResponse, publicContactDeliveryAvailable } from '../../../modules/auth/public-policy'
import { rateLimitIdentity } from '../../../modules/security/client-ip'

const prod = {
  NODE_ENV:'production', DATABASE_URL:'postgres://localhost/db', REDIS_URL:'redis://localhost:6379',
  FRONTEND_ORIGIN:'https://trove.example', OPS_METRICS_TOKEN:'example-test-token-at-least-24', DATABASE_SSL_REQUIRED:'false',
}
test('affiliate-only production starts without payment gateway configuration',()=>{
  assert.deepEqual(validateEnvironment(prod),{production:true,paymentProvider:'disabled'})
  assert.equal(validateEnvironment({...prod,PAYMENT_PROVIDER:'disabled'}).paymentProvider,'disabled')
})
test('production defaults fail closed on mock, unknown gateway, native booking and bad origins',()=>{
  for(const patch of [{PAYMENT_PROVIDER:'mock-payment'}, {PAYMENT_PROVIDER:'typo'}, {BOOKING_NATIVE_BOOKING_ENABLED:'true'},
    {FRONTEND_ORIGIN:'http://trove.example'}, {FRONTEND_ORIGIN:'https://trove.example/path'}, {OPS_METRICS_TOKEN:'short'}, {DATABASE_SSL_REQUIRED:'true'},
    {PAYMENT_PROVIDER:'yookassa'}]) assert.throws(()=>validateEnvironment({...prod,...patch}))
})
test('local defaults keep mock mode; no real payment activated',()=>{
  assert.equal(validateEnvironment({NODE_ENV:'development'}).paymentProvider,'mock-payment')
})
test('verification code is absent in production response and public signup/reset require a delivery channel',()=>{
  const result={ user:{id:'u'}, verificationType:'EMAIL_VERIFICATION', verificationCode:'secret' }
  assert.deepEqual(registrationResponse(result,'production'),{user:{id:'u'},verificationType:'EMAIL_VERIFICATION'})
  assert.equal(registrationResponse(result,'test').demoOnlyVerificationCode,'secret')
  assert.equal(publicContactDeliveryAvailable('production'),false)
  assert.equal(publicContactDeliveryAvailable('beta'),true)
})
test('proxy headers cannot change rate limit identity unless proxy is trusted',()=>{
  assert.equal(rateLimitIdentity('203.0.113.9','127.0.0.1',false),'127.0.0.1')
  assert.equal(rateLimitIdentity('203.0.113.9, 10.0.0.2','10.0.0.1',true),'203.0.113.9')
  assert.equal(rateLimitIdentity('not-an-ip','127.0.0.1',true),'127.0.0.1')
  assert.equal(rateLimitIdentity('spoof',undefined,false),'unknown')
})
