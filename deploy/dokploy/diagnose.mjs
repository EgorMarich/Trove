// Run inside the backend. Do not copy the metrics token into the CLI or output.
import assert from 'node:assert/strict'
const get = async (path, headers={}) => {
  const res = await fetch('http://127.0.0.1:3001/api/'+path,
    {headers,redirect:'error',signal:AbortSignal.timeout(5000)})
  assert.equal(res.status,200,path)
  return res.json()
}
const ready = await get('ready')
assert.equal(ready.database?.migrationsReady,true)
assert.equal(ready.redis?.ok,true)
const metrics = await get('ops/metrics', {'X-Ops-Token':process.env.OPS_METRICS_TOKEN})
assert.ok(Number.isFinite(metrics.uptimeSeconds))
console.log(JSON.stringify({status:ready.status,uptimeSeconds:metrics.uptimeSeconds,
  counters:Object.keys(metrics.counters).length}))
