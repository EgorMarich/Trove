import { randomUUID } from 'node:crypto'
import { redis } from '../../infrastructure/redis/client'
import { COMPARISON_TTL_SECONDS, type ComparisonOffer, type ComparisonShare } from './model'

const key = (id: string) => 'trove:comparison:v1:' + id

export function comparisonsAvailable() {
  return Boolean(redis)
}

export async function createComparisonShare(items: ComparisonOffer[]): Promise<ComparisonShare> {
  if (!redis) throw new Error('COMPARISON_STORAGE_UNAVAILABLE')
  const now = Date.now()
  const share: ComparisonShare = {
    id: randomUUID(), items,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + COMPARISON_TTL_SECONDS * 1000).toISOString(),
  }
  await redis.set(key(share.id), JSON.stringify(share), 'EX', COMPARISON_TTL_SECONDS)
  return share
}

export async function getComparisonShare(id: string): Promise<ComparisonShare | null> {
  if (!redis) throw new Error('COMPARISON_STORAGE_UNAVAILABLE')
  const value = await redis.get(key(id))
  if (!value) return null
  const share = JSON.parse(value) as ComparisonShare
  return Date.parse(share.expiresAt) > Date.now() ? share : null
}
