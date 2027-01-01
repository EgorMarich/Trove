import { pathToFileURL } from 'node:url'

function ensure(condition, code) {
  if (!condition) throw new Error(code)
}

// This probe never requests a click URL, follows a partner, starts a checkout,
// logs a response body or sends account credentials.
export async function checkLaunch(origin, destination, request = fetch) {
  const base = new URL(origin)
  ensure(base.protocol==='https:' && base.origin===origin, 'INVALID_SITE_ORIGIN')
  const get = async path => {
    const response=await request(new URL(path,base),{
      redirect:'error', signal:AbortSignal.timeout(path.startsWith('/api/tours?') ? 120000 : 15000),
      headers:{Accept:'application/json','Cache-Control':'no-cache'},
    })
    ensure(response.status===200,'HTTP_'+response.status+' '+path.split('?')[0])
    ensure(response.headers.get('content-type')?.includes('application/json'),'EXPECTED_API_JSON')
    return response.json()
  }
  const ready=await get('/api/ready')
  ensure(ready.status==='ready' && ready.database?.migrationsReady===true && ready.database.ok===true && ready.redis?.ok===true,'INFRASTRUCTURE_NOT_READY')
  const health=await get('/api/health')
  ensure(health.service==='trove-api' && health.payment?.newRealCheckout===false && !health.payment?.provider,'CHECK_PAYMENT_MODE')
  const providers=await get('/api/providers')
  ensure(providers.items?.some(p=>p.id==='sletat' && p.enabled===true && p.capabilities?.search===true),'SLETAT_DISABLED')
  const partners=await get('/api/commerce/partners')
  ensure(partners.items?.some(p=>['travelata','level-travel'].includes(p.id)),'NO_PARTNER_SEARCH')
  const inquiries=await get('/api/commerce/inquiries/config')
  ensure(inquiries.enabled===false,'UNSTAFFED_INQUIRIES_ENABLED')
  if (!destination) return 'Configuration checked. No live search or partner verification.'
  const params=new URLSearchParams({destination,departure:'Москва',guests:'2',limit:'12'})
  const result=await get('/api/tours?'+params)
  ensure(result.providerStatus?.some(p=>p.id==='sletat' && p.ok===true && !p.partial),'SLETAT_INCOMPLETE')
  const tour=result.items?.find(t=>t.inventory==='package' && t.provider==='Sletat' &&
    /^sletat-\d+-\d+$/.test(t.id) && t.priceCurrencyConfirmed===true && t.currency==='RUB' &&
    t.adults===2 && t.children===0 && Number.isFinite(t.fullPrice) && t.fullPrice>0 && t.hotel?.trim() &&
    t.destination?.trim().toLowerCase()===destination.trim().toLowerCase() && t.departure==='Москва' &&
    t.departureDate && t.duration>0 && Number.isFinite(Date.parse(t.priceUpdatedAt)))
  ensure(tour,'NO_FULL_PACKAGE_QUOTE')
  const detail=await get('/api/tours/'+tour.id)
  ensure(['id','inventory','hotel','destination','departure','departureDate','duration','adults','children',
    'priceUpdatedAt','fullPrice','currency','priceCurrencyConfirmed'].every(key=>detail.item?.[key]===tour[key]) &&
    detail.provider?.id==='sletat' && detail.provider.commerce?.mode==='partner-search' &&
    detail.provider.commerce.nativeCheckout===false,'PACKAGE_DETAIL_MISMATCH')
  return 'Live search and package detail checked. Partner attribution still needs manual verification.'
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const mode=process.argv[2]
    ensure(['--config','--live'].includes(mode),'EXPECTED_--config_OR_--live')
    const destination=process.env.SLETAT_PROBE_DESTINATION?.trim()
    ensure(mode!=='--live' || destination,'SET_SLETAT_PROBE_DESTINATION')
    console.log(await checkLaunch(process.env.TROVE_BASE_URL,mode==='--live'?destination:undefined))
  } catch (error) {
    const message=String(error.message)
    console.error('Launch check failed:',/^(?:[A-Z0-9_]+|HTTP_\d+ \/api\/[a-z/]+|EXPECTED_--config_OR_--live)$/.test(message)?message:'CHECK_ORIGIN_OR_RESPONSE')
    process.exitCode=1
  }
}
