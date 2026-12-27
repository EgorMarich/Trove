import 'dotenv/config'
import { telegramConfig } from '../src/modules/telegram/config'
import { botRequest, commands } from '../src/modules/telegram/bot-api'

async function main() {
  const config = telegramConfig()
  if (!config) throw new Error('TELEGRAM_DISABLED')
  const me = await botRequest(config, 'getMe')
  if (!me.ok || String(me.result?.id) !== config.botId || me.result?.username?.toLowerCase() !== config.username.toLowerCase()) throw new Error('TELEGRAM_BOT_MISMATCH')
  const menu = await botRequest(config, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Открыть Trove', web_app: { url: config.miniAppUrl } } })
  if (!menu.ok) throw new Error('TELEGRAM_MENU_SETUP_FAILED')
  const commandResult = await botRequest(config, 'setMyCommands', { commands })
  if (!commandResult.ok) throw new Error('TELEGRAM_COMMAND_SETUP_FAILED')
  const webhook = await botRequest(config, 'setWebhook', {
    url: config.origin + '/api/telegram/webhook', secret_token: config.webhookSecret,
    allowed_updates: ['message', 'my_chat_member'], drop_pending_updates: false,
  })
  if (!webhook.ok) throw new Error('TELEGRAM_WEBHOOK_SETUP_FAILED')
  console.log('Telegram command menu and webhook configured.')
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'TELEGRAM_SETUP_FAILED'); process.exitCode = 1 })
