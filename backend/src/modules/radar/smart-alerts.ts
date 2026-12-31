import {createHash, randomBytes} from 'node:crypto'
import type {PoolClient} from 'pg'
import {query, withTransaction} from '../../infrastructure/database/client'
import {mailMode, sendTextMail} from '../communications/mail'
import {telegramConfig} from '../telegram/config'
import {botRequest} from '../telegram/bot-api'

const wording = {
  telegram:'Сообщать в Telegram о новых турах по этой подписке.',
  email:'Получать на почту новые туры по этой подписке.',
}
type Channel = keyof typeof wording
const token = () => randomBytes(32).toString('base64url')
const hash = (value:string) => createHash('sha256').update(value).digest('hex')
const link = (action:string,value:string) =>
  new URL(process.env.FRONTEND_ORIGIN || 'http://localhost:3000').origin+'/mail-preferences#smart=1&'+action+'='+value

export function channels() {
  return {
    telegram:process.env.SMART_TELEGRAM_ENABLED==='true' && Boolean(telegramConfig()),
    email:process.env.SMART_EMAIL_ENABLED==='true' && mailMode()!=='off',
  }
}

export async function preferences(user:string,search:string,change?:{channel:Channel; enabled:boolean; revision:string}) {
  const available=channels()
  const bot=telegramConfig()?.botId
  const result=await withTransaction(async db=>{
    const account=(await db.query(`SELECT u.email,u.email_verified_at FROM users u
      JOIN smart_searches s ON u.id=s.user_id WHERE u.id=$1 AND s.id=$2 AND u.status='active' FOR UPDATE OF u,s`,[user,search])).rows[0]
    if (!account) return null
    const contact=(await db.query(`SELECT c.* FROM telegram_contacts c JOIN telegram_identities i USING(bot_id,telegram_user_id)
      WHERE i.user_id=$1 AND i.bot_id=$2 FOR UPDATE OF c`,[user,bot])).rows[0]
    const destination={
      email:account.email_verified_at ? account.email : null,
      telegram:contact?.reachable ? bot+':'+contact.telegram_user_id : null,
    }
    const rows=(await db.query('SELECT * FROM smart_grants WHERE search_id=$1 AND revoked_at IS NULL ORDER BY channel FOR UPDATE',[search])).rows
    const revision=rows.map(r=>r.id+(r.confirmed_at?'y':'n')).join('.')
    function state(channel:Channel) {
      const row=rows.find(r=>r.channel===channel)
      if (!row) return 'off'
      if (row.destination!==destination[channel] || row.wording!==wording[channel] ||
          (channel==='telegram' && contact?.notifications_paused)) return 'stale'
      return row.confirmed_at?'on':'pending'
    }
    if (!change) return {view:{revision,wording,available,linked:{email:!!destination.email,telegram:!!destination.telegram},
      email:state('email'),telegram:state('telegram')}}
    const {channel,enabled}=change
    if (revision!==change.revision) return null
    if (enabled && (!available[channel] || !destination[channel] || state(channel)==='on')) return null
    const current=rows.find(r=>r.channel===channel)
    if (enabled && current && Date.now()-current.requested_at.getTime()<60000) return null
    if (current) await db.query('UPDATE smart_grants SET revoked_at=now() WHERE id=$1',[current.id])
    if (!enabled) return {saved:true}
    const confirm=token(), revoke=token()
    const {rows:[grant]}=await db.query(`INSERT INTO smart_grants(search_id,channel,destination,wording,confirmed_at,confirm_hash,revoke_hash)
      VALUES($1,$2,$3,$4,CASE WHEN $2='telegram' THEN now() END,$5,$6) RETURNING id`,
      [search,channel,destination[channel],wording[channel],channel==='email'?hash(confirm):null,channel==='email'?hash(revoke):null])
    if (channel==='telegram') {
      await db.query('UPDATE telegram_contacts SET notifications_paused=false WHERE bot_id=$1 AND telegram_user_id=$2',[bot,contact.telegram_user_id])
      return {saved:true}
    }
    return {mail:{id:grant.id,email:String(account.email),confirm,revoke}}
  })
  if (!result) return null
  if (result.mail) {
    const job=result.mail
    try {
      await sendTextMail(job.email,'Trove · Подтвердите уведомления «Поймать тур»',
        ['Подтвердите уведомления об этой подборке в течение 24 часов.',link('confirm',job.confirm),
         'Если вы не отправляли запрос, проигнорируйте письмо или отмените подписку.',link('unsubscribe',job.revoke)].join('\r\n\r\n'))
    } catch {
      await query('UPDATE smart_grants SET revoked_at=now() WHERE id=$1 AND confirmed_at IS NULL',[job.id])
      throw new Error('SMART_MAIL_FAILED')
    }
    return {pending:true}
  }
  return result.view ?? {saved:true}
}

export async function smartMailAction(action:'confirm'|'unsubscribe',value:string) {
  const digest=hash(value)
  const result=action==='confirm'
    ? await query(`UPDATE smart_grants g SET confirmed_at=now(),confirm_hash=NULL FROM smart_searches s,users u
        WHERE g.confirm_hash=$1 AND g.channel='email' AND g.revoked_at IS NULL AND g.confirmed_at IS NULL
          AND g.requested_at>now()-interval '24 hours' AND g.wording=$2 AND g.search_id=s.id AND s.user_id=u.id
          AND u.status='active' AND u.email_verified_at IS NOT NULL AND u.email=g.destination`,[digest,wording.email])
    : await query(`UPDATE smart_grants SET revoked_at=now() WHERE channel='email' AND revoked_at IS NULL
        AND (revoke_hash=$1 OR id IN (SELECT grant_id FROM smart_deliveries WHERE revoke_hash=$1))`,[digest])
  return !!result.rowCount
}

export async function enqueueSmart(db:PoolClient,batch:string) {
  const enabled=channels()
  if (!enabled.email && !enabled.telegram) return
  await db.query(`INSERT INTO smart_deliveries(grant_id,batch)
    SELECT g.id,$1 FROM smart_grants g WHERE g.revoked_at IS NULL AND g.confirmed_at<=now()
      AND ((g.channel='email' AND $2) OR (g.channel='telegram' AND $3))
      AND EXISTS(SELECT FROM smart_hits h WHERE h.search_id=g.search_id AND h.first_batch=$1)
    ON CONFLICT DO NOTHING`,[batch,enabled.email,enabled.telegram])
}

// A lost response can mean a provider accepted the message. Do not retry uncertain sends.
export async function sendSmart(send=botRequest) {
  const enabled=channels()
  await query("UPDATE smart_deliveries SET state='uncertain' WHERE state='sending' AND due_at<now()")
  const revoke=token()
  const job=(await query(`WITH pick AS (
    SELECT d.id FROM smart_deliveries d WHERE state='pending' AND due_at<=now()
    ORDER BY due_at,id LIMIT 1 FOR UPDATE SKIP LOCKED)
    UPDATE smart_deliveries SET state='sending',attempts=attempts+1,due_at=now()+interval '60 seconds',
      revoke_hash=$1 WHERE id IN (SELECT id FROM pick) RETURNING id,attempts`,[hash(revoke)])).rows[0]
  if (!job) return false
  const config=telegramConfig()
  const rows=(await query(`SELECT g.channel,g.wording,g.destination,c.chat_id,c.last_update_id,h.offer,h.fingerprint,
      s.criteria->>'departure' AS departure, s.criteria->>'adults' AS adults
    FROM smart_deliveries d JOIN smart_grants g ON g.id=d.grant_id JOIN smart_searches s ON s.id=g.search_id
    JOIN smart_hits h ON h.search_id=s.id AND h.first_batch=d.batch
    JOIN users u ON u.id=s.user_id AND u.status='active'
    LEFT JOIN telegram_identities i ON i.user_id=u.id AND i.bot_id=$2
    LEFT JOIN telegram_contacts c ON c.telegram_user_id=i.telegram_user_id AND c.bot_id=i.bot_id
    WHERE d.id=$1 AND d.state='sending' AND g.revoked_at IS NULL AND g.confirmed_at IS NOT NULL
      AND d.created_at>now()-interval '6 hours' AND h.read_at IS NULL
      AND h.offer->>'date' > to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')
      AND ((g.channel='email' AND g.destination=u.email AND u.email_verified_at IS NOT NULL)
        OR (g.channel='telegram' AND g.destination=i.bot_id||':'||i.telegram_user_id AND c.reachable AND NOT c.notifications_paused))
    ORDER BY (h.offer->>'amount')::numeric LIMIT 3`,[job.id,config?.botId])).rows
  const first=rows[0]
  const channel=first?.channel as Channel
  let state='cancelled'
  if (first && enabled[channel] && first.wording===wording[channel]) {
    const title='Trove · Новые туры по вашей подписке'
    const text=[title,first.departure+' · взрослых '+first.adults,...rows.map(({offer:o})=>
      [o.country,o.hotel+' '+o.stars+'★',o.date.split('-').reverse().join('.'),o.nights+' ноч.',o.meal,
       Number(o.amount).toLocaleString('ru-RU')+' ₽ за всех',
       o.drop ? 'На '+String(o.drop).replace('.',',')+'% дешевле прошлой цены' : '',
       o.low ? 'Минимум за период наблюдений (до 30 дней)' : ''].filter(Boolean).join(' · ').replace(/[\r\n]/g,' ')),
      'Цена на момент поиска. Проверьте стоимость и наличие в Радаре.'].join('\n\n')
    if (channel==='email') {
      try {
        const url=new URL('/account/radar',process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
        await sendTextMail(first.destination,title,text+'\n'+url.href+'\n\nОтключить письма по этой подписке:\n'+link('unsubscribe',revoke))
        state='sent'
      } catch { state='uncertain' }
    } else if (config) {
      const buttons=rows.flatMap(({offer,fingerprint},i)=>offer.offerId ? [[{
        text:(i+1)+'. '+String(offer.hotel).replace(/[\r\n]/g,' ').slice(0,40)+' · '+Number(offer.amount).toLocaleString('ru-RU')+' ₽',
        web_app:{url:config.miniAppUrl+'/tours/'+encodeURIComponent(offer.offerId)+'?radar='+encodeURIComponent(fingerprint)},
      }]] : [])
      buttons.push([{text:'Открыть Радар',web_app:{url:config.miniAppUrl+'/radar'}}])
      const result=await send(config,'sendMessage',{chat_id:first.chat_id,text:text+'\n\nОтключить уведомления — /stop',
        link_preview_options:{is_disabled:true},
        reply_markup:{inline_keyboard:buttons}})
      if (!result.ok && result.status===429 && result.retryAfter && job.attempts<3) {
        await query(`UPDATE smart_deliveries SET state='pending',due_at=now()+$2::int*interval '1 second'
          WHERE id=$1 AND state='sending'`,[job.id,Math.min(21600,Math.max(1,result.retryAfter))])
        return true
      }
      if (!result.ok && result.status===403) await query(`UPDATE telegram_contacts SET reachable=false
        WHERE bot_id=$1 AND chat_id=$2 AND last_update_id=$3`,[config.botId,first.chat_id,first.last_update_id])
      state=result.ok?'sent':result.status>=400 && result.status<500?'failed':'uncertain'
    }
  }
  await query("UPDATE smart_deliveries SET state=$2 WHERE id=$1 AND state='sending'",[job.id,state])
  return true
}
