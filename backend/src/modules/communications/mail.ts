import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PoolClient } from 'pg'
import { withTransaction } from '../../infrastructure/database/client'

export const version = '2026-12-28.1'
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const token = () => randomBytes(32).toString('base64url')
export function mailMode() {
  const mode = process.env.TROVE_MAIL_MODE
  if (mode === 'file' && process.env.NODE_ENV !== 'production' && process.env.TROVE_MAIL_DIR) return 'file'
  if (mode === 'resend' && process.env.RESEND_API_KEY && process.env.TROVE_MAIL_FROM &&
      process.env.FRONTEND_ORIGIN?.startsWith('https://')) return 'resend'
  return 'off'
}

async function deliver(email:string, confirm:string, revoke:string) {
  const origin = new URL(process.env.FRONTEND_ORIGIN || 'http://localhost:3000').origin
  const subject = 'Подтвердите подписку на подборки Trove'
  const text = [
    'Вы запросили подборки туров и акции Trove.',
    'Подтвердите подписку в течение 24 часов:',
    origin + '/mail-preferences#confirm=' + confirm,
    'Если вы не запрашивали подписку, проигнорируйте письмо.',
    'Отменить запрос или отписаться:',
    origin + '/mail-preferences#unsubscribe=' + revoke,
  ].join('\r\n\r\n')
  return sendTextMail(email,subject,text)
}

export async function sendTextMail(email:string,subject:string,text:string) {
  if (/[\r\n]/.test(email)) throw new Error('INVALID_ADDRESS')
  if (mailMode() === 'file') {
    const dir = process.env.TROVE_MAIL_DIR!
    await mkdir(dir,{recursive:true,mode:0o700})
    const header = 'Subject: =?UTF-8?B?' + Buffer.from(subject).toString('base64') + '?='
    await writeFile(join(dir, randomUUID()+'.eml'), [
      'From: Trove <local@example.test>', 'To: '+email, header, 'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: 8bit','',text,
    ].join('\r\n'), {mode:0o600,flag:'wx'})
    return
  }
  if (mailMode() !== 'resend') throw new Error('MAIL_DISABLED')
  const result = await fetch('https://api.resend.com/emails',{
    method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:process.env.TROVE_MAIL_FROM,to:[email],subject,text}),
  })
  if (!result.ok) throw new Error('MAIL_REJECTED')
}

async function current(db:PoolClient,id:string) {
  const user = (await db.query('SELECT email,email_verified_at,status FROM users WHERE id=$1 FOR UPDATE',[id])).rows[0]
  const rows = (await db.query(`SELECT DISTINCT ON (purpose) * FROM notification_choices
    WHERE user_id=$1 AND scope='' AND purpose IN ('advertising','processing')
    ORDER BY purpose,id DESC`,[id])).rows
  if (!user?.email || rows.length!==2 || rows.some(r=>!r.granted || r.destination!==user.email || r.version!==version)) return
  return {id:rows[0].id,email:String(user.email),eligible:user.status==='active' && Boolean(user.email_verified_at)}
}

export async function requestConfirmation(id:string) {
  if (mailMode()==='off') return 'disabled'
  const job = await withTransaction(async db=>{
    const grant = await current(db,id)
    if (!grant?.eligible) return
    const confirm=token(), revoke=token()
    const result = await db.query(`INSERT INTO email_confirmations(user_id,grant_id,confirm_hash,revoke_hash)
      VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET grant_id=excluded.grant_id,
      confirm_hash=excluded.confirm_hash,revoke_hash=excluded.revoke_hash,requested_at=now(),
      expires_at=excluded.expires_at,confirmed_at=NULL
      WHERE email_confirmations.requested_at < now()-interval '60 seconds'
        AND (email_confirmations.grant_id<>excluded.grant_id OR email_confirmations.confirmed_at IS NULL)
      RETURNING user_id`,[id,grant.id,digest(confirm),digest(revoke)])
    if (result.rowCount) return {email:grant.email,confirm,revoke}
  })
  if (!job) return 'unavailable'
  try {
    await deliver(job.email,job.confirm,job.revoke)
    return 'sent'
  } catch { return 'failed' }
}

export function applyMailLink(action:'confirm'|'unsubscribe', value:string) {
  return withTransaction(async db=>{
    const column = action==='confirm'?'confirm_hash':'revoke_hash'
    const hash = digest(value)
    const id = (await db.query('SELECT user_id FROM email_confirmations WHERE '+column+'=$1',[hash])).rows[0]?.user_id
    if (!id) return false
    const grant = await current(db,id)
    if (!grant) return false
    const match = (await db.query('SELECT *,expires_at>clock_timestamp() AS fresh FROM email_confirmations WHERE '+column+'=$1 AND grant_id=$2 FOR UPDATE',[hash,grant.id])).rows[0]
    if (!match) return false
    if (action==='confirm') {
      if (!grant.eligible || !match.fresh || match.confirmed_at) return false
      await db.query('UPDATE email_confirmations SET confirmed_at=now(),confirm_hash=NULL WHERE user_id=$1',[id])
    } else {
      await db.query(`INSERT INTO notification_choices(user_id,scope,purpose,granted,destination,source,version,wording)
        SELECT DISTINCT ON (purpose) user_id,scope,purpose,false,destination,'email-link',version,wording
        FROM notification_choices WHERE user_id=$1 AND scope='' ORDER BY purpose,id DESC`,[id])
      await db.query('DELETE FROM email_confirmations WHERE user_id=$1',[id])
    }
    await db.query('UPDATE users SET marketing_email_consent=$2,marketing_consent_at=now() WHERE id=$1',[id,action==='confirm'])
    return true
  })
}
