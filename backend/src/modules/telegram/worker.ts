import { sendRadar } from './radar-alerts'
import { query, withTransaction } from '../../infrastructure/database/client'
import { logger } from '../../infrastructure/observability/logger'
import { telegramConfig } from './config'
import { botRequest } from './bot-api'

export function startTelegramWorker() {
  const config = telegramConfig()
  if (!config) return async () => {}
  let running: Promise<void> | null = null
  let nextCleanup = 0
  async function tick() {
    if (!config) return
    const item = await withTransaction(async db => {
      await db.query("UPDATE telegram_outbox SET state='uncertain' WHERE bot_id=$1 AND state='sending' AND lease_until<now()", [config.botId])
      if (Date.now() >= nextCleanup) {
        await db.query('DELETE FROM telegram_init_proofs WHERE expires_at<=now()')
        await db.query('DELETE FROM telegram_link_challenges WHERE expires_at<=now()')
        await db.query(`DELETE FROM telegram_webhook_updates u WHERE u.created_at<now()-interval '30 days'
          AND NOT EXISTS(SELECT 1 FROM telegram_outbox o WHERE o.bot_id=u.bot_id AND o.update_id=u.update_id AND o.state IN ('pending','sending'))`)
        nextCleanup = Date.now() + 60 * 60 * 1000
      }
      return (await db.query(`WITH pick AS (
        SELECT bot_id,update_id FROM telegram_outbox WHERE bot_id=$1 AND state='pending' AND send_at<=now()
        ORDER BY send_at,update_id FOR UPDATE SKIP LOCKED LIMIT 1
      ) UPDATE telegram_outbox o SET state='sending',lease_until=now()+interval '60 seconds',attempts=attempts+1
        FROM pick WHERE o.bot_id=pick.bot_id AND o.update_id=pick.update_id RETURNING o.*`, [config.botId])).rows[0]
    })
    if (!item) return sendRadar(config)
    const result = await botRequest(config, 'sendMessage', {
      chat_id: item.chat_id, text: item.text,
      ...(item.show_app ? { reply_markup: { inline_keyboard: [[{ text: 'Открыть Trove', web_app: { url: config.miniAppUrl } }]] } } : {}),
    })
    const key = [config.botId, item.update_id]
    if (result.ok) {
      await query("UPDATE telegram_outbox SET state='sent',message_id=$3,lease_until=NULL WHERE bot_id=$1 AND update_id=$2 AND state='sending'", [...key, result.result?.message_id ?? null])
    } else if (result.status === 429 && result.retryAfter && item.attempts < 3) {
      await query("UPDATE telegram_outbox SET state='pending',send_at=now()+($3::int * interval '1 second'),lease_until=NULL WHERE bot_id=$1 AND update_id=$2 AND state='sending'", [...key, Math.min(86400, result.retryAfter)])
    } else {
      const state = result.status >= 400 && result.status < 500 ? 'failed' : 'uncertain'
      await withTransaction(async db => {
        await db.query("UPDATE telegram_outbox SET state=$3,lease_until=NULL WHERE bot_id=$1 AND update_id=$2 AND state='sending'", [...key, state])
        if (result.status === 403) await db.query('UPDATE telegram_contacts SET reachable=false,updated_at=now() WHERE bot_id=$1 AND chat_id=$2 AND last_update_id <= $3', [config.botId, item.chat_id, item.update_id])
      })
    }
  }
  const timer = setInterval(() => {
    if (!running) running = tick().catch(() => logger.warn('telegram worker tick failed')).finally(() => { running = null })
  }, 2000)
  timer.unref()
  return async () => { clearInterval(timer); await running }
}
