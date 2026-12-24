import { redis } from '../../infrastructure/redis/client'

interface Bucket { count: number; resetAt: number }
const buckets = new Map<string, Bucket>()
const MAX_LOCAL_BUCKETS = 10_000
let lastSweep = 0
// INCR and expiry must be indivisible. Repair keys left without TTL by old code.
const REDIS_LIMIT = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`
export async function consumeRateLimit(key: string, limit: number, windowMs: number) {
  if (redis) {
    const result = await redis.eval(REDIS_LIMIT, 1, `${process.env.REDIS_KEY_PREFIX || 'trove:'}rate:${key}`, windowMs)
    const [count, ttl] = result as [number, number]
    return { allowed: count <= limit, retryAfter: Math.max(1, Math.ceil(ttl / 1000)) }
  }
  const now = Date.now()
  if (now - lastSweep > 60_000 || buckets.size >= MAX_LOCAL_BUCKETS) {
    for (const [id, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(id)
    lastSweep = now
  }
  const current = buckets.get(key)
  if (!current || current.resetAt <= now) {
    if (!current && buckets.size >= MAX_LOCAL_BUCKETS) return { allowed: false, retryAfter: Math.ceil(windowMs / 1000) }
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfter: 0 }
  }
  if (current.count >= limit) return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) }
  current.count += 1
  return { allowed: true, retryAfter: 0 }
}
