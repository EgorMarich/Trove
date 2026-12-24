import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadState, parseActualization, referenceFromRow, positiveAmount } from '../sletat/protocol.ts'
import { bookingConfig } from '../booking-com/config.ts'
import { bookingDisplayPrice, type BookingReference } from '../../radar/model.ts'
import { OfferCache } from '../offer-cache.ts'
import { BookingComProvider } from '../booking-com/provider.ts'

test('Sletat source ID is not country ID; retains exact actualization reference', () => {
  const row: unknown[] = []; row[0] = '123456'; row[1] = 970; row[30] = 119; row[43] = 'RUB'
  assert.deepEqual(referenceFromRow(row, 456), { sourceId: '970', offerId: '123456', countryId: '119', requestId: 456, currency: 'RUB' })
  row[43] = 'unknown'; assert.equal(referenceFromRow(row, 456), undefined)
  assert.equal(positiveAmount('123 456,75'), 123456.75)
})
test('Sletat distinguishes waiting, completion and incomplete operators', () => {
  const state = (rows: unknown[]) => loadState({ GetLoadStateResult: { IsError: false, Data: rows } })
  assert.equal(state([{Id:1,Name:'Operator',IsProcessed:false}]).complete, false)
  const complete = state([{Id:1,Name:'Operator',IsProcessed:true},{Id:2,IsTimeout:true}])
  assert.equal(complete.complete, true); assert.equal(complete.partial, true); assert.equal(complete.names.get('1'), 'Operator')
  assert.throws(() => state(null as any))
})
test('ActualizePrice exposes safe selected resources only and distinguishes missing currency, errors and pending', () => {
  const ref = { sourceId:'1', offerId:'2', countryId:'3', requestId:4, currency:'RUB' as const }
  const row: unknown[] = []; row[3]='Package'; row[12]=true; row[13]=0; row[19]=125000; row[23]='RUB'; row[25]='Operator'
  const response = (extra: object) => ({ ActualizePriceResult: { IsError: false, Data: { isCompleted: true, isFound: true, isError: false, data: row, resources: [{name:'Flight',isChecked:true,isEnabled:true,commission:50},{name:'Optional',isChecked:false,isEnabled:true}], ...extra } } })
  const result = parseActualization(response({}), ref)
  assert.equal(result.status,'observed'); assert.deepEqual(result.quote,{amount:125000,currency:'RUB'}); assert.deepEqual(result.services,[{name:'Flight'}])
  assert.equal(parseActualization(response({isFound:false}),ref).status,'unavailable')
  assert.equal(parseActualization(response({isCompleted:false}),ref).status,'pending')
  assert.equal(parseActualization(response({isError:true}),ref).status,'error')
  row[23]='EUR'; assert.equal(parseActualization(response({}),ref).quote,undefined)
})
test('Booking config accepts negative IDs, rejects unmapped destination and unsafe host', () => {
  const env = {BOOKING_API_KEY:'dummy',BOOKING_AFFILIATE_ID:'123',BOOKING_CITY_MAP_JSON:'{"Amsterdam":-2140479}',BOOKING_DEFAULT_CITY_ID:'-2140479'}
  const cfg=bookingConfig(env)
  assert.equal(cfg.configured,true); assert.equal(cfg.cityId('amsterdam'),-2140479); assert.equal(cfg.cityId('Paris'),undefined)
  assert.equal(bookingConfig({...env,BOOKING_API_BASE_URL:'https://evil.example/3.2'}).configured,false)
  assert.equal(bookingConfig({...env,BOOKING_DEFAULT_CITY_ID:'0'}).configured,false)
})
test('Booking v3.2 uses booker currency and refuses alternate product, wrong currency or absent price', () => {
  const ref: BookingReference = {accommodationId:10004,productId:'room-a',checkin:'2027-04-01',checkout:'2027-04-03',adults:2,currency:'EUR',bookerCountry:'nl'}
  const item={id:10004,currency:{booker:'EUR',accommodation:'USD'},products:[{id:'room-b',price:{display:{booker_currency:99}}},{id:'room-a',price:{display:{booker_currency:1260.52,accommodation_currency:1500}}}]}
  assert.deepEqual(bookingDisplayPrice([item],ref),{status:'tracking',amount:1260.52})
  assert.deepEqual(bookingDisplayPrice([{...item,currency:{booker:'USD'}}],ref),{status:'error'})
  assert.deepEqual(bookingDisplayPrice([{...item,products:[item.products[0]]}],ref),{status:'unavailable'})
  assert.deepEqual(bookingDisplayPrice([{...item,products:[{id:'room-a',price:{display:{accommodation_currency:1500}}}]}],ref),{status:'error'})
})
test('quote cache is bounded', () => {
  const cache = new OfferCache<number>(1000,2)
  cache.set('a',1);cache.set('b',2);cache.set('c',3)
  assert.equal(cache.get('a'),undefined);assert.equal(cache.get('c'),3)
})
test('Booking adapter joins live products to real hotel metadata and rechecks exact stay', async () => {
  const previous = {...process.env}, originalFetch = globalThis.fetch
  Object.assign(process.env,{BOOKING_API_KEY:'dummy',BOOKING_AFFILIATE_ID:'123',BOOKING_CITY_MAP_JSON:'{"Amsterdam":-2140479}',BOOKING_CURRENCY:'EUR',BOOKING_BOOKER_COUNTRY:'nl',BOOKING_API_BASE_URL:'https://demandapi-sandbox.booking.com/3.2'})
  const date=(days:number)=>new Date(Date.now()+days*864e5).toISOString().slice(0,10)
  const product={id:'p1',number_of_adults:2,children:[],room:'r1',price:{display:{booker_currency:100.25}},policies:{meal_plan:{plan:'no_plan'}}}
  const item={id:10004,currency:{booker:'EUR'},products:[product],url:'https://www.booking.com/hotel/test'}
  const requests: any[]=[]
  globalThis.fetch=async (url,opts) => {
    const body=JSON.parse(String(opts?.body));requests.push({url:String(url),body})
    const data=String(url).endsWith('/details')?[{id:10004,name:{'en-gb':'Test property'},rooms:[{id:'r1',name:{'en-gb':'Double'}}]}]:[item]
    return Response.json({data})
  }
  try {
    const provider=new BookingComProvider()
    const [offer]=await provider.search({destination:'Amsterdam',dateFrom:date(30),dateTo:date(33),guests:2})
    assert.equal(offer.hotel,'Test property');assert.equal(offer.image,undefined);assert.equal(offer.price,100.25);assert.equal(offer.inventory,'hotel')
    assert.equal((await provider.getOffer(offer.id))?.id,offer.id)
    assert.equal((await provider.checkPrice(offer.id))?.price,100.25)
    assert.deepEqual(requests[2].body.accommodations,[10004]);assert.equal(requests[2].body.checkin,date(30))
    await assert.rejects(()=>provider.search({destination:'Paris',dateFrom:date(30),dateTo:date(33),guests:2}),/CITY_NOT_MAPPED/)
  } finally { globalThis.fetch=originalFetch; for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env,previous) }
})

test('Sletat starts search, checks load state and reads enriched results once; actualization uses retained IDs', async () => {
  const { SletatProvider } = await import('../sletat/provider.ts')
  const originalFetch = globalThis.fetch, previous = process.env.SLETAT_ACTUALIZATION_ENABLED
  process.env.SLETAT_ACTUALIZATION_ENABLED='true'
  const calls: URL[]=[]
  const row: unknown[]=[]; row[0]='12345';row[1]=970;row[3]=42;row[7]='Real hotel';row[12]='20.01.2027';row[14]=7;row[16]=2;row[17]=0;row[30]=119;row[31]='Турция';row[42]=100000;row[43]='RUB';row[38]='Hotel description'
  globalThis.fetch=async (url) => {
    const parsed=new URL(String(url));calls.push(parsed);const method=parsed.pathname.split('/').pop()
    if(method==='GetCountries')return Response.json({GetCountriesResult:{Data:[{Id:119,Name:'Турция'}]}})
    if(method==='GetHotelStars')return Response.json({GetHotelStarsResult:{Data:[]}})
    if(method==='GetMeals')return Response.json({GetMealsResult:{Data:[]}})
    if(method==='GetTours'&&parsed.searchParams.get('requestId')==='0')return Response.json({GetToursResult:{Data:{requestId:456}}})
    if(method==='GetLoadState')return Response.json({GetLoadStateResult:{Data:[{Id:970,Name:'Real operator',IsProcessed:true}]}})
    if(method==='GetTours')return Response.json({GetToursResult:{Data:{aaData:[row]}}})
    if(method==='ActualizePrice'){const actual: unknown[]=[];actual[19]=101000;actual[23]='RUB';actual[13]=0;return Response.json({ActualizePriceResult:{Data:{isCompleted:true,isFound:true,data:actual}}})}
    throw new Error('Unexpected mock endpoint')
  }
  try {
    const provider=new SletatProvider('test','test')
    const result=await provider.search({destination:'Турция',departure:'Москва'})
    assert.equal(result.items[0].destination,'Турция');assert.equal(result.items[0].operator,'Real operator')
    const searchCalls=calls.filter(url=>/GetTours|GetLoadState/.test(url.pathname))
    assert.deepEqual(searchCalls.map(url=>url.pathname.split('/').pop()),['GetTours','GetLoadState','GetTours'])
    assert.equal(searchCalls[2].searchParams.get('includeDescriptions'),'1')
    const details=await provider.getDetails(result.items[0].id)
    assert.equal(details?.quote?.amount,101000)
    const actual=calls.at(-1)!
    assert.equal(actual.searchParams.get('sourceId'),'970');assert.equal(actual.searchParams.get('countryId'),'119');assert.equal(actual.searchParams.get('requestId'),'456')
    assert.equal(await provider.getDetails('unrecognized'),null)
  } finally {globalThis.fetch=originalFetch;if(previous===undefined)delete process.env.SLETAT_ACTUALIZATION_ENABLED;else process.env.SLETAT_ACTUALIZATION_ENABLED=previous}
})
