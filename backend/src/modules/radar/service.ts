import type { NormalizedTour } from '../../shared/types/tour'
import { databaseEnabled } from '../../infrastructure/database/client'
import { logger } from '../../infrastructure/observability/logger'
import { providerById } from '../providers'
import { BookingComProvider } from '../providers/booking-com/provider'
import { sletatCandidate, validBookingReference, type Candidate, type CheckedPrice } from './model'
import { claimDue, createWatch, finishCheck, recordObserved } from './repository'

export const scheduledChecksEnabled = () => databaseEnabled && process.env.RADAR_WORKER_ENABLED === 'true'

export class RadarOfferError extends Error {}
export async function trackOffer(userId: string, providerId: string, offerId: string, seenAt: string, threshold: number) {
  const provider = providerById(providerId)
  if (!provider) throw new RadarOfferError('RADAR_OFFER_UNSUPPORTED')
  const tour = await provider.getOffer(offerId)
  if (!tour || tour.priceUpdatedAt !== seenAt || Date.now() - Date.parse(seenAt) > 15 * 60_000) throw new RadarOfferError('RADAR_OFFER_CHANGED')
  const candidate = providerId === 'sletat' ? sletatCandidate(tour)
    : provider instanceof BookingComProvider ? provider.getRadarCandidate(offerId, seenAt) : null
  if (!candidate) throw new RadarOfferError('RADAR_OFFER_UNSUPPORTED')
  return createWatch(userId, candidate, threshold)
}

// Search is not delayed by observation persistence. A bounded queue keeps a burst of
// search requests from launching unlimited writes; old/replaced price points are never invented.
let observing = false
const pending = new Map<string, Candidate>()
export function observeProviderSearch(providerId: string, tours: NormalizedTour[]) {
  if (!databaseEnabled || providerId !== 'sletat') return
  const batch = new Map<string, Candidate>()
  const ambiguous = new Set<string>()
  for (const tour of tours) {
    const item = sletatCandidate(tour)
    if (!item) continue
    const existing = batch.get(item.fingerprint)
    if (existing && existing.amount !== item.amount) ambiguous.add(item.fingerprint)
    else batch.set(item.fingerprint, item)
  }
  for (const [key, item] of batch) {
    if (ambiguous.has(key)) continue
    const existing = pending.get(item.fingerprint)
    if (!existing || Date.parse(item.observedAt) > Date.parse(existing.observedAt)) pending.set(item.fingerprint, item)
    if (pending.size > 2000) pending.delete(pending.keys().next().value!)
  }
  if (!observing) void flushObservations()
}
async function flushObservations() {
  observing = true
  try {
    while (pending.size) {
      const batch = [...pending.values()].slice(0, 200)
      for (const item of batch) pending.delete(item.fingerprint)
      await recordObserved(batch)
    }
  } catch (error) {
    pending.clear()
    logger.error('radar observation failed', { error: error instanceof Error ? error.message : String(error) })
  } finally { observing = false }
}

export async function runRadarChecks() {
  const due = await claimDue()
  const provider = providerById('booking-com')
  // Reuse an identical quote request within a batch of different user subscriptions.
  const results = new Map<string, { result: CheckedPrice; at: string }>()
  for (const watch of due) {
    let observation = results.get(watch.fingerprint)
    if (!observation) {
      let result: CheckedPrice = { status: 'error' }
      try {
        if (provider instanceof BookingComProvider && validBookingReference(watch.reference)) result = await provider.checkRadarPrice(watch.reference)
      } catch { /* No price point on transport/provider failure. */ }
      observation = { result, at: new Date().toISOString() }
      results.set(watch.fingerprint, observation)
    }
    await finishCheck(watch.id, watch.token, observation.result, observation.at)
  }
  return due.length
}
