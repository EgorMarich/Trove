import { dropFromAnchor, sletatCandidate, type Candidate } from './model'
import { matchesCriteria, type Criteria } from './smart-model'
import type { NormalizedTour } from '../../shared/types/tour'

const DAY = 86400000
type Point = Pick<Candidate,'amount'|'observedAt'>
export type Series = {points:Point[]; last_seen:Date; last_amount:string}
export type Interests = {watched:Set<string>; searches:Criteria[]}

export function priceSignal(quote: Point, history: Point[]) {
  const at = Date.parse(quote.observedAt)
  const points = history.filter(p => {
    const time = Date.parse(p.observedAt)
    return time <= at && time >= at - 30 * DAY
  })
  // Observation persistence is asynchronous. Include a new change exactly once.
  if (points.at(-1)?.amount !== quote.amount) points.push(quote)
  const window = points.slice(-100)
  const previous = window.at(-2)?.amount
  const recent = Date.parse(window.at(-1)!.observedAt) >= at - 7 * DAY
  const drop = previous && recent && dropFromAnchor(previous, quote.amount, 5)
    ? Math.floor((Math.round(previous*100)-Math.round(quote.amount*100))*1000/Math.round(previous*100))/10 : 0
  const low = new Set(window.map(p=>p.observedAt.slice(0,10))).size >= 3 &&
    window.every(p=>p.amount >= quote.amount) && window.some(p=>p.amount > quote.amount)
  return {drop, previous:drop ? previous : undefined, low}
}

export function dealQuotes(tours:NormalizedTour[], now:number) {
  const quotes = []
  for (const tour of tours) {
    if (tour.inventory!=='package' || tour.provider!=='Sletat' || !tour.hotel?.trim()) continue
    const quote=sletatCandidate(tour)
    if (!quote || quote.basis!=='full' || quote.currency!=='RUB') continue
    const age=now-Date.parse(quote.observedAt)
    if (age<0 || age>=15*60000) continue
    quotes.push({quote, tags:tour.tags})
  }
  return quotes
}

export function selectDeals(quotes:ReturnType<typeof dealQuotes>, histories:Map<string,Series>,
                            interests:Interests, now:number) {
  const midnight = Math.floor(now/DAY)*DAY
  const deals = []
  for (const {quote,tags} of quotes) {
    const {snapshot, fingerprint, offerId, amount, observedAt}=quote
    const days=(Date.parse(snapshot.departureDate)-midnight)/DAY
    if (days<1) continue
    const history=histories.get(fingerprint)
    // A background check may already have superseded the public search result.
    if (history && history.last_seen.getTime()>=Date.parse(observedAt) && Number(history.last_amount)!==amount) continue
    const signal=priceSignal(quote,history?.points ?? [])
    const soon=days<=7
    const reason=interests.watched.has(fingerprint) ? 'watch'
      : interests.searches.some(criteria=>matchesCriteria(quote,tags,criteria)) ? 'search' : null
    if (!(soon || signal.drop || signal.low || reason)) continue
    deals.push({...snapshot,id:offerId,amount,observedAt,...signal,soon,reason})
  }
  deals.sort((a,b)=>Number(!!b.reason)-Number(!!a.reason) || b.drop-a.drop ||
    Number(b.low)-Number(a.low) || a.departureDate.localeCompare(b.departureDate) ||
    a.amount-b.amount || a.id.localeCompare(b.id))
  // Retain a representative sample of each filter even in a crowded feed.
  const groups = [deals.filter(d=>d.reason),deals.filter(d=>d.drop),deals.filter(d=>d.low),deals.filter(d=>d.soon)]
  const selected=new Set<string>()
  for (const group of groups) {
    const hotels=new Set<string>()
    for (const deal of group) {
      const key=deal.hotelId || deal.hotel
      if (hotels.has(key)) continue
      hotels.add(key)
      selected.add(deal.id)
      if (hotels.size===12) break
    }
  }
  return deals.filter(d=>selected.has(d.id))
}
