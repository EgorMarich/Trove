import { isIP } from 'node:net'
import { pathToFileURL } from 'node:url'

function requireSetting(condition, key) {
  if (!condition) throw new Error('Invalid Dokploy setting: ' + key)
}

export function checkRelease(env) {
  const stage = env.TROVE_ENV === 'staging'
  requireSetting(stage || env.TROVE_ENV === 'production', 'TROVE_ENV')
  const host = env.TROVE_DOMAIN || ''
  requireSetting(/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/.test(host)
    && host.startsWith('stage.') === stage, 'TROVE_DOMAIN')
  requireSetting(/^[a-f0-9]{40}$/.test(env.TROVE_RELEASE || ''), 'TROVE_RELEASE')
  for (const range of (env.TROVE_ALLOWED_CIDRS || '').split(',')) {
    const [address, bits, ...extra] = range.split('/')
    const width = {4:32, 6:128}[isIP(address)]
    requireSetting(width && !extra.length && /^(0|[1-9]\d{0,2})$/.test(bits)
      && Number(bits) <= width && (!stage || Number(bits) === width), 'TROVE_ALLOWED_CIDRS')
  }
  for (const key of ['POSTGRES_USER','POSTGRES_DB']) {
    requireSetting(/^[a-z][a-z0-9_]{0,62}$/.test(env[key] || ''), key)
  }
  const secrets = ['POSTGRES_PASSWORD','REDIS_PASSWORD','OPS_METRICS_TOKEN']
  for (const key of secrets) {
    requireSetting(/^[A-Za-z0-9_-]{24,}$/.test(env[key] || '') && !env[key].startsWith('CHANGE_ME'), key)
  }
  requireSetting(new Set(secrets.map(key => env[key])).size === secrets.length, 'distinct credentials')
  if (stage) {
    for (const key of ['TELEGRAM_ENABLED','SMART_TELEGRAM_ENABLED','SMART_EMAIL_ENABLED','RADAR_WORKER_ENABLED']) {
      requireSetting((env[key] || 'false') === 'false', key)
    }
    requireSetting((env.TROVE_MAIL_MODE || 'off') === 'off', 'TROVE_MAIL_MODE')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkRelease(process.env)
  console.log('Release settings OK')
}
