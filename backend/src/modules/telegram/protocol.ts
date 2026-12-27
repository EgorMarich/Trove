import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const INIT_DATA_TTL_SECONDS = 300
export const LINK_TTL_SECONDS = 600
export class TelegramError extends Error {
  readonly code: string
  readonly status: 400 | 401 | 403 | 404 | 409 | 503
  constructor(code: string, status: 400 | 401 | 403 | 404 | 409 | 503 = 400) {
    super(code)
    this.code = code
    this.status = status
  }
}
export function secureEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
export function telegramId(value: unknown): string | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value < 2 ** 52 ? String(value) : null
}
function name(value: unknown) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 80) : ''
}
export function identity(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const user = value as Record<string, unknown>
  const id = telegramId(user.id)
  if (!id || user.is_bot === true) return null
  return { id, firstName: name(user.first_name) || 'Путешественник', lastName: name(user.last_name) }
}

export function verifyInitData(raw: string, token: string, now = Math.floor(Date.now() / 1000)) {
  const invalid = () => new TelegramError('INVALID_TELEGRAM_INIT_DATA', 401)
  if (!raw || Buffer.byteLength(raw) > 8192) throw invalid()
  const entries = [...new URLSearchParams(raw)]
  if (new Set(entries.map(([k]) => k)).size !== entries.length) throw invalid()
  const fields = new Map(entries)
  const hash = fields.get('hash') ?? ''
  if (!/^[a-f0-9]{64}$/.test(hash)) throw invalid()
  fields.delete('hash')
  const check = [...fields].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => k + '=' + v).join('\n')
  // Telegram Mini Apps: HMAC-SHA256 with WebAppData as key, then HMAC of the sorted fields.
  const key = createHmac('sha256', 'WebAppData').update(token).digest()
  const expected = createHmac('sha256', key).update(check).digest('hex')
  if (!secureEqual(hash, expected)) throw invalid()
  const date = fields.get('auth_date') ?? ''
  if (!/^\d{1,12}$/.test(date)) throw invalid()
  const authDate = Number(date)
  if (authDate > now + 30 || authDate <= now - INIT_DATA_TTL_SECONDS) throw new TelegramError('TELEGRAM_INIT_DATA_EXPIRED', 401)
  let parsed: unknown
  try { parsed = JSON.parse(fields.get('user') ?? '') } catch { throw invalid() }
  const user = identity(parsed)
  if (!user) throw invalid()
  return { user, proof: createHash('sha256').update(hash).digest('hex'), expiresAt: new Date((authDate + INIT_DATA_TTL_SECONDS) * 1000) }
}

export function parseUpdate(value: unknown, username: string) {
  if (!value || typeof value !== 'object') return null
  const update = value as any
  if (!Number.isSafeInteger(update.update_id) || update.update_id < 0) return null
  const message = update.message
  const user = identity(message?.from)
  const chatId = telegramId(message?.chat?.id)
  if (user && chatId === user.id && message.chat.type === 'private' && typeof message.text === 'string') {
    const match = /^\/(start|help|settings|stop)(?:@([A-Za-z0-9_]+))?(?:\s+([^\s]+))?\s*$/.exec(message.text)
    if (!match || (match[2] && match[2].toLowerCase() !== username.toLowerCase())) return null
    return { kind: 'command' as const, updateId: String(update.update_id), user, chatId, command: match[1], payload: match[3] ?? '' }
  }
  const member = update.my_chat_member
  const memberChat = telegramId(member?.chat?.id)
  if (memberChat && member.chat.type === 'private' && ['kicked', 'left', 'member'].includes(member.new_chat_member?.status)) {
    return { kind: 'membership' as const, updateId: String(update.update_id), chatId: memberChat, reachable: member.new_chat_member.status === 'member' }
  }
  return null
}
