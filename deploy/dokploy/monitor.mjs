import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

// Only public endpoints. Never follow a redirect or print response bodies.
export async function monitor(site, request=fetch) {
  assert.equal(site, 'https://trove-travel.ru', 'monitor only the configured production site')
  return Promise.all(['/','/api/ready','/api/health'].map(async path => {
    const start = Date.now()
    const response = await request(site+path, {redirect:'error',signal:AbortSignal.timeout(10000)})
    assert.equal(response.status,200,path)
    if (path==='/') {
      assert.ok(response.headers.get('content-type')?.includes('text/html'),'expected HTML')
      assert.ok(/trove/i.test(await response.text()),'missing site identity')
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
    return {path,ms:Date.now()-start}
  }))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.table(await monitor(process.env.TROVE_MONITOR_ORIGIN))
}
