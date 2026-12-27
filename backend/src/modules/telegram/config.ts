export interface TelegramConfig {
  token: string
  botId: string
  username: string
  webhookSecret: string
  origin: string
  miniAppUrl: string
}

export function telegramConfig(env: Record<string, string | undefined> = process.env): TelegramConfig | null {
  if (env.TELEGRAM_ENABLED !== 'true') return null
  const token = env.TELEGRAM_BOT_TOKEN ?? ''
  const username = env.TELEGRAM_BOT_USERNAME ?? ''
  const webhookSecret = env.TELEGRAM_WEBHOOK_SECRET ?? ''
  const origin = env.FRONTEND_ORIGIN ?? ''
  if (!env.DATABASE_URL) throw new Error('TELEGRAM_DATABASE_REQUIRED')
  if (!/^\d{1,16}:[A-Za-z0-9_-]{20,128}$/.test(token)) throw new Error('INVALID_TELEGRAM_BOT_TOKEN')
  if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) throw new Error('INVALID_TELEGRAM_BOT_USERNAME')
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(webhookSecret)) throw new Error('INVALID_TELEGRAM_WEBHOOK_SECRET')
  let url: URL
  try { url = new URL(origin) } catch { throw new Error('INVALID_TELEGRAM_ORIGIN') }
  if (url.protocol !== 'https:' || url.origin !== origin) throw new Error('INVALID_TELEGRAM_ORIGIN')
  return { token, botId: token.split(':')[0], username, webhookSecret, origin, miniAppUrl: origin + '/telegram' }
}
