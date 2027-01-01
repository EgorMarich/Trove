// Public endpoints only. No credentials. No redirects to an unrelated page.
import assert from 'node:assert/strict'
const site = process.env.TROVE_MONITOR_ORIGIN
assert.equal(site, 'https://trove-travel.ru', 'monitor only the configured production site')
await Promise.all(['/','/api/ready','/api/health'].map(async path => {
  const start = Date.now()
  const response = await fetch(site+path, {redirect:'error',signal:AbortSignal.timeout(10000)})
  assert.equal(response.status,200,path)
  if (path==='/') {
    assert.match(response.headers.get('content-type')||'',/text\/html/)
    assert.match(await response.text(),/trove/i)
  } else {
    const data = await response.json()
    if (path==='/api/ready') {
      assert.equal(data.status,'ready')
      assert.equal(data.database?.migrationsReady,true)
      assert.equal(data.redis?.ok,true)
    } else {
      assert.equal(data.service,'trove-api')
      assert.equal(data.payment?.newRealCheckout,false)
    }
  }
  console.log(path,Date.now()-start,'ms')
}))
