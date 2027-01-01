import test from 'node:test'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { createHmac, randomInt, randomUUID } from 'node:crypto'

if (process.env.NODE_ENV !== 'test' || process.env.TROVE_DISPOSABLE_TEST_DB !== 'true'
  || !process.env.DATABASE_URL || !process.env.REDIS_URL || process.env.PAYMENT_PROVIDER !== 'disabled') throw new Error('DISPOSABLE_TEST_DATABASE_REQUIRED')
const botId = String(randomInt(100_000_000, 999_999_999))
const token = botId + ':fixture_not_a_real_bot_token_123456'
const secret = 'fixture_webhook_secret_' + randomUUID()
const origin = 'https://trove.example.test'
Object.assign(process.env, {
  TELEGRAM_ENABLED: 'true', TELEGRAM_BOT_TOKEN: token, TELEGRAM_BOT_USERNAME: 'TroveFixtureBot',
  TELEGRAM_WEBHOOK_SECRET: secret, FRONTEND_ORIGIN: origin,
})
const { default: app } = await import('../index')
const { query, closeDatabase } = await import('../infrastructure/database/client')
const { closeRedis } = await import('../infrastructure/redis/client')
const { authRepository } = await import('../modules/auth/repository')
const { hashPassword } = await import('../modules/security/crypto')
const ids: string[] = []
function browser() {
  const jar = new Map<string, string>()
  return async (url: string, method = 'GET', body?: unknown, extra: Record<string, string> = {}) => {
    const headers = new Headers({ origin, ...extra })
    if (jar.size) headers.set('cookie', [...jar].map(([k,v])=>k+'='+v).join('; '))
    if (jar.has('trove_csrf') && !headers.has('X-CSRF-Token')) headers.set('X-CSRF-Token', jar.get('trove_csrf')!)
    if (body !== undefined) headers.set('content-type', 'application/json')
    const response = await app.request(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(';',1)[0], i = pair.indexOf('=')
      if (i > 0) jar.set(pair.slice(0,i), pair.slice(i+1))
    }
    return { status: response.status, body: await response.json() as any }
  }
}
function initData(id: number) {
  const data = { auth_date: String(Math.floor(Date.now()/1000)), query_id: randomUUID(), user: JSON.stringify({ id, first_name: 'Fixture' }) }
  const key = createHmac('sha256','WebAppData').update(token).digest()
  const check = Object.entries(data).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => k+'='+v).join('\n')
  return new URLSearchParams({ ...data, hash: createHmac('sha256',key).update(check).digest('hex') }).toString()
}
test('Telegram identity, two-sided linking, webhook deduplication and restricted sessions', async () => {
  const user = await authRepository.createUser({ firstName: 'Fixture', email: 'tg-'+randomUUID()+'@example.test', passwordHash: await hashPassword('fixture-password'), status: 'active', marketingEmailConsent: false, marketingSmsConsent: false })
  ids.push(user.id)
  try {
    const tgId = randomInt(10000000, 99999999)
    const account = browser()
    const guest = browser()
    const webhook = browser()
    const auth = (client: ReturnType<typeof browser>, proof: string, create = false) => client('/api/auth/telegram/login','POST',{initData:proof,create})
    const update = (id: number, text: string) => ({update_id:id,message:{text,from:{id:tgId,first_name:'Fixture'},chat:{id:tgId,type:'private'}}})
    const deliver = (body: unknown, key = secret) => webhook('/api/telegram/webhook','POST',body,{'X-Telegram-Bot-Api-Secret-Token':key})
    assert.equal((await guest('/api/telegram/status')).body.enabled,true)
    assert.equal((await auth(guest,initData(tgId))).body.error,'ACCOUNT_NOT_LINKED')
    assert.equal((await account('/api/auth/login','POST',{identifier:user.email,password:'fixture-password'})).status,200)
    const searches = '/api/me/saved-searches'
    assert.equal((await guest(searches)).status,401)
    const saved = await account(searches,'POST',{name:'Анталья',params:{priceTo:'120000',countryIds:'1'}})
    assert.equal(saved.status,201)
    assert.equal((await account(searches)).body.items[0].params.priceTo,'120000')
    assert.equal((await query('SELECT id FROM trove_saved_searches WHERE user_id=$1',[user.id])).rows[0].id,saved.body.item.id)
    const endpoint = '/api/me/notification-choices'
    assert.equal((await guest(endpoint)).status,401)
    assert.equal((await account(endpoint+'?watch=unknown')).status,409)
    await query('UPDATE users SET email_verified_at=now() WHERE id=$1',[user.id])
    const read = async () => (await account(endpoint)).body
    const initial = await read()
    assert.equal(initial.selected.advertising,false)
    const choice = (revision:string,changes:Record<string,boolean>) =>
      account(endpoint,'PATCH',{version:initial.version,revision,source:'account',changes})
    assert.equal((await choice(initial.revision,{advertising:true})).status,409)
    const yes = {advertising:true,processing:true}
    assert.equal((await choice(initial.revision,yes)).status,200)
    const activeChoices = await read()
    assert.equal(activeChoices.selected.advertising,true)
    assert.equal((await choice(activeChoices.revision,{advertising:false,processing:false})).status,200)
    assert.equal((await choice(initial.revision,yes)).status,409)
    assert.equal((await read()).selected.advertising,false)
    assert.equal((await query('SELECT id FROM notification_choices WHERE user_id=$1',[user.id])).rowCount,4)
    const dir = await mkdtemp(join(tmpdir(),'trove-mail-'))
    process.env.TROVE_MAIL_MODE='file'
    process.env.TROVE_MAIL_DIR=dir
    try {
      assert.equal((await choice((await read()).revision,yes)).status,200)
      const request = async () => (await account('/api/me/email-confirmation','POST')).body.status
      assert.equal(await request(),'sent')
      assert.equal(await request(),'unavailable')
      const files = await readdir(dir)
      assert.equal(files.length,1)
      const mail = await readFile(join(dir,files[0]),'utf8')
      const confirm = mail.match(/#confirm=([A-Za-z0-9_-]+)/)![1]
      const unsubscribe = mail.match(/#unsubscribe=([A-Za-z0-9_-]+)/)![1]
      const apply = async (action:string,token:string) =>
        (await browser()('/api/email-action','POST',{action,token})).body.ok
      assert.equal((await read()).confirmed,false)
      assert.equal(await apply('confirm',unsubscribe),false)
      await query("UPDATE email_confirmations SET expires_at=now()-interval '1 minute' WHERE user_id=$1",[user.id])
      assert.equal(await apply('confirm',confirm),false)
      await query("UPDATE email_confirmations SET expires_at=now()+interval '1 minute' WHERE user_id=$1",[user.id])
      assert.equal(await apply('confirm',confirm),true)
      assert.equal(await apply('confirm',confirm),false)
      assert.equal((await read()).confirmed,true)
      assert.equal(await apply('unsubscribe',unsubscribe),true)
      assert.equal((await read()).selected.advertising,false)
      assert.equal(await apply('unsubscribe',unsubscribe),false)
    } finally {
      process.env.TROVE_MAIL_MODE='off'
      await rm(dir,{recursive:true,force:true})
    }
    assert.equal((await account('/api/auth/telegram/link/start','POST',{password:'incorrect'})).status,401)
    const generated = await account('/api/auth/telegram/link/start','POST',{password:'fixture-password'})
    assert.equal(generated.status,200)
    const code = new URL(generated.body.url).searchParams.get('start')!
    const linkId = generated.body.id
    assert.equal((await account('/api/auth/telegram/link/confirm','POST',{id:linkId})).status,409)
    assert.equal((await deliver(update(1,'/start '+code),'wrong')).status,404)
    assert.equal((await account('/api/auth/telegram/link/status?id='+linkId)).body.state,'pending')
    assert.equal((await deliver(update(1,'/start '+code))).status,200)
    assert.equal((await deliver(update(1,'/start '+code))).status,200)
    assert.equal((await query('SELECT count(*)::int AS n FROM telegram_outbox WHERE bot_id=$1',[botId])).rows[0].n,1)
    assert.equal((await account('/api/auth/telegram/link/status?id='+linkId)).body.state,'claimed')
    assert.equal((await auth(guest,initData(tgId),true)).body.error,'TELEGRAM_LINK_CONFLICT')
    assert.equal((await account('/api/auth/telegram/link/confirm','POST',{id:linkId})).status,200)
    const watchId = randomUUID()
    await query(`INSERT INTO radar_watches(id,user_id,fingerprint,provider_id,offer_id,snapshot,mode,currency,basis,
      initial_price,last_price,alert_anchor,threshold,departure_on,last_observed_at)
      VALUES($1,$2,$1,'sletat','fixture','{}','observed','RUB','full',100,100,100,5,current_date+30,now())`,[watchId,user.id])
    const watchUrl = endpoint+'?watch='+watchId
    const form = (await account(watchUrl)).body
    assert.equal(form.selected.priceTelegram,false)
    assert.equal((await account(watchUrl,'PATCH',{version:form.version,revision:form.revision,source:'tour',
      changes:{priceEmail:true,priceTelegram:true}})).status,200)
    assert.equal((await account(watchUrl)).body.selected.priceTelegram,true)
    assert.equal((await read()).selected.advertising,false)
    process.env.TELEGRAM_RADAR_ENABLED='true'
    const { recordObserved } = await import('../modules/radar/repository')
    const { sendRadar } = await import('../modules/telegram/radar-alerts')
    const { telegramConfig } = await import('../modules/telegram/config')
    const config = telegramConfig()!
    const { sendSmart }=await import('../modules/radar/smart-alerts')
    const { refreshSmart }=await import('../modules/radar/smart')
    const matches:any[]=[]
    const resolve='/api/me/radar/resolve'
    let openBody={id:'',key:''}
    const sendMatches=()=>sendSmart(async (_,method,body)=>{
      assert.equal(method,'sendMessage')
      matches.push(body)
      return {ok:true,result:{message_id:1234}}
    })
    const departureDate=new Date(Date.now()+14*86400000).toISOString().slice(0,10)
    const selection=await account('/api/me/smart-searches','POST',{
      countries:['Турция'],departure:'Москва',from:departureDate,to:departureDate,
      min:7,max:10,adults:2,budget:150000,stars:4,allInclusive:true})
    const alerts='/api/me/smart-searches/'+selection.body.id+'/alerts'
    const settings=async()=>(await account(alerts)).body
    const enable=async(channel:string)=>account(alerts,'PATCH',{revision:(await settings()).revision,channel,enabled:true})
    const collect=async(n:number)=>{
      await query('UPDATE radar_sletat_gate SET available_at=now()')
      await query('UPDATE smart_jobs SET due_at=now() WHERE search_id=$1',[selection.body.id])
      const result=await refreshSmart({smartSearch:async()=>({page:1,hasMore:false,requestId:n,
        items:[1,2].map(k=>({id:'sletat-'+n+'-'+k,providerOfferId:n+':'+k,hotelId:'33',hotel:'Test '+k,
          destination:'Турция',city:'Анталья',departure:'Москва',inventory:'package',room:'Standard',
          duration:7,adults:2,children:0,currency:'RUB',priceCurrencyConfirmed:true,fullPrice:100000,
          price:95000,departureDate,tags:['5*'],meal:'AI',priceUpdatedAt:new Date().toISOString()} as any))})})
      assert.equal(result?.matches,2)
    }
    const smartDir=await mkdtemp(join(tmpdir(),'trove-smart-'))
    Object.assign(process.env,{SMART_TELEGRAM_ENABLED:'true',SMART_EMAIL_ENABLED:'true',TROVE_MAIL_MODE:'file',TROVE_MAIL_DIR:smartDir})
    try {
      assert.equal((await browser()(alerts)).status,401)
      assert.equal((await settings()).email,'off')
      await collect(1)
      assert.equal(await sendMatches(),false)
      assert.equal((await enable('email')).status,200)
      assert.equal((await settings()).email,'pending')
      await collect(2)
      assert.equal(await sendMatches(),false)
      const firstMail=(await readdir(smartDir))[0]
      const raw=await readFile(join(smartDir,firstMail),'utf8')
      const confirmToken=raw.match(/smart=1&confirm=([A-Za-z0-9_-]+)/)![1]
      const useLink=async(action:string,token:string)=>(await browser()('/api/email-action','POST',{action,token,smart:true})).body.ok
      assert.equal(await useLink('confirm',confirmToken),true)
      assert.equal(await useLink('confirm',confirmToken),false)
      assert.equal((await settings()).email,'on')
      assert.equal((await enable('telegram')).status,200)
      assert.equal((await settings()).telegram,'on')
      const {saveOfferPrices}=await import('../modules/radar/offer-prices')
      const {sletatCandidate:makeQuote}=await import('../modules/radar/model')
      await saveOfferPrices([makeQuote({id:'sletat-3-1',providerOfferId:'3:1',hotelId:'33',hotel:'Test 1',
        destination:'Турция',city:'Анталья',departure:'Москва',inventory:'package',room:'Standard',
        duration:7,adults:2,children:0,currency:'RUB',priceCurrencyConfirmed:true,fullPrice:125000,
        price:95000,departureDate,tags:['5*'],meal:'AI',priceUpdatedAt:new Date(Date.now()-86400000).toISOString()} as any)!])
      await collect(3)
      await Promise.all([sendMatches(),sendMatches(),sendMatches()])
      assert.equal(matches.length,1)
      assert.equal(matches[0].chat_id,String(tgId))
      const buttons=matches[0].reply_markup.inline_keyboard
      assert.equal(buttons.length,3)
      assert.equal(buttons[2][0].web_app.url,origin+'/telegram/radar')
      const url=new URL(buttons[0][0].web_app.url)
      assert.match(url.pathname,/^\/telegram\/tours\/sletat-3-[12]$/)
      openBody={id:url.pathname.split('/').at(-1)!,key:url.searchParams.get('radar')!}
      assert.match(openBody.key,/^[a-f0-9]{64}$/)
      assert.equal((await guest(resolve,'POST',openBody)).status,401)
      assert.equal((await account(resolve,'POST',{...openBody,key:'unknown'})).status,400)
      assert.equal((await account(resolve,'POST',{...openBody,id:'sletat-55'})).status,404)
      assert.equal((await account('/api/admin/telegram/drafts')).status,401)
      const {providerById}=await import('../modules/providers')
      const provider=providerById('sletat') as any
      const recent=provider.recentPackages,restore=provider.restorePackage
      const exactOffer={id:openBody.id,providerOfferId:'3:'+openBody.id.slice(-1),hotelId:'33',hotel:'Test '+openBody.id.slice(-1),
        destination:'Турция',city:'Анталья',departure:'Москва',inventory:'package',room:'Standard',
        duration:7,adults:2,children:0,currency:'RUB',priceCurrencyConfirmed:true,fullPrice:99000,
        price:95000,departureDate,tags:['5*'],meal:'AI',priceUpdatedAt:new Date().toISOString()}
      try {
        provider.recentPackages=()=>[{...exactOffer,room:'Other'}]
        Object.defineProperty(provider,'enabled',{value:true,configurable:true})
        provider.restorePackage=async(params:any,nights:number,hotelId:string,exact:any)=>{
          assert.equal(params.dateFrom,departureDate)
          assert.equal(hotelId,'33')
          assert.equal(nights,7)
          assert.equal(exact({...exactOffer,meal:'BB'}),false)
          assert.equal(exact(exactOffer),true)
          return exactOffer
        }
        const opened=await account(resolve,'POST',openBody)
        assert.equal(opened.status,200)
        assert.equal(opened.body.previous,100000)
        assert.equal(opened.body.item.fullPrice,99000)
        provider.restorePackage=async()=>({...exactOffer,adults:3})
        assert.equal((await account(resolve,'POST',openBody)).status,404)
      } finally {
        provider.recentPackages=recent
        provider.restorePackage=restore
        delete provider.enabled
      }
      assert.match(matches[0].text,/Test 1/)
      assert.match(matches[0].text,/Test 2/)
      const files=await readdir(smartDir)
      assert.equal(files.length,2)
      const digest=await readFile(join(smartDir,files.find(f=>f!==firstMail)!),'utf8')
      assert.match(digest,/Test 2/)
      assert.match(digest,/20%/)
      assert.match(matches[0].text,/20%/)
      await collect(3)
      assert.equal(await sendMatches(),false)
      await collect(4)
      await account('/api/me/smart-searches/'+selection.body.id,'POST')
      await sendMatches()
      await sendMatches()
      assert.equal(matches.length,1)
      assert.equal((await readdir(smartDir)).length,2)
      await collect(5)
      const revoke=digest.match(/smart=1&unsubscribe=([A-Za-z0-9_-]+)/)![1]
      assert.equal(await useLink('unsubscribe',revoke),true)
      assert.equal((await settings()).email,'off')
      assert.equal((await read()).selected.advertising,false)
    } finally {
      process.env.TROVE_MAIL_MODE='off'
      await rm(smartDir,{recursive:true,force:true})
    }
    const observed = (amount:number, offset:number) => recordObserved([{
      amount, fingerprint:watchId, observedAt:new Date(Date.now()+offset*1000).toISOString(),
      providerId:'sletat',offerId:'fixture',mode:'observed',currency:'RUB',basis:'full',
      snapshot:{hotel:'Example',destination:'Antalya',city:'',departureDate:'',duration:7,departure:'',adults:2,children:0,meal:'',room:''},
    }])
    const sent: any[] = []
    const flush = () => sendRadar(config,async (_,method,body)=>{
      assert.equal(method,'sendMessage')
      sent.push(body)
      return {ok:true,result:{message_id:123}}
    })
    await observed(98,1)
    await flush()
    assert.equal(sent.length,0)
    await observed(90,2)
    await observed(90,3)
    await Promise.all([flush(),flush()])
    assert.equal(sent.length,1)
    assert.equal(sent[0].chat_id,String(tgId))
    assert.match(sent[0].text,/100.*→.*90/)
    assert.equal(sent[0].reply_markup.inline_keyboard[0][0].web_app.url,origin+'/telegram/tours/fixture?radar='+watchId)
    await observed(80,4)
    await observed(85,5)
    await flush()
    assert.equal(sent.length,1)
    await observed(70,6)
    await sendRadar(config,async ()=>({ok:false,status:429,retryAfter:30}))
    const pending = async () => (await query("SELECT attempts FROM telegram_radar_queue WHERE bot_id=$1 AND state='pending'",[botId])).rows
    assert.deepEqual(await pending(),[{attempts:1}])
    const proof = initData(tgId)
    assert.equal((await auth(guest,proof)).body.user.id,user.id)
    assert.equal((await guest('/api/auth/me')).body.user.id,user.id)
    assert.equal((await auth(guest,initData(tgId))).body.user.id,user.id)
    assert.equal((await auth(guest,initData(tgId+1))).body.error,'ACTIVE_SESSION')
    assert.equal((await auth(browser(),proof)).body.error,'TELEGRAM_INIT_DATA_USED')
    assert.equal((await guest('/api/admin/commerce')).status,401)
    await query("UPDATE users SET role='admin' WHERE id=$1",[user.id])
    assert.equal((await guest('/api/auth/me')).body.user,null)
    assert.equal((await guest('/api/admin/commerce')).status,401)
    assert.equal((await auth(browser(),initData(tgId))).status,403)
    assert.equal((await deliver(update(2,'/stop'))).status,200)
    const contact = (await query('SELECT reachable,notifications_paused FROM telegram_contacts WHERE bot_id=$1 AND telegram_user_id=$2',[botId,String(tgId)])).rows[0]
    assert.equal(contact.notifications_paused,true)
    assert.equal((await settings()).telegram,"off")
    assert.equal(await sendMatches(),false)
    assert.equal(matches.length,1)
    assert.deepEqual(await pending(),[])
    await flush()
    assert.equal(sent.length,1)
    const latest = (await query(`SELECT DISTINCT ON (purpose) purpose,granted FROM notification_choices
      WHERE user_id=$1 AND scope=$2 ORDER BY purpose,id DESC`,[user.id,watchId])).rows
    assert.deepEqual(latest.map(r=>[r.purpose,r.granted]),[['priceEmail',true],['priceTelegram',false]])
    const newId = randomInt(100000000, 999999999)
    const otherAccount = browser()
    const created = await auth(otherAccount,initData(newId),true)
    assert.equal(created.status,200)
    assert.equal((await otherAccount(resolve,'POST',openBody)).status,404)
    assert.equal((await otherAccount('/api/admin/telegram/drafts')).status,401)
    ids.push(created.body.user.id)
    assert.deepEqual((await otherAccount(searches)).body.items,[])
    assert.equal((await otherAccount(searches+'/'+saved.body.item.id,'DELETE')).status,404)
    assert.equal(created.body.user.role,'user')
    assert.equal(created.body.user.marketingEmailConsent,false)
    assert.equal(created.body.user.email,undefined)
    assert.equal(created.body.user.passwordHash,undefined)
  } finally {
    await query('DELETE FROM telegram_webhook_updates WHERE bot_id=$1',[botId])
    await query('DELETE FROM telegram_contacts WHERE bot_id=$1',[botId])
    await query('DELETE FROM telegram_init_proofs WHERE bot_id=$1',[botId])
    // Password login writes audit events referencing the fixture user.
    await query('DELETE FROM audit_events WHERE user_id=ANY($1::text[])',[ids])
    await query('DELETE FROM users WHERE id=ANY($1::text[])',[ids])
    await Promise.allSettled([closeDatabase(),closeRedis()])
  }
})
