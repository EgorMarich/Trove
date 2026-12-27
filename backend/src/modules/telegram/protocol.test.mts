import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifyInitData, parseUpdate, secureEqual } from './protocol.ts'
import { telegramConfig } from './config.ts'

const token = '123456:fixture_token_only_1234567890'
const date = 1_800_000_000
function signed(fields: Record<string, string>, secret = token) {
  const data = Object.keys(fields).sort().map(key => key + '=' + fields[key]).join('\n')
  const hmacKey = createHmac('sha256', 'WebAppData').update(secret).digest()
  const hash = createHmac('sha256', hmacKey).update(data).digest('hex')
  return new URLSearchParams({ ...fields, hash }).toString()
}
const user = { id: 123456789, first_name: 'Егор', last_name: 'Test' }
const fields = { auth_date: String(date), user: JSON.stringify(user), query_id: 'AA123', signature: 'fixture' }
test('checks official signed fields and extracts only safe identity', () => {
  const result = verifyInitData(signed(fields), token, date)
  assert.deepEqual(result.user, { id: '123456789', firstName: 'Егор', lastName: 'Test' })
  assert.equal(result.proof.length, 64)
  assert.equal(result.expiresAt.getTime(), (date + 300) * 1000)
})
test('rejects forgery, duplicates, wrong bot, expired or future proofs', () => {
  const raw = signed(fields)
  const altered = new URLSearchParams(raw); altered.set('user', JSON.stringify({ ...user, id: 5 }))
  for (const invalid of [altered.toString(), raw + '&auth_date=' + date, signed(fields, 'other'), signed({ ...fields, user: JSON.stringify({ ...user, id: '123' }) }), signed({ ...fields, user: JSON.stringify({ ...user, is_bot: true }) })]) {
    assert.throws(() => verifyInitData(invalid, token, date), /INVALID_TELEGRAM_INIT_DATA/)
  }
  assert.throws(() => verifyInitData(raw, token, date + 300), /EXPIRED/)
  assert.throws(() => verifyInitData(raw, token, date - 31), /EXPIRED/)
})
test('only private commands belonging to this bot are handled', () => {
  const message = { text: '/start@TroveTestBot link_abc', from: user, chat: { id: user.id, type: 'private' } }
  assert.equal(parseUpdate({ update_id: 1, message }, 'trovetestbot')?.kind, 'command')
  assert.equal(parseUpdate({ update_id: 1, message: { ...message, chat: { id: user.id, type: 'group' } } }, 'trovetestbot'), null)
  assert.equal(parseUpdate({ update_id: 1, message }, 'otherbot'), null)
  assert.equal(parseUpdate({ update_id: 1, message: { ...message, chat: { id: 2, type: 'private' } } }, 'trovetestbot'), null)
  assert.equal(secureEqual('secret', 'secret'), true)
  assert.equal(secureEqual('secret', 'different'), false)
})
test('feature is disabled by default, configuration fails closed', () => {
  assert.equal(telegramConfig({}), null)
  const env = { TELEGRAM_ENABLED: 'true', TELEGRAM_BOT_TOKEN: token, TELEGRAM_BOT_USERNAME: 'TroveTestBot', TELEGRAM_WEBHOOK_SECRET: 'a'.repeat(32), DATABASE_URL: 'postgres://fixture', FRONTEND_ORIGIN: 'https://trove.example.test' }
  assert.equal(telegramConfig(env)?.miniAppUrl, env.FRONTEND_ORIGIN + '/telegram')
  assert.throws(() => telegramConfig({ ...env, FRONTEND_ORIGIN: 'http://localhost:3000' }), /ORIGIN/)
  assert.throws(() => telegramConfig({ ...env, TELEGRAM_WEBHOOK_SECRET: 'short' }), /WEBHOOK_SECRET/)
  assert.throws(() => telegramConfig({ ...env, DATABASE_URL: '' }), /DATABASE_REQUIRED/)
})
