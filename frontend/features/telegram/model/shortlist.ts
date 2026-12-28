import type { Tour } from '../../../types/tours'

export function shortlist(tours: Tour[], today: string) {
  const valid = tours.filter(t=>(t.inventory==='package' || (!t.inventory && t.provider?.toLowerCase()==='sletat')) &&
    t.hotel?.trim() && t.departureDate?.slice(0,10)>today && Number.isFinite(t.price) && t.price>0)
  const key = (t:Tour) => [t.hotel,t.city,t.destination].join('|').toLowerCase().replace(/\s+/g,'')
  const result: {tour:Tour; reason:string}[] = []
  function add(list:Tour[], reason:string) {
    const tour = list.find(t=>!result.some(p=>key(p.tour)===key(t)))
    if (tour) result.push({tour,reason})
  }
  add(valid,'По вашим условиям')
  const first = valid[0]
  if (!first) return result
  const price = (t:Tour) => t.fullPrice || t.price
  const comparable = valid.filter(t=>t.currency===first.currency && Boolean(t.fullPrice)===Boolean(first.fullPrice))
  const cheapest = comparable.slice().sort((a,b)=>price(a)-price(b))[0]
  if (cheapest && price(cheapest)<price(first)) add([cheapest],'Дешевле первого варианта')
  const rated = valid.filter(t=>Number.isFinite(t.rating) && t.rating>0).sort((a,b)=>b.rating-a.rating)
  for (const t of rated) {
    if (result.length>=3) break
    add([t],'Рейтинг отеля · '+t.rating.toLocaleString('ru-RU'))
  }
  while (result.length<3) {
    const before = result.length
    add(valid,'Другой отель по вашим условиям')
    if (before===result.length) break
  }
  return result
}
