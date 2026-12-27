import { browserJourney, shouldAttachJourney } from '../shared/analytics/journey'
import { normalizeApiBase, validApiPath } from '../shared/api/base'

function readCookie(name: string) {
  if (typeof document === 'undefined') return undefined
  const value = document.cookie.split('; ').find(item => item.startsWith(name + '='))
  try { return value ? decodeURIComponent(value.slice(name.length + 1)) : undefined } catch { return undefined }
}

function readOrCreateSessionId() {
  if (typeof window === 'undefined') return undefined
  const key = 'trove_session_id'
  try {
    const existing = window.localStorage.getItem(key)
    if (existing) return existing
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    window.localStorage.setItem(key, id)
    return id
  } catch { return undefined } // privacy mode/storage restrictions must not break search
}

export const useApi = () => {
  const config = useRuntimeConfig()
  const backend = normalizeApiBase(import.meta.server ? (config.apiInternalBaseUrl || config.public.apiBaseUrl) : config.public.apiBaseUrl)
  const incoming: { cookie?: string } = import.meta.server ? useRequestHeaders(['cookie']) : {}
  const event = import.meta.server ? useRequestEvent() : undefined
  return $fetch.create({
    baseURL: backend,
    credentials: 'include',
    onRequest({ request, options }) {
      if (!validApiPath(request)) throw new Error('INVALID_API_REQUEST_PATH')
      const headers = new Headers(options.headers as HeadersInit | undefined)
      if (import.meta.server && incoming.cookie) headers.set('cookie', incoming.cookie)
      const sessionId = readOrCreateSessionId()
      if (sessionId) headers.set('X-Trove-Session', sessionId)
      const csrf = readCookie('trove_csrf')
      if (csrf) headers.set('X-CSRF-Token', csrf)
      options.headers = headers
      // Only these first-party POSTs receive the independent, short-lived journey.
      // Other API payloads and the existing commercial attribution stay unchanged.
      if (import.meta.client && shouldAttachJourney(request, options.method, options.body)) {
        const conversion = browserJourney()
        if (conversion) options.body = { ...(options.body as Record<string, unknown>), conversion }
      }
    },
    onResponse({ response }) {
      // SSR receives a CSRF cookie from the trusted backend, but the browser
      // needs it too. Forward only that cookie, never arbitrary Set-Cookie values.
      const res = import.meta.server ? event?.node?.res : undefined
      if (res && !res.headersSent && typeof res.appendHeader === 'function' && !incoming.cookie?.includes('trove_csrf=')) {
        for (const cookie of response.headers.getSetCookie?.() ?? []) {
          if (cookie.startsWith('trove_csrf=')) res.appendHeader('Set-Cookie', cookie)
        }
      }
    },
  })
}
