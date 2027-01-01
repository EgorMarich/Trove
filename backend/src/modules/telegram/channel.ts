import type { selectDeals } from '../radar/deal-model'

type Deal = ReturnType<typeof selectDeals>[number]
const clean=(value:string)=>value.replace(/[\r\n\t]+/g,' ').trim().slice(0,120)
const rub=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0})
const stamp=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})

// Pure draft preparation. No token, recipient, personalized link or sending side effects.
export function channelDrafts(items:Deal[],now=Date.now()) {
  const hotels=new Set<string>()
  const drafts=[]
  for (const item of items) {
    const at=Date.parse(item.observedAt)
    const expires=at+15*60000
    const key=item.hotelId || item.hotel
    if (item.reason || !Number.isFinite(at) || at>now || expires<=now || hotels.has(key) ||
        item.departureDate<=new Date(now).toISOString().slice(0,10) ||
        !(item.drop>=5 || item.low) || item.adults>9) continue
    const when=item.departureDate.split('-').reverse().join('.')
    const line=item.drop && item.previous
      ? 'Цена снизилась на '+item.drop.toLocaleString('ru-RU')+'% с '+rub.format(item.previous)
      : 'Минимальная цена за период наблюдений до 30 дней'
    const text=[
      clean(item.destination)+' · '+clean(item.hotel),
      'Вылет '+when+' · '+clean(item.departure)+' · '+item.duration+' ноч.',
      clean(item.meal)+' · взрослых '+item.adults,
      '',
      rub.format(item.amount)+' за всех',
      line,
      '',
      'Проверено '+stamp.format(at)+' МСК. Стоимость и наличие могут измениться.',
    ].join('\n')
    const search=new URLSearchParams({destination:item.destination,departure:item.departure,
      guests:String(item.adults),dateFrom:item.departureDate,dateTo:item.departureDate,
      utm_source:'telegram',utm_medium:'channel',utm_campaign:'deals'})
    drafts.push({id:item.id,text,path:'/tours?'+search.toString(),expires})
    hotels.add(key)
    if (drafts.length===3) break
  }
  return drafts
}
