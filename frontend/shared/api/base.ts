/** All useApi callers use /api/... paths. The base represents an origin, not
 * another copy of the API path. Accept the historical /api configuration too. */
export function normalizeApiBase(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  if (!trimmed || trimmed === '/api') return ''
  const url = new URL(trimmed)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      !['/', '/api'].includes(url.pathname)) throw new Error('INVALID_API_BASE')
  return url.origin
}
export function validApiPath(path: unknown): path is string {
  if (typeof path !== 'string' || !/^\/api(?:\/|\?|$)/.test(path) || path.includes('\\')) return false
  const url = new URL(path, 'http://trove.invalid')
  return url.origin === 'http://trove.invalid' && (url.pathname === '/api' || url.pathname.startsWith('/api/'))
}
