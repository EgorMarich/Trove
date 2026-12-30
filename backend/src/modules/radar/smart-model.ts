import type { NormalizedTour } from '../../shared/types/tour'
import { sletatCandidate, travelDate } from './model'

export const today = () => new Date().toISOString().slice(0,10)
const integer = (n: unknown, min:number, max:number): n is number =>
  typeof n==='number' && Number.isInteger(n) && n>=min && n<=max

export function parseCriteria(input:unknown) {
  if (!input || typeof input!=='object') return null
  const { countries, departure, from, to, adults, min, max, stars, allInclusive, budget } = input as Record<string,unknown>
  if (!Array.isArray(countries) || !countries.length || countries.length>3 ||
      !countries.every(c=>typeof c==='string' && c.length<=80 && /^[\p{L}][\p{L} .,’'()&-]*$/u.test(c) && c===c.trim()) ||
      new Set(countries).size!==countries.length ||
      (departure!=='Москва' && departure!=='Санкт-Петербург') ||
      typeof from!=='string' || typeof to!=='string' || travelDate(from)!==from || travelDate(to)!==to ||
      from<=today() || from>to || Date.parse(to)-Date.parse(from)>30*86400000 ||
      Date.parse(to)>Date.now()+366*86400000 ||
      !integer(adults,1,6) || !integer(min,1,30) || !integer(max,min,30) || !integer(stars,1,5) ||
      typeof allInclusive!=='boolean' || !integer(budget,1,500000)) return null
  return {countries:[...countries].sort() as string[],departure,from,to,adults,min,max,stars,allInclusive,budget}
}
export type Criteria = NonNullable<ReturnType<typeof parseCriteria>>

export function bestMatches(items:NormalizedTour[], criteria:Criteria, country:string) {
  const values = new Map<string,number>()
  const conflicts = new Set<string>()
  const matches = []
  for (const item of items) {
    const offer = sletatCandidate(item)
    if (!offer || item.inventory!=='package' || offer.currency!=='RUB' || offer.basis!=='full') continue
    const {snapshot:s, amount, fingerprint}=offer
    if (values.has(fingerprint) && values.get(fingerprint)!==amount) conflicts.add(fingerprint)
    values.set(fingerprint,amount)
    const stars = Number(item.tags?.[0]?.trim().match(/^([1-5])(?:\s*[*★])?$/)?.[1])
    if (amount>criteria.budget || s.destination!==country || !criteria.countries.includes(country) ||
        s.departure!==criteria.departure || s.adults!==criteria.adults || s.departureDate<criteria.from ||
        s.departureDate>criteria.to || s.duration<criteria.min || s.duration>criteria.max ||
        !(stars>=criteria.stars) || (criteria.allInclusive &&
        !/^(?:u?ai|(?:ultra )?all inclusive|(?:ультра )?вс[её] включено)$/i.test(s.meal))) continue
    matches.push({fingerprint,offer:{hotel:s.hotel,country,city:s.city,date:s.departureDate,
      nights:s.duration,stars,meal:s.meal,room:s.room,amount}})
  }
  const unique = new Map(matches.filter(m=>!conflicts.has(m.fingerprint)).map(m=>[m.fingerprint,m]))
  return [...unique.values()].sort((a,b)=>a.offer.amount-b.offer.amount).slice(0,3)
}
