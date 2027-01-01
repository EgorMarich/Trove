import { query } from '../../infrastructure/database/client'
import { providerById } from '../providers'
import { SletatProvider } from '../providers/sletat/provider'
import { OFFER_ID, WATCH_ID, sletatCandidate, type RadarSnapshot } from './model'
import { today } from './smart-model'
import { observeProviderSearch } from './service'

type Target = Pick<RadarSnapshot,'departure'|'destination'|'adults'|'duration'|'departureDate'|'hotelId'> & {
  fingerprint:string; amount:number; observedAt:Date
}

export function validRadarLink(id:unknown, key:unknown): key is string {
  return typeof id==='string' && OFFER_ID.test(id) && typeof key==='string' &&
    (WATCH_ID.test(key) || /^[a-f0-9]{64}$/.test(key))
}

// A message identifies a watch or hit. Search parameters always come from the
// current account, never the URL. Deleted subscriptions stop resolving.
async function ownedTarget(user:string,id:string,key:string):Promise<Target|undefined> {
  if (WATCH_ID.test(key)) {
    const {rows:[row]}=await query(`SELECT snapshot, fingerprint, last_price, last_observed_at
      FROM radar_watches WHERE user_id=$1 AND id=$2 AND offer_id=$3 AND provider_id='sletat'
        AND departure_on>$4::date`,[user,key,id,today()])
    if (row) return {...row.snapshot, fingerprint:row.fingerprint,amount:Number(row.last_price),observedAt:row.last_observed_at}
    return
  }
  const {rows:[row]}=await query(`SELECT s.criteria,h.offer,h.found_at FROM smart_hits h
    JOIN smart_searches s ON h.search_id=s.id WHERE s.user_id=$1 AND h.fingerprint=$2
      AND h.offer->>'offerId'=$3 AND h.offer->>'date'>$4 ORDER BY h.found_at DESC LIMIT 1`,[user,key,id,today()])
  if (!row) return
  const {criteria,offer}=row
  return {fingerprint:key,amount:offer.amount,observedAt:row.found_at,departure:criteria.departure,
    adults:criteria.adults,destination:offer.country,departureDate:offer.date,duration:offer.nights,hotelId:offer.hotelId}
}

export async function resolveRadar(user:string,id:string,key:string) {
  const target=await ownedTarget(user,id,key)
  if (!target) return null
  const provider=providerById('sletat')
  if (!(provider instanceof SletatProvider)) return null
  const exact=(tour:Parameters<typeof sletatCandidate>[0])=>
    tour.inventory==='package' && tour.id===id && sletatCandidate(tour)?.fingerprint===target.fingerprint
  const cached=provider.recentPackages().find(exact)
  if (cached && Date.parse(cached.priceUpdatedAt)>=Math.max(target.observedAt.getTime(),Date.now()-5*60000))
    return {item:cached,provider,previous:target.amount}
  if (!provider.enabled) return null
  const {departure,destination,adults,departureDate,duration,hotelId}=target
  const item=await provider.restorePackage({
    departure,destination,guests:adults,dateFrom:departureDate,dateTo:departureDate,page:1,
  },duration,hotelId,exact)
  if (!item || !exact(item)) return null
  observeProviderSearch(provider.id,[item])
  return {item,provider,previous:target.amount}
}
