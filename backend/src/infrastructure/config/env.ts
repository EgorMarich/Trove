import { telegramConfig } from '../../modules/telegram/config'

type Environment = Record<string, string | undefined>
const requiredInProduction = ['DATABASE_URL', 'REDIS_URL', 'FRONTEND_ORIGIN', 'OPS_METRICS_TOKEN'] as const

export function validateEnvironment(env: Environment = process.env) {
  telegramConfig(env)
  const production = env.NODE_ENV === 'production'
  const paymentProvider = env.PAYMENT_PROVIDER || (production ? 'disabled' : 'mock-payment')
  if (!['disabled', 'mock-payment', 'yookassa'].includes(paymentProvider)) throw new Error('UNSUPPORTED_PAYMENT_PROVIDER')
  if (production) {
    const missing = requiredInProduction.filter(key => !env[key]?.trim())
    if (missing.length) throw new Error('MISSING_PRODUCTION_ENV:' + missing.join(','))
    let origin: URL
    try { origin = new URL(env.FRONTEND_ORIGIN!) } catch { throw new Error('INVALID_FRONTEND_ORIGIN') }
    if (origin.protocol !== 'https:' || origin.origin !== env.FRONTEND_ORIGIN) throw new Error('INVALID_FRONTEND_ORIGIN')
    if (paymentProvider === 'mock-payment') throw new Error('MOCK_PAYMENT_PROVIDER_FORBIDDEN_IN_PRODUCTION')
    if (env.BOOKING_NATIVE_BOOKING_ENABLED === 'true') throw new Error('NATIVE_BOOKING_DISABLED_IN_PRODUCTION')
    if (env.DATABASE_SSL_REQUIRED !== 'false' && env.DATABASE_SSL !== 'true') throw new Error('DATABASE_SSL_REQUIRED_IN_PRODUCTION')
    if (!env.OPS_METRICS_TOKEN || env.OPS_METRICS_TOKEN.length < 24) throw new Error('OPS_METRICS_TOKEN_TOO_SHORT')
  }
  // YooKassa can stay configured only for reconciliation of legacy transactions.
  // The commerce checkout policy still prohibits new real payment intents.
  if (paymentProvider === 'yookassa') {
    if (['YOOKASSA_SHOP_ID', 'YOOKASSA_SECRET_KEY'].some(key => !env[key]?.trim())) throw new Error('MISSING_YOOKASSA_ENV')
    const returnUrl = env.PAYMENT_RETURN_URL || env.YOOKASSA_RETURN_URL || env.FRONTEND_ORIGIN
    if (production && !returnUrl?.startsWith('https://')) throw new Error('INSECURE_YOOKASSA_RETURN_URL_IN_PRODUCTION')
  }
  return { production, paymentProvider }
}
