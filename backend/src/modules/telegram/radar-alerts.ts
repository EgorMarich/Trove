import type { PoolClient } from 'pg'
import { query } from '../../infrastructure/database/client'
import { version } from '../communications/mail'
import { telegramConfig, type TelegramConfig } from './config'
import { botRequest } from './bot-api'

export function radarEnabled() {
  return process.env.TELEGRAM_RADAR_ENABLED === 'true' && process.env.TELEGRAM_ENABLED === 'true'
}

// Called inside the price observation transaction. No historic backfill.
export async function enqueueRadar(db: PoolClient, point: string) {
  if (!radarEnabled()) return
  const config = telegramConfig()
  if (!config) return
  await db.query(`INSERT INTO telegram_radar_queue(point_id,grant_id,bot_id)
    SELECT p.id,g.id,i.bot_id FROM radar_price_points p
    JOIN radar_watches w ON w.id=p.watch_id
    JOIN telegram_identities i ON i.user_id=w.user_id AND i.bot_id=$2
    JOIN telegram_contacts c USING(bot_id,telegram_user_id)
    JOIN LATERAL (
      SELECT * FROM notification_choices WHERE user_id=w.user_id AND scope=w.id
        AND purpose='priceTelegram' ORDER BY id DESC LIMIT 1
    ) g ON true
    WHERE p.id=$1 AND p.alert_from IS NOT NULL AND g.granted AND g.version=$3
      AND g.destination=i.bot_id||':'||i.telegram_user_id AND c.reachable AND NOT c.notifications_paused
    ON CONFLICT DO NOTHING`, [point,config.botId,version])
}

export async function sendRadar(config: TelegramConfig, send = botRequest) {
  if (!radarEnabled()) return
  await query("UPDATE telegram_radar_queue SET state='uncertain' WHERE bot_id=$1 AND state='sending' AND lease_until<now()", [config.botId])
  const job = (await query(`WITH pick AS (
      SELECT point_id FROM telegram_radar_queue WHERE bot_id=$1 AND state='pending' AND due_at<=now()
      ORDER BY due_at,point_id FOR UPDATE SKIP LOCKED LIMIT 1
    ) UPDATE telegram_radar_queue q SET state='sending',lease_until=now()+interval '60 seconds',attempts=attempts+1
      FROM pick WHERE q.point_id=pick.point_id RETURNING q.point_id,q.attempts`,[config.botId])).rows[0]
  if (!job) return
  // Re-read consent, current price, account and bot binding after each claim, including retries.
  const row = (await query(`SELECT c.chat_id,c.last_update_id,p.alert_from,p.amount,w.currency,w.snapshot,w.offer_id,w.provider_id,w.id AS watch_id
    FROM telegram_radar_queue q JOIN radar_price_points p ON p.id=q.point_id
    JOIN radar_watches w ON w.id=p.watch_id
    JOIN users u ON u.id=w.user_id AND u.status='active'
    JOIN telegram_identities i ON i.user_id=u.id AND i.bot_id=q.bot_id
    JOIN telegram_contacts c ON c.bot_id=i.bot_id AND c.telegram_user_id=i.telegram_user_id
    JOIN notification_choices g ON g.id=q.grant_id AND g.user_id=u.id AND g.scope=w.id
    WHERE q.point_id=$1 AND q.bot_id=$2 AND q.state='sending'
      AND g.purpose='priceTelegram' AND g.granted AND g.version=$3
      AND g.destination=i.bot_id||':'||i.telegram_user_id AND c.reachable AND NOT c.notifications_paused
      AND NOT EXISTS (SELECT 1 FROM notification_choices n WHERE n.user_id=u.id AND n.scope=w.id
        AND n.purpose=g.purpose AND n.id>g.id)
      AND w.status='tracking' AND w.departure_on>(now() AT TIME ZONE 'UTC')::date
      AND p.observed_at>now()-interval '6 hours' AND w.last_price=p.amount AND p.alert_from>p.amount
      AND NOT EXISTS (SELECT 1 FROM radar_price_points newer WHERE newer.watch_id=w.id AND newer.id>p.id)`,
    [job.point_id,config.botId,version])).rows[0]
  if (!row) {
    await query("UPDATE telegram_radar_queue SET state='cancelled',lease_until=NULL WHERE point_id=$1",[job.point_id])
    return
  }
  const format = new Intl.NumberFormat('ru-RU',{style:'currency',currency:row.currency,minimumFractionDigits:0})
  const name = [row.snapshot.hotel,row.snapshot.destination,row.snapshot.departureDate].filter(Boolean).join(' · ').slice(0,240)
  const result = await send(config,'sendMessage',{
    chat_id:row.chat_id,
    text:['Trove Radar · Цена снизилась',name,format.format(Number(row.alert_from))+' → '+format.format(Number(row.amount)),
      'Проверьте актуальную цену и наличие в карточке тура.','Отключить уведомления — /stop'].filter(Boolean).join('\n'),
    link_preview_options:{is_disabled:true},
    reply_markup:{inline_keyboard:[[{text:'Открыть тур',web_app:{url:config.miniAppUrl+'/tours/'+encodeURIComponent(row.offer_id)
      +(row.provider_id==='sletat'?'?radar='+encodeURIComponent(row.watch_id):'')}}]]},
  })
  if (!result.ok && result.status===429 && result.retryAfter && job.attempts<3) {
    await query(`UPDATE telegram_radar_queue SET state='pending',lease_until=NULL,
      due_at=now()+$2::int*interval '1 second' WHERE point_id=$1 AND state='sending'`,
      [job.point_id,Math.min(86400,Math.max(1,result.retryAfter))])
    return
  }
  const state = result.ok ? 'sent' : result.status>=400 && result.status<500 ? 'failed' : 'uncertain'
  await query("UPDATE telegram_radar_queue SET state=$2,message_id=$3,lease_until=NULL WHERE point_id=$1 AND state='sending'",
    [job.point_id,state,result.ok ? result.result?.message_id ?? null : null])
  if (!result.ok && result.status===403) {
    await query('UPDATE telegram_contacts SET reachable=false WHERE bot_id=$1 AND chat_id=$2 AND last_update_id=$3',
      [config.botId,row.chat_id,row.last_update_id])
  }
}
