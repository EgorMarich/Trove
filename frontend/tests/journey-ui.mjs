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
const fixtures = {
  '/api/auth/me':{user:{id:'fixture',firstName:'Егор',lastName:'Маричев',email:'traveller@example.test'}},
  '/api/me/personalization':{favorites:['a','b'],preferences:{destinations:[]},viewed:[],savedSearches:
    ['Анталья','Дубай','Пхукет'].map((name,i)=>({name,id:String(i),params:{guests:2,departure:'Москва',dateFrom:'2027-05-10'}}))},
  '/api/me/loyalty':{item:{bookingsCount:3,label:'Путешественник',personalDiscountPercent:5,totalSavings:24000,nextLevelBookings:4}},
  '/api/me/radar':{items:[{}],unread:2},
  '/api/telegram/status':{enabled:true},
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
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.setDefaultTimeout(7500)
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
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
    await page.goto(base+'/account/bookings')
    await check('trips-'+width,'.trip-bag')
    await page.goto(base+'/tours/fixture')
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
