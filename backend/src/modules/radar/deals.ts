import { databaseEnabled, query } from '../../infrastructure/database/client'
import { providerById } from '../providers'
import { SletatProvider } from '../providers/sletat/provider'
import { dealQuotes, selectDeals, type Interests } from './deal-model'
import { priceSeries } from './offer-prices'
import { observeProviderSearch } from './service'
import { today, type Criteria } from './smart-model'
import type { NormalizedTour } from '../../shared/types/tour'

// Only the full page requests a near-departure search. Share it across visitors.
// The homepage reads the cache after its ordinary featured search.
let pending:Promise<boolean> | undefined
let retryAt=0
let failed=false
async function upcoming(provider:SletatProvider) {
  if (pending) return pending
  if (Date.now()<retryAt) return !failed
  const day=(offset:number)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10)
  pending=provider.search({departure:'Москва',guests:2,dateFrom:day(1),dateTo:day(7),page:1})
    .then(result=>{
      observeProviderSearch(provider.id,result.items)
      failed=!!result.partial && !result.items.length
      return !failed
    }).catch(()=>{ failed=true; return false })
    .finally(()=>{ retryAt=Date.now()+(failed ? 60_000 : 300_000); pending=undefined })
  return pending
}

async function interestsFor(userId?:string):Promise<Interests> {
  if (!databaseEnabled || !userId) return {watched:new Set(),searches:[]}
  const [watches,searches]=await Promise.all([
    query<{fingerprint:string}>("SELECT fingerprint FROM radar_watches WHERE user_id=$1 AND provider_id='sletat' AND status='tracking'",[userId]),
    query<{criteria:Criteria}>("SELECT criteria FROM smart_searches WHERE user_id=$1 AND criteria->>'to'>$2",[userId,today()]),
  ])
  return {watched:new Set(watches.rows.map(row=>row.fingerprint)), searches:searches.rows.map(row=>row.criteria)}
}

export async function buildFeed(tours:NormalizedTour[],userId?:string) {
  const now=Date.now()
  const quotes=dealQuotes(tours,now)
  const [histories, interests]=await Promise.all([
    priceSeries(quotes.map(({quote})=>quote.fingerprint)), interestsFor(userId)
  ])
  return selectDeals(quotes,histories,interests,now)
}

export async function deals(userId:string|undefined, preview:boolean) {
  const provider=providerById('sletat')
  if (!(provider instanceof SletatProvider) || !provider.enabled) return {items:[],unavailable:true}
  const available=preview || await upcoming(provider)
  const items=await buildFeed(provider.recentPackages(),userId)
  // Drop replaced cache entries, including ones replaced while reading price history.
  const current=new Map(provider.recentPackages().map(t=>[t.id,t.priceUpdatedAt]))
  const valid=items.filter(item=>current.get(item.id)===item.observedAt)
  return {items:preview ? valid.slice(0,3) : valid, unavailable:!available}
}
