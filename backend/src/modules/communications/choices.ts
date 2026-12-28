import { radarEnabled } from '../telegram/radar-alerts'
import { withTransaction } from '../../infrastructure/database/client'

import { version, mailMode } from './mail'
const wording = {
  priceEmail: 'Получать на почту уведомления о снижении цены этого тура.',
  priceTelegram: 'Получать в Telegram уведомления о снижении цены этого тура.',
  advertising: 'Согласен получать от Trove по электронной почте рекламу туров, акции и подборки до отписки.',
  processing: 'Согласен на обработку Trove моего адреса электронной почты и идентификатора аккаунта для рекламной рассылки до отзыва в настройках аккаунта.',
}
type Key = keyof typeof wording
const keys = Object.keys(wording) as Key[]

export function choices(userId: string, bot: string | undefined, watch: string, input?: unknown) {
  return withTransaction(async db => {
    const owner = (await db.query('SELECT email,email_verified_at FROM users WHERE id=$1 FOR UPDATE',[userId])).rows[0]
    if (!owner || (watch && !(await db.query('SELECT id FROM radar_watches WHERE id=$1 AND user_id=$2 FOR UPDATE',[watch,userId])).rowCount)) return null
    const contact = (await db.query(`SELECT c.* FROM telegram_contacts c JOIN telegram_identities i USING(bot_id,telegram_user_id)
      WHERE i.user_id=$1 AND c.bot_id=$2 FOR UPDATE OF c`,[userId,bot])).rows[0]
    const rows = (await db.query(`SELECT DISTINCT ON (scope,purpose) * FROM notification_choices
      WHERE user_id=$1 AND scope IN ('',$2) ORDER BY scope,purpose,id DESC`,[userId,watch])).rows
    const available = { email: Boolean(owner.email && owner.email_verified_at), telegram: Boolean(contact?.reachable) }
    const selected = { priceEmail:false, priceTelegram:false, advertising:false, processing:false }
    const destination = (k:Key) => k === 'priceTelegram' ? bot + ':' + contact?.telegram_user_id : owner.email
    const scope = (k:Key) => k.startsWith('price') ? watch : ''
    for (const k of keys) {
      const row = rows.find(r => r.scope === scope(k) && r.purpose === k)
      selected[k] = Boolean(row?.granted && row.destination === destination(k) && row.version === version)
    }
    const revision = rows.map(r => r.id).join('-')
    const ad = rows.find(r=>r.purpose==='advertising')
    const confirmed = Boolean(selected.advertising && selected.processing && (await db.query(
      'SELECT 1 FROM email_confirmations WHERE user_id=$1 AND grant_id=$2 AND confirmed_at IS NOT NULL',[userId,ad?.id])).rowCount)
    const view = { radarDelivery: radarEnabled(), version, revision, wording, selected, available, confirmed, mail:mailMode() }
    if (input === undefined) return view
    if (!input || typeof input !== 'object') return null
    const { changes, source, version: supplied, revision: seen } = input as Record<string,unknown>
    if (supplied !== version || seen !== revision || !changes || typeof changes !== 'object' ||
        !['account','radar','tour'].includes(String(source)) || typeof source !== 'string') return null
    const patch = changes as Partial<Record<Key,boolean>>
    if (!Object.keys(patch).length || Object.keys(patch).some(k => !keys.includes(k as Key) ||
        typeof patch[k as Key] !== 'boolean' || (k.startsWith('price') && !watch))) return null
    if ((patch.advertising !== undefined || patch.processing !== undefined) &&
        (patch.advertising !== patch.processing || patch.advertising === undefined)) return null
    for (const k of keys) {
      if (patch[k] && !(k === 'priceTelegram' ? available.telegram : available.email)) return null
    }
    for (const k of keys) {
      const grant = patch[k]
      if (grant === undefined || grant === selected[k]) continue
      await db.query(`INSERT INTO notification_choices(user_id,scope,purpose,granted,destination,source,version,wording)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[userId,scope(k),k,grant,destination(k) || '',source,version,wording[k]])
      if (k === 'priceTelegram' && !grant) {
        await db.query(`UPDATE telegram_radar_queue q SET state='cancelled'
          FROM notification_choices g WHERE q.grant_id=g.id AND q.state='pending'
          AND g.user_id=$1 AND g.scope=$2`,[userId,watch])
      }
      if (k === 'priceTelegram' && grant) await db.query('UPDATE telegram_contacts SET notifications_paused=false WHERE bot_id=$1 AND telegram_user_id=$2',[bot,contact.telegram_user_id])
      if (k === 'advertising') {
        await db.query('UPDATE users SET marketing_email_consent=false,marketing_consent_at=now() WHERE id=$1',[userId])
        if (!grant) await db.query('DELETE FROM email_confirmations WHERE user_id=$1',[userId])
      }
    }
    return view
  })
}
