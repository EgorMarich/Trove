import { databaseEnabled } from '../../infrastructure/database/client'
import { providerById } from '../providers'
import { SletatProvider } from '../providers/sletat/provider'
import { matchPackagePrices } from './model'
import { claimPackageSearch, finishPackageSearch } from './repository'

export const packageChecksEnabled = () => databaseEnabled && process.env.RADAR_SLETAT_ENABLED === 'true'

export async function refreshPackages(provider:Pick<SletatProvider,'enabled'|'radarSearch'>) {
  if (!provider.enabled) return
  const job = await claimPackageSearch()
  if (!job) return
  const { departure, destination, adults, departureDate, duration, hotelId } = job.snapshot
  const at = new Date().toISOString()
  let response
  try {
    response = await provider.radarSearch({
      departure, destination, guests:adults, dateFrom:departureDate, dateTo:departureDate, page:1,
    },duration,hotelId)
  } catch {
    // Never log provider URLs, credentials or user search parameters.
    return finishPackageSearch(job.token,at,new Map(),'error')
  }
  if (response.partial) return finishPackageSearch(job.token,at,new Map(),'partial')
  return finishPackageSearch(job.token,at,matchPackagePrices(response.items))
}

export async function runPackageRefresh() {
  if (!packageChecksEnabled()) return
  const provider = providerById('sletat')
  if (provider instanceof SletatProvider) return refreshPackages(provider)
}
