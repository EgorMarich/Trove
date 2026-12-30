import { radarEnabled } from './radar-alerts'
import type { PoolClient } from 'pg'
import { query, withTransaction } from '../../infrastructure/database/client'
import { randomToken, hashToken, verifyPassword } from '../security/crypto'
import { authRepository } from '../auth/repository'
import type { Session, User } from '../auth/types'
import type { TelegramConfig } from './config'
import { LINK_TTL_SECONDS, parseUpdate, TelegramError, verifyInitData } from './protocol'

type Active = { session: Session; user: User }
const conflict = () => new TelegramError('TELEGRAM_LINK_CONFLICT', 409)
async function lockIdentity(db: PoolClient, botId: string, userId: string) {
  await db.query("SELECT pg_advisory_xact_lock(hashtext('trove:telegram:' || $1),hashtext($2))", [botId, userId])
}
function requirePasswordAccount(active?: Active): Active {
  if (!active || active.user.role !== 'user' || active.session.authMethod === 'telegram') throw new TelegramError('PASSWORD_ACCOUNT_REQUIRED', 403)
  return active
}
async function lockPasswordAccount(db: PoolClient, active: Active) {
  const r = await db.query("SELECT u.id FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=$1 AND s.id=$2 AND u.role='user' AND u.status='active' AND s.auth_method='password' AND s.expires_at>now() FOR UPDATE OF u,s", [active.user.id, active.session.id])
  if (!r.rowCount) throw new TelegramError('PASSWORD_ACCOUNT_REQUIRED', 403)
}

export async function telegramStatus(config: TelegramConfig, active?: Active) {
  if (!active) return { enabled: true, linked: false, canLink: false }
  const linked = Boolean((await query('SELECT 1 FROM telegram_identities WHERE bot_id=$1 AND user_id=$2', [config.botId, active.user.id])).rowCount)
  return { enabled: true, linked, canLink: !linked && active.user.role === 'user' && active.session.authMethod !== 'telegram' }
}

export async function verifyLinkedSession(config: TelegramConfig, active: Active, initData: string) {
  const { user } = verifyInitData(initData, config.token)
  if (active.user.role !== 'user' || !(await query('SELECT 1 FROM telegram_identities WHERE bot_id=$1 AND telegram_user_id=$2 AND user_id=$3', [config.botId, user.id, active.user.id])).rowCount) throw new TelegramError('ACTIVE_SESSION', 409)
  return active.user
}

export async function loginTelegram(config: TelegramConfig, initData: string, create: boolean, meta: { userAgent?: string; ipHash?: string }) {
  const { user, proof, expiresAt } = verifyInitData(initData, config.token)
  const result = await withTransaction(async db => {
    await lockIdentity(db, config.botId, user.id)
    if (expiresAt.getTime() <= Date.now()) throw new TelegramError('TELEGRAM_INIT_DATA_EXPIRED', 401)
    await db.query('DELETE FROM telegram_init_proofs WHERE expires_at<=now()')
    let linked = (await db.query('SELECT u.id,u.role,u.status FROM telegram_identities i JOIN users u ON u.id=i.user_id WHERE i.bot_id=$1 AND i.telegram_user_id=$2 FOR UPDATE OF u', [config.botId, user.id])).rows[0]
    if (!linked && !create) throw new TelegramError('ACCOUNT_NOT_LINKED', 409)
    const inserted = await db.query('INSERT INTO telegram_init_proofs(bot_id,proof_digest,expires_at) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING proof_digest', [config.botId, proof, expiresAt])
    if (!inserted.rowCount) throw new TelegramError('TELEGRAM_INIT_DATA_USED', 409)
    if (!linked) {
      if ((await db.query('SELECT 1 FROM telegram_link_challenges WHERE bot_id=$1 AND telegram_user_id=$2 AND expires_at>now() AND consumed_at IS NULL', [config.botId, user.id])).rowCount) throw conflict()
      const id = 'usr_' + randomToken(12)
      await db.query("INSERT INTO users(id,first_name,last_name,password_hash,status,role,marketing_email_consent,marketing_sms_consent,created_at,updated_at) VALUES($1,$2,$3,'telegram-only','active','user',false,false,now(),now())", [id, user.firstName, user.lastName || null])
      await db.query('INSERT INTO telegram_identities(bot_id,telegram_user_id,user_id) VALUES($1,$2,$3)', [config.botId, user.id, id])
      linked = { id, role: 'user', status: 'active' }
    }
    if (linked.status !== 'active' || linked.role !== 'user') throw new TelegramError('TELEGRAM_ACCOUNT_UNAVAILABLE', 403)
    const sessionId = randomToken(32)
    await db.query("INSERT INTO sessions(id,user_id,created_at,last_activity_at,expires_at,user_agent,ip_hash,auth_method) VALUES($1,$2,now(),now(),now()+interval '7 days',$3,$4,'telegram')", [sessionId, linked.id, meta.userAgent?.slice(0, 512) ?? null, meta.ipHash ?? null])
    return { sessionId, userId: String(linked.id) }
  })
  const account = await authRepository.findUserById(result.userId)
  if (!account || account.role !== 'user' || account.status !== 'active') throw new TelegramError('TELEGRAM_ACCOUNT_UNAVAILABLE', 403)
  return { sessionId: result.sessionId, user: account }
}

export async function startLink(config: TelegramConfig, active: Active | undefined, password: string) {
  const account = requirePasswordAccount(active)
  if (!password || password.length > 512 || !(await verifyPassword(password, account.user.passwordHash))) throw new TelegramError('INVALID_CREDENTIALS', 401)
  const id = randomToken(18), code = randomToken(24)
  const expiresAt = new Date(Date.now() + LINK_TTL_SECONDS * 1000)
  await withTransaction(async db => {
    await lockPasswordAccount(db, account)
    if ((await db.query('SELECT 1 FROM telegram_identities WHERE user_id=$1', [account.user.id])).rowCount) throw conflict()
    await db.query('DELETE FROM telegram_link_challenges WHERE expires_at<=now() OR user_id=$1', [account.user.id])
    await db.query('INSERT INTO telegram_link_challenges(id,bot_id,user_id,session_digest,code_digest,expires_at) VALUES($1,$2,$3,$4,$5,$6)', [id, config.botId, account.user.id, hashToken(account.session.id), hashToken(code), expiresAt])
  })
  return { id, url: 'https://t.me/' + config.username + '?start=link_' + code, expiresAt: expiresAt.toISOString() }
}

export async function linkStatus(config: TelegramConfig, active: Active | undefined, id: string) {
  const account = requirePasswordAccount(active)
  const row = (await query('SELECT telegram_user_id, display_name, claimed_at FROM telegram_link_challenges WHERE id=$1 AND bot_id=$2 AND user_id=$3 AND session_digest=$4 AND expires_at>now() AND consumed_at IS NULL', [id, config.botId, account.user.id, hashToken(account.session.id)])).rows[0]
  if (!row) throw new TelegramError('TELEGRAM_LINK_EXPIRED', 404)
  return { state: row.claimed_at ? 'claimed' : 'pending', displayName: row.display_name ?? undefined, idSuffix: row.telegram_user_id ? String(row.telegram_user_id).slice(-4) : undefined }
}

export async function confirmLink(config: TelegramConfig, active: Active | undefined, id: string) {
  const account = requirePasswordAccount(active)
  await withTransaction(async db => {
    // Read first, then acquire locks in the same order as login (identity -> user).
    const filter = [id, config.botId, account.user.id, hashToken(account.session.id)]
    const sql = 'SELECT * FROM telegram_link_challenges WHERE id=$1 AND bot_id=$2 AND user_id=$3 AND session_digest=$4 AND expires_at>now() AND consumed_at IS NULL AND claimed_at IS NOT NULL'
    const candidate = (await db.query(sql, filter)).rows[0]
    if (!candidate) throw new TelegramError('TELEGRAM_LINK_NOT_CLAIMED', 409)
    await lockIdentity(db, config.botId, candidate.telegram_user_id)
    await lockPasswordAccount(db, account)
    const row = (await db.query(sql + ' FOR UPDATE', filter)).rows[0]
    if (!row || row.telegram_user_id !== candidate.telegram_user_id) throw conflict()
    const insert = await db.query('INSERT INTO telegram_identities(bot_id,telegram_user_id,user_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING user_id', [config.botId, row.telegram_user_id, account.user.id])
    if (!insert.rowCount) throw conflict()
    await db.query('UPDATE telegram_link_challenges SET consumed_at=now() WHERE id=$1', [id])
  })
  return { linked: true }
}

export async function processUpdate(config: TelegramConfig, body: unknown) {
  const update = parseUpdate(body, config.username)
  if (!update) return
  await withTransaction(async db => {
    const inserted = await db.query('INSERT INTO telegram_webhook_updates(bot_id,update_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING update_id', [config.botId, update.updateId])
    if (!inserted.rowCount) return
    const contact = await db.query(`INSERT INTO telegram_contacts(bot_id,telegram_user_id,chat_id,reachable,last_update_id)
      VALUES($1,$2,$2,$3,$4) ON CONFLICT(bot_id,telegram_user_id) DO UPDATE SET
      reachable=excluded.reachable, last_update_id=excluded.last_update_id,updated_at=now()
      WHERE telegram_contacts.last_update_id<excluded.last_update_id OR telegram_contacts.updated_at < now()-interval '7 days' RETURNING chat_id`, [config.botId, update.chatId, update.kind === 'membership' ? update.reachable : true, update.updateId])
    if (!contact.rowCount || update.kind !== 'command') return
    let message = 'Trove помогает выбирать пакетные туры. Откройте приложение, чтобы продолжить.'
    let showApp = true
    if (update.command === 'stop') {
      await db.query('UPDATE telegram_contacts SET notifications_paused=true WHERE bot_id=$1 AND telegram_user_id=$2', [config.botId, update.chatId])
      await db.query(`INSERT INTO notification_choices(user_id,scope,purpose,granted,destination,source,version,wording)
        SELECT user_id,scope,purpose,false,destination,'bot-stop',version,wording FROM (
          SELECT DISTINCT ON (n.scope) n.* FROM notification_choices n
          JOIN telegram_identities i ON i.user_id=n.user_id
          WHERE i.bot_id=$1 AND i.telegram_user_id=$2 AND n.purpose='priceTelegram'
          ORDER BY n.scope,n.id DESC
        ) latest WHERE granted`,[config.botId,update.chatId])
      await db.query(`UPDATE telegram_radar_queue q SET state='cancelled'
        FROM notification_choices g WHERE q.grant_id=g.id AND q.state='pending'
        AND q.bot_id=$1 AND g.destination=$1||':'||$2`,[config.botId,update.chatId])
      await db.query(`UPDATE smart_grants SET revoked_at=now() WHERE channel='telegram'
        AND destination=$1||':'||$2 AND revoked_at IS NULL`,[config.botId,update.chatId])
      message = 'Персональные уведомления выключены. Вы по-прежнему можете открывать Trove и пользоваться командами бота.'
      showApp = false
    } else if (update.command === 'settings') {
      message = radarEnabled()
        ? 'Выберите тур в Радаре → Настроить уведомления → Telegram. /stop отключит оповещения по всем турам.'
        : 'Настройки доступны в Радаре. Доставка пока не запущена. /stop — отключить уведомления.'
    } else if (update.command === 'help') {
      message = '/start — открыть Trove\n/settings — уведомления\n/stop — отключить уведомления'
    } else if (update.payload.startsWith('link_')) {
      await lockIdentity(db, config.botId, update.user.id)
      const code = update.payload.slice(5)
      const claimed = /^[A-Za-z0-9_-]{32}$/.test(code) && (await db.query(`UPDATE telegram_link_challenges SET telegram_user_id=$3,display_name=$4,claimed_at=now()
        WHERE bot_id=$1 AND code_digest=$2 AND expires_at>now() AND claimed_at IS NULL AND consumed_at IS NULL RETURNING id`,
      [config.botId, hashToken(code), update.user.id, [update.user.firstName, update.user.lastName].filter(Boolean).join(' ')])).rowCount
      message = claimed ? 'Telegram подтверждён. Вернитесь в личный кабинет Trove и подтвердите привязку. Пароль в боте вводить не нужно.' : 'Ссылка недействительна или уже использована. Создайте новую в личном кабинете Trove.'
      showApp = false
    }
    await db.query('INSERT INTO telegram_outbox(bot_id,update_id,chat_id,text,show_app) VALUES($1,$2,$3,$4,$5)', [config.botId, update.updateId, update.chatId, message, showApp])
  })
}
