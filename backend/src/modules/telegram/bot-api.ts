import type { TelegramConfig } from './config'

export type BotResult = { ok: true; result: any } | { ok: false; status: number; retryAfter?: number }
export async function botRequest(config: TelegramConfig, method: 'getMe' | 'setMyCommands' | 'setChatMenuButton' | 'setWebhook' | 'sendMessage', body: Record<string, unknown> = {}): Promise<BotResult> {
  try {
    const response = await fetch('https://api.telegram.org/bot' + config.token + '/' + method, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(10_000),
    })
    const data = await response.json().catch(() => null)
    if (response.ok && data?.ok === true) return { ok: true, result: data.result }
    const status = Number.isInteger(data?.error_code) && data?.ok === false ? data.error_code : response.status
    const delay = data?.parameters?.retry_after
    return { ok: false, status: status === 200 ? 0 : status, retryAfter: Number.isSafeInteger(delay) && delay > 0 ? delay : undefined }
  } catch {
    // Network errors may happen after Telegram accepted the request. Never log the URL/token.
    return { ok: false, status: 0 }
  }
}

export const commands = [
  { command: 'start', description: 'Открыть Trove' },
  { command: 'help', description: 'Помощь' },
  { command: 'settings', description: 'Уведомления' },
  { command: 'stop', description: 'Отключить уведомления' },
]
