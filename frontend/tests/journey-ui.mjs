// Run from frontend/ after the production build. Uses local fixtures only.
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const base = 'http://127.0.0.1:3916'
const server = spawn(process.execPath,['.output/server/index.mjs'],{
  stdio:'inherit',env:{...process.env,PORT:'3916',HOST:'127.0.0.1',NUXT_PUBLIC_API_BASE_URL:base}
})
const tour = {
  id:'fixture',inventory:'package',provider:'Sletat',hotel:'Пример отеля',title:'Турция',
  destination:'Турция',city:'Анталья',departure:'Москва',departureDate:'2027-05-10',
  duration:7,price:148900,currency:'RUB',rating:4.7,meal:'AI',adults:2,operator:'Пример',
  tags:[],reasons:[],images:[],flight:{departureAirport:'SVO',arrivalAirport:'AYT',
    departureTime:'09:45',arrivalTime:'14:30',direct:true}
}
const album = [0,1,2,3,4].map(i => base + '/sample/' + i + '.svg')
const offer = {
  ...tour, id:'resort', hotel:'Приморский парк и семейная резиденция', hotelId:'456',
  room:'Семейный номер с террасой, 2 взр.', roomDescription:'Две спальни и гостиная.',
  description:'До пляжа можно дойти по парковой дорожке. '.repeat(15),
  images:[base + '/sample/missing.svg', ...album], hotelFacilities:['Бассейн','Wi-Fi','Ресторан','Фитнес','Пляж','Сад','Бар'],
  services:['Трансфер','Страховка'], latitude:36.75, longitude:30.5, bookingUrl:'https://example.test/offer',
  priceUpdatedAt:'2026-12-29T01:00:00Z',
}
const selection = ['Сосновая бухта', 'Южный берег', 'Семейный отель с террасой'].map((hotel,i)=>({
  ...tour, id:'option-'+i, hotel, image:album[i], images:[album[i]], room:'Стандарт', reviews:32,
  children:0, fullPrice:148900+i*12000, duration:7+i, meal:i===1?'BB':'AI',
  priceUpdatedAt:'2026-12-29T01:00:00Z',
}))
const historyPoints=[181000,172000,184000,168500,170600,159000,159900,148900].map((amount,i)=>({
  observedAt:'2026-12-'+(15+i*2)+'T01:00:00Z',amount,
}))
const deals=selection.map((item,i)=>({
  ...item,amount:item.fullPrice,observedAt:new Date().toISOString(),departureDate:new Date(Date.now()+(i+1)*86400000).toISOString().slice(0,10),
  drop:i===0?10:0,previous:i===0?165450:undefined,low:i===0,soon:true,reason:i===1?'search':null,
}))
const fixtures = {
  '/api/deals':{items:deals,unavailable:false},
  '/api/tours/resort/history':{observedAt:offer.priceUpdatedAt,currency:'RUB',basis:'offer',points:historyPoints},
  '/api/tours':{items:selection,total:3,page:1,limit:12,hasMore:false,providers:1,requestedProviders:1},
  '/api/countries':{items:[{id:4,name:'Турция'},{id:40,name:'Египет'}]},
  '/api/content/home':{blocks:[{id:'selected',type:'tours',title:'Туры на море',data:{limit:3}}],promotions:[]},
  '/api/admin/me':{user:{id:'qa',firstName:'Анна',role:'admin'}},
  '/api/admin/commerce/inquiries':{me:'qa',staff:[{id:'qa',name:'Анна'}],more:false,items:[{id:'42',offer_id:'package',snapshot:tour,owner_id:'qa',owner_name:'Анна',agency:'Пример',revision:1,customer_name:'Тест',channel:'telegram',contact:'example',state:'working',created_at:'2027-01-03T13:00:00Z'}]},
  '/api/admin/commerce/inquiries/42/history':{items:[{revision:1,actor_name:'Анна',changes:{note:'Турист уточняет даты'},created_at:'2027-01-03T14:00:00Z'}]},
  '/api/admin/commerce/inquiries/42':{id:'42',revision:2},
  '/api/tours/package':{item:{...tour,id:'package',images:album},provider:{id:'sletat',name:'Пример',capabilities:{},commerce:{mode:'partner-search'}}},
  '/api/commerce/inquiries/config':{enabled:true},
  '/api/commerce/inquiries':{id:'42'},
  '/api/commerce/clicks':{mode:'partner-search',clickId:'trv_'+'a'.repeat(32),url:'https://tp.st/FIXTURE?sub_id=trv_'+'a'.repeat(32)},
  '/api/commerce/partners':{items:[{id:'travelata',name:'Travelata'}]},
  '/api/tours/option-1':{item:selection[1],provider:{id:'sletat',name:'Пример',capabilities:{}}},
  '/api/tours/resort':{item:offer,provider:{id:'sletat',name:'Пример',capabilities:{details:true},commerce:{mode:'offer-redirect'}}},
  '/api/tours/resort/details':{status:'observed',quote:{amount:141000,currency:'RUB'},transportIncluded:false},
  '/api/hotels/456/rooms':{rooms:[{name:'Двухместный',photos:[album[2]],amenities:['Балкон']}]},
  '/api/tours/minimal':{item:{...tour,id:'minimal',inventory:'hotel',images:[album[2]],roomTypes:['Стандарт'],latitude:0,longitude:0},
    provider:{id:'fixture',name:'Тест',capabilities:{},commerce:{mode:'search-only'}}},
  '/api/auth/me':{user:{id:'fixture',firstName:'Егор',lastName:'Маричев',email:'traveller@example.test'}},
  '/api/me/personalization':{favorites:['a','b'],preferences:{destinations:[]},viewed:[],savedSearches:
    ['Анталья','Дубай','Пхукет'].map((name,i)=>({name,id:String(i),params:{guests:2,departure:'Москва',dateFrom:'2027-05-10'}}))},
  '/api/me/loyalty':{item:{bookingsCount:3,label:'Путешественник',personalDiscountPercent:5,totalSavings:24000,nextLevelBookings:4}},
  '/api/me/radar':{items:[{id:'p1',providerId:'sletat',offerId:'resort',currency:'RUB',mode:'observed',status:'tracking',
    initialPrice:181000,lastPrice:148900,lastObservedAt:offer.priceUpdatedAt,threshold:5,basis:'offer',snapshot:offer,history:historyPoints}],alerts:[],unread:2},
  '/api/telegram/status':{enabled:true,linked:true},
  '/api/auth/telegram/login':{user:{id:'fixture'}},
  '/api/me/radar/resolve':{previous:161000,item:offer,provider:{id:'sletat',name:'Пример',capabilities:{}}},
  '/api/admin/telegram/drafts':{items:[{id:'p',text:'Анталья · Отель у моря',path:'/tours?destination=Turkey',expires:Date.now()+900000}]},
  '/api/tours/fixture':{item:tour,provider:{id:'fixture',name:'Тест',capabilities:{},commerce:{nativeCheckout:true}}},
  '/api/payments/intents/fixture/reconcile':{item:{status:'failed',amount:148900,currency:'RUB'}}
}

let browser
try {
  await mkdir('journey-shots',{recursive:true})
  for (let i=0;i<60;i++) {
    if (await fetch(base+'/account').then(r=>r.ok).catch(()=>false)) break
    await wait(500)
  }
  browser=await chromium.launch({channel:'chrome',headless:true})
  const page=await browser.newPage({hasTouch:true,locale:'ru-RU'})
  await page.addInitScript(()=>{
    if(location.pathname.startsWith('/telegram')) window.Telegram={WebApp:{
      initData:'local-sdk-fixture',BackButton:{show(){},hide(){},onClick(fn){window.miniBack=fn},offClick(){}}
    }}
  })
  let smartItems=[]
  const smartChannels={revision:'',available:{email:true,telegram:true},linked:{email:true,telegram:true},
    wording:{email:'Получать на почту новые туры по этой подписке.',telegram:'Сообщать в Telegram о новых турах по этой подписке.'},
    email:'off',telegram:'off'}
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.setDefaultTimeout(7500)
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    // Intercept the simulated partner before any external network traffic.
    if (url.origin==='https://tp.st') return route.fulfill({contentType:'text/html',body:'<p>Partner fixture</p>'})
    if (url.pathname.startsWith('/sample/')) {
      const color=['#91c7c4','#b0c499','#e4c49b','#b0c7d7','#83b994'][Number(url.pathname[8])]
      if (!color) return route.fulfill({ status:404, body:'' })
      return route.fulfill({ contentType:'image/svg+xml', body:
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500"><rect width="600" height="500" fill="'+color+'"/></svg>' })
    }
    if(url.pathname==='/api/me/smart-searches/qa/alerts'){
      if(route.request().method()==='PATCH'){
        const {channel,enabled}=route.request().postDataJSON()
        smartChannels[channel]=enabled?(channel==='email'?'pending':'on'):'off'
      }
      return route.fulfill({json:smartChannels})
    }
    if(url.pathname==='/api/me/smart-searches'){
      if(route.request().method()==='POST'){
        const criteria=route.request().postDataJSON()
        smartItems=[{criteria,id:'qa',jobs:[],hits:[{id:'a'.repeat(64),unread:true,found_at:new Date().toISOString(),
          offer:{offerId:'resort',country:'Турция',city:'Анталья',date:criteria.from,nights:8,stars:5,meal:'AI',hotel:'Пример отеля',room:'Стандарт',amount:108000}}]}]
        return route.fulfill({json:{created:true}})
      }
      return route.fulfill({json:{items:smartItems,enabled:true}})
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({json:fixtures[url.pathname] || {items:[]},
      headers:{'Access-Control-Allow-Origin':base,'Access-Control-Allow-Credentials':'true'}})
    return url.origin===base ? route.continue() : route.abort()
  })
  const check=async (name,selector)=>{
    const target=page.locator(selector).first()
    await target.waitFor()
    await wait(700)
    await target.screenshot({path:'journey-shots/'+name+'.png'})
    const dim=await target.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}))
    console.log(name,dim)
    assert.ok(dim.scroll<=dim.width+2, name+' overflows')
  }
  for(const width of [1360,390,320]) {
    const mobile=width<600
    await page.setViewportSize({width,height:900})
    await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'})
    const snapshot = async name => {
      await wait(380)
      await page.screenshot({path:'journey-shots/'+name+'-'+width+'.png'})
      const actual = await page.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(actual <= width+1, name+' is '+actual+'px at '+width)
    }
    await page.goto(base+'/')
    await page.locator('.featured .tour-card').first().waitFor()
    assert.equal(await page.locator('.featured').count(),1)
    assert.equal(await page.locator('.featured-head h2').textContent(),'Туры на море')
    if (!mobile) {
      await page.locator('.gallery-fallback').waitFor()
      assert.ok(await page.locator('.gallery-fallback').evaluate(img => img.naturalWidth > 0))
      assert.ok(await page.locator(".gallery-fallback").evaluate(img => img.offsetHeight <= img.parentElement.clientHeight))
    }
    await snapshot('home')
    await page.locator('.deals.preview .deal').first().waitFor()
    assert.equal(await page.locator('.featured-nav').isVisible(), mobile)
    await page.locator('.quick-row button').first().click()
    await page.waitForURL(/\/tours\?/)
    await page.locator('.comparable-tour').first().waitFor()
    await snapshot('catalog')
    if(mobile) {
      await page.locator('.mobile-filter-trigger').tap()
      await page.locator('dialog.filters[open]').waitFor()
      await snapshot('filters')
      await page.locator('.star-options button').first().click()
      await page.keyboard.press('Escape')
      await page.locator('dialog.filters[open]').waitFor({state:'hidden'})
      await page.locator('.mobile-filter-trigger').tap()
      assert.equal(await page.locator('.star-options .active').count(),0)
    }
    await page.locator('.star-options button').last().click()
    await page.locator('.apply-button').click()
    await page.waitForURL(/stars=/)
    await page.locator('.comparable-tour .compare-pick').first().waitFor()
    for (let i=0; i<3; i++) {
      const pick = page.locator('.comparable-tour .compare-pick').nth(i)
      await pick.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await pick.click()
    }
    await page.goto(base+'/compare')
    await page.locator('.comparison-table[data-count="3"]').waitFor()
    await snapshot('compare')
    if (mobile) {
      await page.locator('.pairs button').last().tap()
      await page.waitForFunction(()=> {
        const box=document.querySelector('.comparison-scroll')
        return box.scrollLeft>0 && box.scrollLeft+box.clientWidth>=box.scrollWidth-2
      })
    }
    const count = await page.locator('tbody tr').count()
    await page.locator('.difference-toggle input').check()
    assert.ok(await page.locator('tbody tr').count()<count)
    await page.locator('.remove-offer').last().click()
    await page.locator('.comparison-table[data-count="2"]').waitFor()
    assert.ok(await page.locator('.comparison-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.locator('.clear-button').click()
    await page.locator('.comparison-empty').waitFor()
    await page.goto(base+'/hot')
    await page.locator('.deal').first().waitFor()
    await check('deals-'+width,'.deals')
    await snapshot('hot')
    const buttons=page.locator('.deals .filters button')
    await buttons.nth(1).click()
    assert.equal(await page.locator('.deal').count(),1)
    assert.match(await page.locator('.deal').innerText(),/10%/)
    assert.equal(await page.locator('.deal').getAttribute('href'),'/tours/option-0')
    await buttons.nth(2).press('Enter')
    assert.equal(await page.locator('.deal').count(),1)
    await buttons.nth(3).tap()
    assert.equal(await page.locator('.deal').count(),3)
    await buttons.nth(4).click()
    assert.equal(await page.locator('.deal').count(),1)
    assert.match(await page.locator('.deal').innerText(),/По вашей подписке/)
    await page.goto(base+'/account')
    await page.locator('.club').waitFor()
    await check('account-'+width,'.account')
    if(mobile) {
      await page.locator('.menu').tap()
      await page.locator('#account-nav').waitFor()
      await page.locator('.menu').tap()
    }
    await page.locator('.club').click()
    await page.locator('.club[aria-expanded=true]').waitFor()
    await page.locator('.identity').click()
    await page.locator('.contacts').waitFor()
    await page.goto(base+'/account/radar')
    await page.locator('.watch-card .price-history .plot').waitFor()
    await page.locator('.catch .top .create').click()
    const smartDialog=page.locator('.catch dialog')
    await smartDialog.getByLabel('Добавить страну').selectOption({label:'Турция'})
    await smartDialog.getByLabel('Добавить страну').selectOption({label:'Египет'})
    const future=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10)
    await smartDialog.locator('[name=from]').fill(future(10))
    await smartDialog.locator('[name=to]').fill(future(30))
    await smartDialog.locator('[type=checkbox]').check()
    await snapshot('smart')
    assert.ok(await smartDialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1))
    const sentSmart=page.waitForRequest(r=>r.url().endsWith('/smart-searches') && r.method()==='POST')
    await smartDialog.locator('button[type=submit]').click()
    const criteria=(await sentSmart).postDataJSON()
    assert.deepEqual(criteria.countries,['Турция','Египет'])
    assert.equal(criteria.allInclusive,true)
    await page.getByText('Подписка сохранена.').waitFor()
    await page.locator('.catch .hit a').waitFor()
    await page.locator('.catch').scrollIntoViewIfNeeded()
    await snapshot('smart-result')
    const channels=page.locator('.channels')
    await channels.locator('summary').click()
    await channels.getByText('Включить Telegram').click()
    await channels.getByText('Подписка подтверждена.').waitFor()
    await channels.getByText('Подключить почту').click()
    await channels.getByText(/Подтвердите подписку по ссылке/).waitFor()
    await channels.scrollIntoViewIfNeeded()
    await snapshot('smart-alerts')
    await channels.getByText('Отменить запрос').click()
    await channels.getByText('Подключить почту').waitFor()
    await channels.getByText('Отключить',{exact:true}).click()
    await channels.getByText('Включить Telegram').waitFor()
    if (mobile) {
      await page.goto(base+'/telegram')
      await page.locator('.mini-nav').waitFor()
      await page.locator('.matches .match').waitFor()
      await snapshot('mini-home')
      await check('mini-matches-'+width,'.matches')
      await page.locator('.mini-nav a[href="/telegram/hot"]').tap()
      await page.locator('.mini-feed .deal').first().waitFor()
      await snapshot('mini-feed')
      await page.locator('.mini-feed .filters button').last().click()
      assert.equal(await page.locator('.mini-feed .deal').getAttribute('href'),'/telegram/tours/option-1?feed=mine')
      await page.locator('.mini-feed .deal').click()
      await page.locator('.back-link').filter({hasText:'К ленте'}).waitFor()
      await page.evaluate(()=>window.miniBack())
      await page.waitForURL(/\/telegram\/hot\?filter=mine$/)
      await page.locator('.mini-feed .deal').first().waitFor()
      assert.equal(await page.locator('.mini-feed .deal').count(),1)
      await page.locator('.mini-nav a[href="/telegram/radar"]').click()
      await page.locator('.catch .hit a').waitFor()
      await snapshot('mini-radar')
      const opening=page.waitForRequest(r=>r.url().endsWith('/api/me/radar/resolve'))
      await page.locator('.catch .hit a').click()
      assert.deepEqual((await opening).postDataJSON(),{id:'resort',key:'a'.repeat(64)})
      await page.getByText(/Цена изменилась с момента проверки/).waitFor()
      await snapshot('mini-offer')
      await page.evaluate(()=>window.miniBack())
      await page.waitForURL(/\/telegram\/radar$/)
      await page.locator('.catch .hit').waitFor()
    }
    await page.goto(base+'/account/bookings')
    await check('trips-'+width,'.trip-bag')
    await page.goto(base+'/tours/package')
    await page.locator('.partner-button').first().waitFor()
    await page.locator('.inquiry .ask').click()
    const form=page.locator('.inquiry dialog')
    await form.locator('input[autocomplete=given-name]').fill('QA')
    await form.locator('input[type=tel]').fill('+79991234567')
    await form.locator('input[type=checkbox]').check()
    await snapshot('inquiry')
    const sent=page.waitForRequest(r=>r.url().endsWith('/api/commerce/inquiries') && r.method()==='POST')
    await form.locator('.send').click()
    assert.equal((await sent).postDataJSON().offerId,'package')
    await form.getByText('Заявка №42').waitFor()
    await form.getByText('Готово').click()
    const openingPartner=page.waitForRequest(r=>r.url().endsWith('/api/commerce/clicks') && r.method()==='POST')
    await page.locator('.partner-button').first().click()
    const click=(await openingPartner).postDataJSON()
    assert.equal(click.offerId,'package')
    assert.equal(click.partnerId,'travelata')
    await page.waitForURL(fixtures['/api/commerce/clicks'].url)
    await page.getByText('Partner fixture').waitFor()
    await page.goto(base+'/admin/login?redirect=/admin/inquiries')
    await page.locator('.login-card input[autocomplete=username]').fill('qa@example.test')
    await page.locator('.login-card input[type=password]').fill('fixture-only')
    await page.locator('.login-card button').click()
    await page.waitForURL(/admin\/inquiries$/)
    await page.locator('.crm').waitFor()
    await page.locator('.crm .row').first().click()
    const drawer=page.locator('.crm dialog')
    await drawer.getByText('Турист уточняет даты').waitFor()
    await drawer.locator('textarea').fill('Отель согласован')
    await drawer.locator('select[name=outcome]').selectOption('sold')
    const amounts=drawer.locator('input[inputmode=decimal]')
    await amounts.first().fill('150000')
    await amounts.last().fill('7500,25')
    await snapshot('crm')
    const edit=page.waitForRequest(r=>r.url().endsWith('/inquiries/42') && r.method()==='POST')
    await drawer.locator('button[type=submit]').click()
    assert.equal((await edit).postDataJSON().commission,'7500.25')
    await page.getByText("Заявка №42 перенесена в архив.").waitFor()
    if (!mobile) {
      await page.locator('a[href="/admin/telegram"]').first().click()
      await page.locator('.drafts .post').waitFor()
      await snapshot('channel')
    }
    await page.goto(base+'/tours/resort')
    await page.locator('.switcher span').getByText('1 / 5').waitFor()
    await page.locator('.room-row').waitFor()
    await page.locator('.frame img[src*="missing"]').waitFor({state:'detached'})
    await page.locator('.frame img').first().evaluate(img => img.decode())
    await page.waitForFunction(() => document.querySelectorAll('.mosaic .advance-enter-active').length === 0)
    await page.screenshot({path:'journey-shots/resort-'+width+'.png'})
    assert.ok(await page.locator('.section-nav').evaluate(nav=>nav.scrollWidth <= nav.clientWidth + 1))
    assert.ok(await page.locator('.page').evaluate(el=>el.scrollWidth <= el.clientWidth + 2))
    assert.equal(await page.locator('.frame:visible').count(), mobile ? 1 : 4)
    if (mobile) await page.locator('.mobile-booking-bar a').waitFor()
    if (width === 390) {
      const touch = await page.context().newCDPSession(page)
      const point = (x) => [{x,y:200}]
      await touch.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:point(260)})
      await touch.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:point(130)})
      await touch.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]})
      await touch.detach()
      await page.locator('.switcher span').getByText('2 / 5').waitFor()
    } else await page.locator('.switcher button').last().click()
    await page.locator('.view-all').click()
    await page.locator('dialog[open]').waitFor()
    await page.locator('.mobile-booking-bar').waitFor({state:'hidden'})
    await page.keyboard.press('ArrowRight')
    assert.match(await page.locator('dialog header span').textContent(),/3 \/ 5/)
    await page.keyboard.press('Escape')
    await page.locator('dialog[open]').waitFor({state:'hidden'})
    await page.locator('.section-nav [href="#tour-hotel"]').click()
    await page.locator('#tour-hotel button').first().click()
    assert.equal(await page.locator('#tour-hotel .desc').textContent(),offer.description)
    await page.locator('#tour-hotel button').last().click()
    assert.equal(await page.locator('.amenities li').count(),7)
    assert.equal(await page.locator('iframe').count(),0)
    await page.locator('.map-invite button').click()
    assert.match(await page.locator('#tour-location iframe').getAttribute('src'),/openstreetmap/)
    await page.locator('.refresh').click()
    await page.locator('.price-row').getByText('После проверки').waitFor()
    assert.match(await page.locator('.price-value').textContent(),/141\s000/)
    assert.equal(await page.locator('.itinerary').count(),0)
    const chart=page.locator('#tour-prices .price-history')
    const plot=chart.getByRole('slider')
    await plot.scrollIntoViewIfNeeded()
    await plot.press('Home')
    assert.equal(await plot.getAttribute('aria-valuenow'),'1')
    await plot.press('ArrowRight')
    assert.equal(await plot.getAttribute('aria-valuenow'),'2')
    await plot.press('End')
    assert.match(await chart.locator('.focus-price strong').innerText(),/148\s900/)
    await check('prices-'+width,'#tour-prices')
    if(mobile) await plot.tap({position:{x:5,y:30}})
    else await plot.hover({position:{x:5,y:30}})
    assert.equal(await plot.getAttribute('aria-valuenow'),'1')
    await chart.locator('summary').click()
    assert.equal(await chart.locator('li').count(),8)
    await page.locator('.radar-toggle').click()
    await page.locator('#tour-watch select').waitFor()
    await page.goto(base+'/tours/minimal')
    await page.locator('.mosaic[data-count="1"]').waitFor()
    assert.equal(await page.locator('.itinerary,.switcher,.refresh,#tour-location').count(),0)
    assert.equal(await page.locator('.categories li').count(),1)
    if(mobile) {
      await page.locator('.mobile-booking-bar button').tap()
      await page.locator('#tour-booking:focus').waitFor()
    }
    await page.goto(base+'/tours/fixture')
    await page.locator('.gallery .empty').waitFor()
    const stub=page.locator('.handle')
    await stub.waitFor()
    await page.evaluate(()=>document.querySelector('.itinerary').scrollIntoView({block:'center',behavior:'instant'}))
    await check('flight-'+width,'.itinerary')
    if(width===390) await stub.tap()
    else if(width===320) await stub.press('Enter')
    else {
      const box=await stub.boundingBox()
      await page.mouse.move(box.x+12,box.y+55)
      await page.mouse.down()
      await page.mouse.move(box.x+29,box.y+55,{steps:5})
      await page.mouse.up()
      assert.equal(await stub.getAttribute('aria-expanded'),'false')
      await page.mouse.move(box.x+12,box.y+55)
      await page.mouse.down()
      await page.mouse.move(box.x+86,box.y+55,{steps:10})
      await page.mouse.up()
    }
    await page.locator('.handle[aria-expanded=true]').waitFor()
    await check('flight-open-'+width,'.itinerary')
    await stub.press('Space')
    await page.locator('.handle[aria-expanded=false]').waitFor()
    await stub.press('Enter')
    await page.locator('.handle[aria-expanded=true]').waitFor()
    if(width!==320) {
      await page.goto(base+'/booking/fixture')
      await check('booking-'+width,'.layout')
      await page.goto(base+'/payment/return/fixture')
      await check('payment-'+width,'.shell')
    }
  }
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  server.kill()
}
