import test from 'node:test'
import { monitor } from './monitor.mjs'
import assert from 'node:assert/strict'
import { parseEnv } from 'node:util'
import { readFileSync } from 'node:fs'
import { checkRelease } from '../../backend/scripts/check-release.mjs'

function example(name) {
  return parseEnv(readFileSync(new URL(name+'.env.example', import.meta.url),'utf8'))
}
const fixture = { TROVE_RELEASE:'a'.repeat(40), POSTGRES_PASSWORD:'x'.repeat(32),
  REDIS_PASSWORD:'y'.repeat(32), OPS_METRICS_TOKEN:'z'.repeat(32) }
test('examples require real inputs and independent credentials', () => {
  for (const name of ['staging','production']) {
    const template = example(name)
    assert.throws(() => checkRelease(template))
    const config = {...template,...fixture}
    checkRelease(config)
    for (const bad of [{TROVE_ENV:'test'},{POSTGRES_PASSWORD:fixture.REDIS_PASSWORD},
      {TROVE_RELEASE:'latest'},{REDIS_PASSWORD:'short'},{TROVE_DOMAIN:'invalid host'},
      {TROVE_ALLOWED_CIDRS:'300.1.1.1/32'},{TROVE_ALLOWED_CIDRS:''}]) {
      assert.throws(() => checkRelease({...config,...bad}))
    }
  }
})
test('staging only accepts specific client IPs and forbids live delivery', () => {
  const stage = {...example('staging'),...fixture}
  checkRelease({...stage,TROVE_ALLOWED_CIDRS:'192.0.2.3/32,2001:db8::1/128'})
  for (const bad of [{TROVE_DOMAIN:'trove-travel.ru'},{TROVE_ALLOWED_CIDRS:'0.0.0.0/0'},
    {TROVE_ALLOWED_CIDRS:'::/0'},{TELEGRAM_ENABLED:'true'},{SMART_EMAIL_ENABLED:'true'},
    {TROVE_MAIL_MODE:'resend'},{RADAR_WORKER_ENABLED:'true'}]) {
    assert.throws(() => checkRelease({...stage,...bad}))
  }
  checkRelease({...example('production'),...fixture,TROVE_ALLOWED_CIDRS:'0.0.0.0/0,::/0'})
})

test('monitor fails on misleading success pages and dependency failures', async () => {
  const origin='https://trove-travel.ru'
  const probe = (patch={}) => monitor(origin, async (url,options) => {
    assert.equal(options.redirect,'error')
    assert.equal(new URL(url).origin,origin)
    const path=new URL(url).pathname
    return patch[path] ?? {
      '/': new Response('<title>Trove</title>',{headers:{'Content-Type':'text/html'}}),
      '/api/ready': Response.json({status:'ready', database:{migrationsReady:true},redis:{ok:true}}),
      '/api/health': Response.json({service:'trove-api',payment:{newRealCheckout:false}}),
    }[path]
  })
  assert.equal((await probe()).length,3)
  await assert.rejects(monitor('http://localhost',()=>assert.fail()))
  await assert.rejects(probe({'/':new Response('maintenance',{headers:{'Content-Type':'text/html'}})}))
  await assert.rejects(probe({'/api/ready':Response.json({status:'ready',database:{migrationsReady:true},redis:{ok:false}})}))
  await assert.rejects(probe({'/api/health':new Response(null,{status:503})}))
})
