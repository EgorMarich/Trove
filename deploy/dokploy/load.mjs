// Feed to node on stdin inside the staging backend. No arbitrary hosts or external searches.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'

assert.equal(process.env.TROVE_ENV, 'staging', 'staging only')
assert.ok(process.env.FRONTEND_ORIGIN?.startsWith('https://stage.'), 'check staging origin')
const requests = 100
const concurrency = 4
const routes = ['/api/ready','/api/health','/api/commerce/partners','/api/commerce/inquiries/config']
const durations = []
let failures = 0
const started = performance.now()
async function worker(offset) {
  for (let i=offset; i<requests; i+=concurrency) {
    const start = performance.now()
    const route = routes[i % routes.length]
    try {
      const res = await fetch('http://127.0.0.1:3001'+route, {
        redirect:'error', signal:AbortSignal.timeout(3000),
      })
      const data = await res.json()
      if (res.status!==200 || (route==='/api/ready' && data.status!=='ready')) failures++
    } catch { failures++ }
    durations.push(performance.now()-start)
  }
}
await Promise.all(Array.from({length:concurrency}, (_,i) => worker(i)))
durations.sort((a,b) => a-b)
const p95 = durations[Math.ceil(requests*0.95)-1]
console.log(JSON.stringify({requests, concurrency, failures, p95ms:Math.round(p95),
  requestsPerSecond:Math.round(requests*1000/(performance.now()-started))}))
if (failures || p95>1500) process.exitCode = 1
