import { resolveRadar, validRadarLink } from './modules/radar/resolve'
import { deals } from './modules/radar/deals'
import { offerPrices } from './modules/radar/offer-prices'
import { sletatCandidate } from './modules/radar/model'
import { preferences as smartPreferences, smartMailAction } from './modules/radar/smart-alerts'
import { parseCriteria } from './modules/radar/smart-model'
import { subscribe, smartList, updateSmart, smartUnread } from './modules/radar/smart'
import { savedSearches, saveSearch, removeSearch } from './modules/personalization/searches'
import { requestConfirmation, applyMailLink } from './modules/communications/mail'
import { choices } from './modules/communications/choices'
import { publicContactDeliveryAvailable, registrationResponse } from './modules/auth/public-policy'
import { rateLimitIdentity } from './modules/security/client-ip'
import { accepting, parseInquiry, submitInquiry } from './modules/commerce/inquiries'
import { commerceMode, parseClick } from './modules/commerce/model'
import { createCommerceClick, listCommercePartners } from './modules/commerce/service'
import { recordBannerEvent } from './modules/content/service'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { cors } from 'hono/cors'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import type { SearchParams } from './shared/types/tour'
import { providers } from './modules/providers'
import { searchTours, SearchExpiredError } from './modules/search/service'
import { parseSearchQuery, SearchQueryError } from './modules/search/query'
import { authRepository } from './modules/auth/repository'
import { login, publicUser, register, requestPasswordReset, resetPassword, verifyContact } from './modules/auth/service'
import { audit } from './modules/security/audit'
import { consumeRateLimit } from './modules/security/rate-limit'
import { personalizationStore } from './modules/personalization/store'
import { createBooking } from './modules/bookings/service'
import { previewBooking, confirmBooking } from './modules/bookings/orchestrator'
import { bookingStore } from './modules/bookings/store'
import { promotionStore } from './modules/promotions/store'
import { getLoyaltyProfile, quotePromotion } from './modules/promotions/service'
import { communicationStore } from './modules/communications/store'
import { getProviderHealth } from './modules/providers/registry'
import { communicationPreferenceView, emitCommunication } from './modules/communications/service'
import { createPaymentIntent, confirmPayment, reconcilePayment } from './modules/payments/service'
import { paymentStore } from './modules/payments/store'
import { getAttempts } from './modules/bookings/operations'
import { reconcileBooking } from './modules/bookings/recovery'
import { verifyAndHandleWebhook } from './modules/payments/webhooks'
import { signMockWebhook } from './modules/payments/providers/mock'
import { getDatabaseHealth } from './infrastructure/database/health'
import { query, databaseEnabled } from './infrastructure/database/client'
import { getRedisHealth } from './infrastructure/redis/client'
import { validateEnvironment } from './infrastructure/config/env'
import { securityMiddleware } from './modules/security/http'
import { getPaymentProvider } from './modules/payments/providers'
import { metricsSnapshot } from './infrastructure/observability/metrics'
import { recordAnalyticsEvent } from './modules/analytics/events'
import { clientStage, conversionOnlyEvent, parseJourney } from './modules/analytics/conversion-model'
import { recordConversion, recordPartnerConversion } from './modules/analytics/conversion-service'
import { adminRoutes } from './modules/admin/routes'
import { contentRoutes } from './modules/content/routes'
import { trackMarketingEvent } from './modules/marketing/service'
import { marketingRoutes } from './modules/marketing/routes'
import { contentEngineRoutes } from './modules/content-engine/routes'
import { getCustomerProfile } from './modules/marketing/customer'
import { telegramConfig } from './modules/telegram/config'
import { TelegramError, secureEqual } from './modules/telegram/protocol'
import { telegramStatus, verifyLinkedSession, loginTelegram, startLink, linkStatus, confirmLink, processUpdate } from './modules/telegram/service'
import { hashIp } from './modules/security/crypto'
import { loadCountries } from './modules/providers/sletat/dict'
import { validateOfferIds, resolveComparisonOffers, SHARE_ID } from './modules/comparisons/model'
import { DEFAULT_THRESHOLD, THRESHOLDS, OFFER_ID, WATCH_ID } from './modules/radar/model'
import { listWatches, deleteWatch, readAlerts, WatchLimitError } from './modules/radar/repository'
import { observeProviderSearch, trackOffer, scheduledChecksEnabled, RadarOfferError } from './modules/radar/service'
import { comparisonsAvailable, createComparisonShare, getComparisonShare } from './modules/comparisons/service'

validateEnvironment()

const app = new Hono()
const SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-trove_session' : 'trove_session'
const allowedOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:3000'
app.use('/api/*', securityMiddleware)
app.use('/api/*', cors({ origin: allowedOrigin, credentials: true, allowHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Trove-Session', 'Idempotency-Key'], allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] }))
const api = app.basePath('/api')
api.route('/admin', adminRoutes)
api.route('/content', contentRoutes)
marketingRoutes(api)
contentEngineRoutes(api)

function number(value: string | undefined) { if (value === undefined || value === '') return undefined; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : undefined }
function requestIp(c: Context): string {
  const connection = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined
  return rateLimitIdentity(c.req.header('x-forwarded-for'), connection?.incoming?.socket?.remoteAddress, process.env.TRUST_PROXY === 'true')
}
async function tooMany(c: Context, key: string, limit: number, windowMs: number) { const result = await consumeRateLimit(`${requestIp(c)}:${key}`, limit, windowMs); if (!result.allowed) { c.header('Retry-After', String(result.retryAfter)); return c.json({ error:'RATE_LIMITED', retryAfter:result.retryAfter }, 429) } return null }
async function currentUser(c: Context) { const id = getCookie(c, SESSION_COOKIE); const session = id ? await authRepository.findSession(id) : undefined; if (!session) return undefined; const user = await authRepository.findUserById(session.userId); return user?.status === 'active' && (session.authMethod !== 'telegram' || user.role === 'user') ? { session, user } : undefined }

const telegram = telegramConfig()
function telegramFailure(c: Context, error: unknown) {
  if (error instanceof TelegramError) return c.json({ error: error.code }, error.status)
  return c.json({ error: 'TELEGRAM_UNAVAILABLE' }, 503)
}
api.get('/telegram/status', async c => {
  c.header('Cache-Control', 'no-store')
  if (!telegram) return c.json({ enabled: false, linked: false, canLink: false })
  try { return c.json(await telegramStatus(telegram, await currentUser(c))) } catch (error) { return telegramFailure(c, error) }
})
api.post('/telegram/webhook', bodyLimit({ maxSize: 64 * 1024 }), async c => {
  c.header('Cache-Control', 'no-store')
  if (!telegram || !secureEqual(c.req.header('X-Telegram-Bot-Api-Secret-Token') ?? '', telegram.webhookSecret)) return c.json({ error: 'NOT_FOUND' }, 404)
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') return c.json({ error: 'INVALID_INPUT' }, 400)
  try { await processUpdate(telegram, body); return c.json({ ok: true }) } catch (error) { return telegramFailure(c, error) }
})
api.post('/auth/telegram/login', bodyLimit({ maxSize: 16 * 1024 }), async c => {
  c.header('Cache-Control', 'no-store')
  if (!telegram) return c.json({ error: 'TELEGRAM_DISABLED' }, 503)
  if (c.req.header('origin') !== telegram.origin) return c.json({ error: 'FORBIDDEN' }, 403)
  const limited = await tooMany(c, 'telegram-login', 30, 60_000); if (limited) return limited
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body.initData !== 'string' || typeof body.create !== 'boolean') return c.json({ error: 'INVALID_INPUT' }, 400)
  try {
    const active = await currentUser(c)
    if (active) {
      const user = await verifyLinkedSession(telegram, active, body.initData)
      return c.json({ user: publicUser(user) })
    }
    const result = await loginTelegram(telegram, body.initData, body.create, { userAgent: c.req.header('user-agent'), ipHash: hashIp(requestIp(c)) })
    setCookie(c, SESSION_COOKIE, result.sessionId, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'Lax', path: '/', maxAge: 60*60*24*7 })
    return c.json({ user: publicUser(result.user) })
  } catch (error) { return telegramFailure(c, error) }
})
api.post('/auth/telegram/link/start', bodyLimit({ maxSize: 4096 }), async c => {
  c.header('Cache-Control', 'no-store')
  if (!telegram) return c.json({ error: 'TELEGRAM_DISABLED' }, 503)
  if (c.req.header('origin') !== telegram.origin) return c.json({ error: 'FORBIDDEN' }, 403)
  const limited = await tooMany(c, 'telegram-link-start', 5, 15*60_000); if (limited) return limited
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body.password !== 'string') return c.json({ error: 'INVALID_INPUT' }, 400)
  try { return c.json(await startLink(telegram, await currentUser(c), body.password)) } catch (error) { return telegramFailure(c, error) }
})
api.get('/auth/telegram/link/status', async c => {
  c.header('Cache-Control', 'no-store')
  if (!telegram) return c.json({ error: 'TELEGRAM_DISABLED' }, 503)
  const limited = await tooMany(c, 'telegram-link-status', 60, 60_000); if (limited) return limited
  const id = c.req.query('id') ?? ''
  if (!/^[A-Za-z0-9_-]{24}$/.test(id)) return c.json({ error: 'INVALID_INPUT' }, 400)
  try { return c.json(await linkStatus(telegram, await currentUser(c), id)) } catch (error) { return telegramFailure(c, error) }
})
api.post('/auth/telegram/link/confirm', bodyLimit({ maxSize: 4096 }), async c => {
  c.header('Cache-Control', 'no-store')
  if (!telegram) return c.json({ error: 'TELEGRAM_DISABLED' }, 503)
  if (c.req.header('origin') !== telegram.origin) return c.json({ error: 'FORBIDDEN' }, 403)
  const limited = await tooMany(c, 'telegram-link-confirm', 10, 60_000); if (limited) return limited
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !/^[A-Za-z0-9_-]{24}$/.test(body.id)) return c.json({ error: 'INVALID_INPUT' }, 400)
  try { return c.json(await confirmLink(telegram, await currentUser(c), body.id)) } catch (error) { return telegramFailure(c, error) }
})

api.get('/commerce/inquiries/config', c => {
  c.header('Cache-Control', 'no-store')
  return c.json({ enabled: accepting() })
})
api.post('/commerce/inquiries', bodyLimit({ maxSize: 4096 }), async c => {
  c.header('Cache-Control', 'no-store')
  if (!accepting()) return c.json({ error: 'INQUIRIES_DISABLED' }, 503)
  if (c.req.header('origin') && c.req.header('origin') !== allowedOrigin) return c.json({ error: 'FORBIDDEN' }, 403)
  const limited = await tooMany(c, 'inquiry', 6, 15*60_000)
  if (limited) return limited
  const input = parseInquiry(await c.req.json().catch(() => null))
  if (!input) return c.json({ error: 'INVALID_INPUT' }, 400)
  try {
    const item = await submitInquiry(input)
    if (!item) return c.json({ error: 'OFFER_UNAVAILABLE' }, 409)
    return c.json({ id: item.id }, 201)
  } catch { return c.json({ error: 'INQUIRIES_UNAVAILABLE' }, 503) }
})

api.get('/commerce/partners', c => {
  c.header('Cache-Control', 'no-store')
  return c.json({ items: listCommercePartners() })
})
api.post('/commerce/clicks', bodyLimit({ maxSize: 4096 }), async c => {
  c.header('Cache-Control', 'no-store')
  if (c.req.header('origin') && c.req.header('origin') !== allowedOrigin) return c.json({ error: 'FORBIDDEN' }, 403)
  const limited = await tooMany(c, 'commerce-click', 15, 60_000)
  if (limited) return limited
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  const input = parseClick(body)
  if (!input) return c.json({ error: 'INVALID_INPUT' }, 400)
  try {
    const result = await createCommerceClick(input)
    const journey = parseJourney(body?.conversion)
    // Recording analytics must never prevent a valid attributed partner link.
    if (journey) await recordPartnerConversion(journey, result.clickId).catch(() => undefined)
    return c.json(result, 201)
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'OFFER_UNAVAILABLE') return c.json({ error: code }, 409)
    if (code === 'PARTNER_UNAVAILABLE' || code === 'COMMERCE_UNAVAILABLE') return c.json({ error: code }, 503)
    return c.json({ error: 'COMMERCE_UNAVAILABLE' }, 503)
  }
})

api.get('/ready', async (c) => {
  c.header('Cache-Control','no-store')
  const [database, redis] = await Promise.all([getDatabaseHealth(), getRedisHealth()])
  const ready = database.ok && redis.ok
  return c.json({ status: ready ? 'ready' : 'not_ready', database, redis }, ready ? 200 : 503)
})

api.get('/ops/metrics', async (c) => {
  const token = process.env.OPS_METRICS_TOKEN
  if (!token || c.req.header('X-Ops-Token') !== token) return c.json({ error: 'NOT_FOUND' }, 404)
  return c.json(metricsSnapshot())
})

api.get('/health', async (c) => {
  const [database, redis] = await Promise.all([getDatabaseHealth(), getRedisHealth()])
  const paymentProvider = getPaymentProvider()
  return c.json({ ok:true, service:'trove-api', providers:providers.map((provider)=>provider.id), payment:{ configured:Boolean(paymentProvider), provider:paymentProvider?.id ?? null, newRealCheckout:false }, infrastructure:{ database, redis } })
})
api.get('/providers', (c) => c.json({ items:providers.map((provider)=>({id:provider.id,name:provider.name,capabilities:provider.capabilities,enabled:'enabled' in provider ? Boolean(provider.enabled) : true})) }))
api.get('/providers/health', async (c) => c.json({ items: await getProviderHealth() }))
api.post('/events', bodyLimit({ maxSize: 8192 }), async (c) => {
  if (c.req.header('origin') && c.req.header('origin') !== allowedOrigin) return c.json({ error: 'FORBIDDEN' }, 403)
  const limited = await tooMany(c, 'events', 60, 60 * 1000)
  if (limited) return limited
  const body = await c.req.json().catch(() => null) as { event?: unknown; payload?: unknown; conversion?: unknown } | null
  if (!body || typeof body.event !== 'string' || body.event.length > 64 || (body.payload !== undefined && (typeof body.payload !== 'object' || body.payload === null || Array.isArray(body.payload)))) return c.json({ error: 'INVALID_INPUT' }, 400)
  const payload = (body.payload || {}) as Record<string, unknown>
  const stage = clientStage(body.event, payload)
  const journey = parseJourney(body.conversion)
  if (conversionOnlyEvent(body.event)) {
    if (!stage || !journey) return c.json({ error: 'INVALID_INPUT' }, 400)
    try {
      await recordConversion(journey, stage)
      return c.json({ ok: true }, 202)
    } catch { return c.json({ error: 'CONVERSION_UNAVAILABLE' }, 503) }
  }
  // Keep legacy CRM/marketing events independent from the new aggregate model.
  if (stage && journey) await recordConversion(journey, stage).catch(() => undefined)
  const active = await currentUser(c)
  try {
    if (body.event === "banner_impression" || body.event === "banner_click") {
      await recordBannerEvent(body.event === "banner_click" ? "click" : "impression", (body.payload || {}) as Record<string, unknown>)
      return c.json({ ok: true }, 202)
    }
    recordAnalyticsEvent(body.event, body.payload as Record<string, unknown> | undefined, { userId: active?.user.id, ip: requestIp(c) })
    const marketingEvents = new Set(['search_submitted','offer_viewed','offer_favorited','checkout_started','payment_started','payment_returned','booking_confirmed','guide_viewed','guide_read','campaign_clicked','campaign_opened'])
    if (marketingEvents.has(body.event)) {
      await trackMarketingEvent(body.event as never, (body.payload as Record<string, unknown>) || {}, { userId: active?.user.id, sessionId: c.req.header('x-trove-session') || undefined })
    }
    return c.json({ ok: true }, 202)
  }
  catch (error) { return c.json({ error: error instanceof Error ? error.message : 'INVALID_EVENT' }, 400) }
})

api.get('/guides', async (c) => {
  if (!databaseEnabled) return c.json({ items: [] })
  const result = await query<Record<string, unknown>>(`SELECT id,slug,title,excerpt,cover_url,status,published_at,created_at,updated_at FROM guide_articles WHERE status='published' ORDER BY published_at DESC NULLS LAST, updated_at DESC`)
  return c.json({ items: result.rows })
})
api.get('/guides/:slug', async (c) => {
  if (!databaseEnabled) return c.json({ error: 'NOT_FOUND' }, 404)
  const result = await query<Record<string, unknown>>(`SELECT id,slug,title,excerpt,cover_url,content,status,published_at,created_at,updated_at FROM guide_articles WHERE slug=$1 AND status='published' LIMIT 1`, [c.req.param('slug')])
  return result.rows[0] ? c.json({ item: result.rows[0] }) : c.json({ error: 'NOT_FOUND' }, 404)
})

api.get('/deals', async c=>{
  c.header('Cache-Control','private, no-store')
  const limited=await tooMany(c,'deals',30,60_000)
  if (limited) return limited
  try {
    const active=await currentUser(c)
    return c.json(await deals(active?.user.id,c.req.query('preview')==='1'))
  } catch { return c.json({error:'DEALS_UNAVAILABLE'},503) }
})

api.get('/personalization/recommendations', async (c) => {
  const limited=await tooMany(c,'package-search',30,60_000)
  if (limited) return limited
  c.header('Cache-Control','private, no-store')
  const active = await currentUser(c)
  const profile = active ? await getCustomerProfile(active.user.id) : null
  const destination = c.req.query('destination') || undefined
  const budgetTo = number(c.req.query('budgetTo'))
  const duration = c.req.query('duration') as SearchParams['duration']
  const limit = Math.min(24, Math.max(1, number(c.req.query('limit')) || 6))
  const base = await searchTours({ destination, priceTo: budgetTo, duration, page: 1, limit: 50, sort: 'recommended', order: 'asc' }, providers)
  const favorites = new Set(profile?.favoriteDestinations ?? [])
  const items = [...base.items].sort((a,b)=>Number(favorites.has(b.destination))-Number(favorites.has(a.destination))).slice(0,limit)
  return c.json({ items, personalized: Boolean(active || destination || budgetTo || duration), profile: profile ? { intentScore: profile.intentScore, intentSegment: profile.intentSegment, favoriteDestinations: profile.favoriteDestinations } : null })
})

api.post('/personalization/impressions', async (c) => {
  const active = await currentUser(c)
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body || typeof body.offerId !== 'string' || typeof body.placement !== 'string') return c.json({ error: 'INVALID_INPUT' }, 400)
  // const item = await recordPersonalizationImpression({ userId: active?.user.id, sessionId: c.req.header('x-trove-session') || undefined, offerId: body.offerId, placement: body.placement, score: typeof body.score === 'number' ? body.score : undefined })
  return c.json({ message: 'success' }, 202)
})

api.get('/tours', async (c) => {
  try {
    const params=parseSearchQuery(new URL(c.req.url).searchParams)
    if (!params.searchId) {
      const limited=await tooMany(c,'package-search',30,60_000)
      if (limited) return limited
    }
    return c.json(await searchTours(params, providers, observeProviderSearch))
  } catch (error) {
    if (error instanceof SearchQueryError) return c.json({ error: error.message, code: 'INVALID_SEARCH' }, 400)
    if (error instanceof SearchExpiredError) return c.json({ error: error.message, code: 'SEARCH_EXPIRED' }, 409)
    throw error
  }
})
api.get('/countries', async (c) => {
  const login = process.env.SLETAT_LOGIN!
  const password = process.env.SLETAT_PASSWORD!
  if (!login || !password) return c.json({error:'COUNTRIES_UNAVAILABLE'},503)
  try {
    const countries = await loadCountries(login, password)
    const data = [...countries.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    return c.json({ items: data })
  } catch {
    return c.json({ error:'COUNTRIES_UNAVAILABLE' }, 503)
  }
})
// Hotel-only offers are deliberately separate from package-tour comparison.
api.get('/hotels/search', async c => {
  c.header('Cache-Control', 'no-store')
  const limited = await tooMany(c, 'hotel-search', 10, 60_000)
  if (limited) return limited
  const provider = providers.find(p => p.id === 'booking-com')
  if (!provider || !('enabled' in provider) || !provider.enabled) return c.json({ error: 'BOOKING_NOT_CONFIGURED' }, 503)
  const destination = c.req.query('destination')?.trim()
  const dateFrom = c.req.query('dateFrom'), dateTo = c.req.query('dateTo')
  const guests = Number(c.req.query('guests') ?? 2)
  if (!destination || destination.length > 120 || !dateFrom || !dateTo || !Number.isInteger(guests) || guests < 1 || guests > 9)
    return c.json({ error: 'INVALID_HOTEL_SEARCH' }, 400)
  try {
    const result = await provider.search({ destination, dateFrom, dateTo, guests })
    const items = Array.isArray(result) ? result : result.items
    return c.json({ items, total: items.length, inventory: 'hotel', limited: true })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'BOOKING_CITY_NOT_MAPPED' || code === 'BOOKING_INVALID_STAY') return c.json({ error: code }, 400)
    return c.json({ error: 'BOOKING_SEARCH_UNAVAILABLE' }, 502)
  }
})
api.get('/hotels/:hotelId/rooms', async (c) => {
  const limited = await tooMany(c, 'hotel-rooms', 30, 60_000)
  if (limited) return limited
  if (!/^\d{1,15}$/.test(c.req.param('hotelId'))) return c.json({ error: 'INVALID_HOTEL_ID' }, 400)
  const provider = providers.find((p) => p.id === 'sletat') as any
  if (!provider?.getHotelRooms) return c.json({ error: 'Provider does not support rooms' }, 400)
  try {
    const data = await provider.getHotelRooms(c.req.param('hotelId'))
    return c.json(data)
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : 'rooms failed' }, 500)
  }
})
// A public, temporary comparison link contains only server-resolved offer snapshots.
api.post('/comparisons', bodyLimit({ maxSize: 4096, onError: c => c.json({ error: 'INVALID_COMPARISON' }, 413) }), async c => {
  c.header('Cache-Control', 'no-store')
  if (!comparisonsAvailable()) return c.json({ error: 'COMPARISON_STORAGE_UNAVAILABLE' }, 503)
  try {
    const limited = await tooMany(c, 'comparison-create', 10, 60 * 1000)
    if (limited) return limited
  } catch { return c.json({ error: 'COMPARISON_STORAGE_UNAVAILABLE' }, 503) }
  const body = await c.req.json().catch(() => null) as { ids?: unknown } | null
  const ids = validateOfferIds(body?.ids)
  if (!ids) return c.json({ error: 'INVALID_COMPARISON' }, 400)
  const items = await resolveComparisonOffers(ids, providers)
  if (!items) return c.json({ error: 'COMPARISON_OFFER_UNAVAILABLE' }, 409)
  try {
    const share = await createComparisonShare(items)
    return c.json(share, 201)
  } catch {
    return c.json({ error: 'COMPARISON_STORAGE_UNAVAILABLE' }, 503)
  }
})
api.get('/comparisons/:id', async c => {
  c.header('Cache-Control', 'no-store')
  const id = c.req.param('id')
  if (!SHARE_ID.test(id)) return c.json({ error: 'COMPARISON_NOT_FOUND' }, 404)
  if (!comparisonsAvailable()) return c.json({ error: 'COMPARISON_STORAGE_UNAVAILABLE' }, 503)
  try {
    const limited = await tooMany(c, 'comparison-read', 60, 60 * 1000)
    if (limited) return limited
    const share = await getComparisonShare(id.toLowerCase())
    if (!share) return c.json({ error: 'COMPARISON_NOT_FOUND' }, 404)
    return c.json(share)
  } catch {
    return c.json({ error: 'COMPARISON_STORAGE_UNAVAILABLE' }, 503)
  }
})

api.post('/tours/:id/details', async c => {
  c.header('Cache-Control', 'no-store')
  if (!OFFER_ID.test(c.req.param('id'))) return c.json({ error: 'INVALID_OFFER_ID' }, 400)
  const limited = await tooMany(c, 'offer-details', 6, 60_000)
  if (limited) return limited
  const provider = providers.find(p => p.id === c.req.query('provider'))
  if (!provider?.capabilities.details || !provider.getDetails) return c.json({ error: 'DETAILS_NOT_CONFIGURED' }, 503)
  try {
    const details = await provider.getDetails(c.req.param('id'))
    if (!details) return c.json({ error: 'OFFER_REFERENCE_EXPIRED' }, 404)
    return c.json(details)
  } catch { return c.json({ error: 'DETAILS_TEMPORARILY_UNAVAILABLE' }, 502) }
})
api.get('/tours/:id/history', async c=>{
  c.header('Cache-Control','no-store')
  const id=c.req.param('id')
  if (!databaseEnabled || !OFFER_ID.test(id)) return c.json({points:[]})
  const limited=await tooMany(c,'offer-history',60,60000)
  if (limited) return limited
  try {
    const offer=await providers.find(p=>p.id==='sletat')?.getOffer(id)
    if (!offer || offer.id!==id || offer.inventory!=='package' || offer.priceUpdatedAt!==c.req.query('seenAt')) {
      return c.json({points:[]})
    }
    const candidate=sletatCandidate(offer)
    return c.json(candidate ? await offerPrices(candidate) : {points:[]})
  } catch { return c.json({error:'HISTORY_UNAVAILABLE'},503) }
})
api.get('/tours/:id/price', async (c) => { const providerId=c.req.query('provider'); const provider=providerId?providers.find((item)=>item.id===providerId):undefined; if(!provider?.capabilities.priceCheck)return c.json({error:'Price check is not supported for this provider'},400); const limited=await tooMany(c,'price-check',10,60_000); if(limited)return limited; const result=await provider.checkPrice(c.req.param('id')).catch(()=>null); if(!result)return c.json({error:'Offer not found'},404); return c.json({providerId:provider.id,...result}) })
api.get('/tours/:id/redirect', async (c) => { const providerId=c.req.query('provider'); const provider=providerId?providers.find((item)=>item.id===providerId):undefined; if(!provider?.capabilities.redirect)return c.json({error:'Redirect is not supported for this provider'},400); const offer=await provider.getOffer(c.req.param('id')); if(!offer?.bookingUrl||commerceMode(provider.id,provider.capabilities,offer.inventory).mode!=='offer-redirect')return c.json({error:'Booking redirect is unavailable'},404); return c.json({providerId:provider.id,mode:'redirect',url:offer.bookingUrl}) })
api.get('/tours/:id', async (c) => { for(const provider of providers){const offer=await provider.getOffer(c.req.param('id')); if(offer)return c.json({item:offer,provider:{id:provider.id,name:provider.name,capabilities:provider.capabilities,commerce:commerceMode(provider.id,provider.capabilities,offer.inventory)}})} return c.json({error:'Tour not found'},404) })

api.post('/auth/register', async (c) => {
  if (!publicContactDeliveryAvailable()) return c.json({ error: 'AUTH_CONTACT_DELIVERY_UNAVAILABLE' }, 503)
  const limited=await tooMany(c,'register',5,15*60*1000); if(limited)return limited
  const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null
  if(!body || typeof body.firstName!=='string' || typeof body.password!=='string' || body.password.length<8 || (typeof body.email!=='string' && typeof body.phone!=='string')) return c.json({error:'INVALID_INPUT'},400)
  try { const result=await register({ firstName:body.firstName, email:typeof body.email==='string'?body.email:undefined, phone:typeof body.phone==='string'?body.phone:undefined, password:body.password, marketingEmailConsent:false, marketingSmsConsent:body.marketingSmsConsent===true }); audit({type:'REGISTERED',userId:result.user.id,ip:requestIp(c)}); return c.json(registrationResponse(result),201) } catch(error) { const code=error instanceof Error?error.message:'REGISTER_FAILED'; if(code==='CONTACT_ALREADY_EXISTS')return c.json({error:code},409); return c.json({error:code},400) }
})

api.post('/auth/verify', async (c) => { const limited=await tooMany(c,'verify',8,15*60*1000); if(limited)return limited; const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body||typeof body.code!=='string'||!['EMAIL_VERIFICATION','PHONE_VERIFICATION'].includes(String(body.type)))return c.json({error:'INVALID_INPUT'},400); const user=await verifyContact(body.code,String(body.type) as 'EMAIL_VERIFICATION'|'PHONE_VERIFICATION'); if(!user)return c.json({error:'INVALID_OR_EXPIRED_CODE'},400); audit({type:'CONTACT_VERIFIED',userId:user.id,ip:requestIp(c)}); return c.json({user:publicUser(user)}) })

api.post('/auth/login', async (c) => { const limited=await tooMany(c,'login',10,15*60*1000); if(limited)return limited; const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body||typeof body.identifier!=='string'||typeof body.password!=='string')return c.json({error:'INVALID_INPUT'},400); const result=await login(body.identifier,body.password,{userAgent:c.req.header('user-agent'),ip:requestIp(c)}); if(!result){audit({type:'LOGIN_FAILED',ip:requestIp(c)}); return c.json({error:'INVALID_CREDENTIALS'},401)} setCookie(c,SESSION_COOKIE,result.session.id,{httpOnly:true,secure:process.env.NODE_ENV === 'production',sameSite:'Lax',path:'/',maxAge:60*60*24*30}); audit({type:'LOGIN_SUCCESS',userId:result.user.id,ip:requestIp(c)}); return c.json({user:publicUser(result.user)}) })
api.post('/auth/logout',async(c)=>{const id=getCookie(c,SESSION_COOKIE);const active=await currentUser(c);if(id)await authRepository.revokeSession(id);deleteCookie(c,SESSION_COOKIE,{path:'/',secure:process.env.NODE_ENV==='production',httpOnly:true,sameSite:'Lax'});if(active)audit({type:'LOGOUT',userId:active.user?.id,ip:requestIp(c)});return c.json({ok:true})})
api.get('/auth/me',async(c)=>{const active=await currentUser(c);if(!active?.user)return c.json({user:null});return c.json({user:publicUser(active.user)})})

api.get('/me/loyalty',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); return c.json({item:getLoyaltyProfile(await bookingStore.findByUser(user.id),user.id)}) })
// Account-owned price watches. Public searches supply observations; clients never submit prices.
api.on(['GET','PATCH'],'/me/smart-searches/:id/alerts',bodyLimit({maxSize:1024}),async c=>{
  c.header('Cache-Control','private, no-store')
  const user=await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  const id=c.req.param('id')
  if (!WATCH_ID.test(id)) return c.json({error:'INVALID_ID'},400)
  const write=c.req.method==='PATCH'
  const body=write ? await c.req.json().catch(()=>null) : undefined
  if (write) {
    if (!body || !['email','telegram'].includes(body.channel) || typeof body.enabled!=='boolean'
      || typeof body.revision!=='string') return c.json({error:'INVALID_CHANNEL'},400)
    if (body.enabled) {
      const limited=await tooMany(c,'smart-alerts:'+user.id,10,3600000)
      if (limited) return limited
    }
  }
  try {
    const result=await smartPreferences(user.id,id,body)
    return result ? c.json(result) : c.json({error:'STALE_OR_UNAVAILABLE'},409)
  } catch { return c.json({error:'SMART_ALERTS_UNAVAILABLE'},503) }
})

api.get('/me/smart-searches', async c=>{
  c.header('Cache-Control','private, no-store')
  const user=await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  try { return c.json(await smartList(user.id)) }
  catch { return c.json({error:'SMART_UNAVAILABLE'},503) }
})
api.post('/me/smart-searches',bodyLimit({maxSize:2048}),async c=>{
  const user=await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  const limited=await tooMany(c,'smart-search',10,60000)
  if (limited) return limited
  const criteria=parseCriteria(await c.req.json().catch(()=>null))
  if (!criteria) return c.json({error:'INVALID_CRITERIA'},400)
  try {
    const saved=await subscribe(user.id,criteria)
    if (!saved) return c.json({error:'SMART_LIMIT'},409)
    return c.json(saved,saved.created?201:200)
  } catch { return c.json({error:'SMART_UNAVAILABLE'},503) }
})
api.on(['DELETE','POST'],'/me/smart-searches/:id', async c=>{
  const user=await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  const id=c.req.param('id')
  if (!WATCH_ID.test(id)) return c.json({error:'INVALID_ID'},400)
  try {
    await updateSmart(user.id,id,c.req.method==='DELETE')
    return c.json({ok:true})
  } catch { return c.json({error:'SMART_UNAVAILABLE'},503) }
})

api.post('/me/radar/resolve',bodyLimit({maxSize:1024}),async c=>{
  c.header('Cache-Control','private, no-store')
  const user=await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  const body=await c.req.json().catch(()=>null)
  if (!validRadarLink(body?.id,body?.key)) return c.json({error:'INVALID_RADAR_LINK'},400)
  const limited=await tooMany(c,'radar-open:'+user.id,8,60_000)
  if (limited) return limited
  try {
    const resolved=await resolveRadar(user.id,body.id,body.key)
    if (!resolved) return c.json({error:'RADAR_OFFER_MISSING'},404)
    const {provider,item,previous}=resolved
    return c.json({item,previous,provider:{id:provider.id,name:provider.name,capabilities:provider.capabilities,
      commerce:commerceMode(provider.id,provider.capabilities,item.inventory)}})
  } catch { return c.json({error:'RADAR_LOOKUP_FAILED'},503) }
})

api.get('/me/radar', async c => {
  c.header('Cache-Control', 'no-store')
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  if (!databaseEnabled) return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503)
  try { return c.json({ ...await listWatches(user.id), smartUnread:await smartUnread(user.id).catch(()=>0), scheduledChecksEnabled: scheduledChecksEnabled() }) }
  catch { return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503) }
})
api.post('/me/radar', bodyLimit({ maxSize: 2048, onError: c => c.json({error:'INVALID_RADAR_REQUEST'},413) }), async c => {
  c.header('Cache-Control', 'no-store')
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  if (!databaseEnabled) return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503)
  try {
    const limited = await tooMany(c, 'radar-create', 12, 60 * 1000)
    if (limited) return limited
    const body = await c.req.json().catch(() => null)
    const threshold = body?.threshold ?? DEFAULT_THRESHOLD
    if (!body || !['sletat','booking-com'].includes(body.providerId) || typeof body.offerId !== 'string' || !OFFER_ID.test(body.offerId)
      || typeof body.seenAt !== 'string' || !Number.isFinite(Date.parse(body.seenAt)) || !THRESHOLDS.includes(threshold))
      return c.json({ error: 'INVALID_RADAR_REQUEST' }, 400)
    const result = await trackOffer(user.id, body.providerId, body.offerId, body.seenAt, threshold)
    if (result.created) recordAnalyticsEvent('radar_watch_created', { providerId: body.providerId, threshold }, { userId: user.id })
    return c.json(result, result.created ? 201 : 200)
  } catch (error) {
    if (error instanceof WatchLimitError) return c.json({ error: 'RADAR_LIMIT' }, 409)
    if (error instanceof RadarOfferError) return c.json({ error: error.message }, 409)
    return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503)
  }
})
api.delete('/me/radar/:id', async c => {
  c.header('Cache-Control', 'no-store')
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  if (!databaseEnabled) return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503)
  const id = c.req.param('id')
  if (!WATCH_ID.test(id)) return c.json({ error: 'NOT_FOUND' }, 404)
  try { return await deleteWatch(user.id, id) ? c.json({ ok: true }) : c.json({ error: 'NOT_FOUND' }, 404) }
  catch { return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503) }
})
api.post('/me/radar/read-all', async c => {
  c.header('Cache-Control', 'no-store')
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  if (!databaseEnabled) return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503)
  try { await readAlerts(user.id); return c.json({ ok: true }) }
  catch { return c.json({ error: 'RADAR_STORAGE_UNAVAILABLE' }, 503) }
})

api.post('/me/email-confirmation', async c => {
  const user = await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  const limited = await tooMany(c,'mail-request:'+user.id,5,60*60_000)
  if (limited) return limited
  return c.json({status:await requestConfirmation(user.id)})
})

api.post('/email-action', async c => {
  const limited = await tooMany(c,'mail-action',30,60_000)
  if (limited) return limited
  const body = await c.req.json().catch(()=>null)
  if ((body?.action !== 'confirm' && body?.action !== 'unsubscribe') ||
      typeof body.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.token)) return c.json({ok:false},400)
  if (body.smart===true) return c.json({ok:await smartMailAction(body.action,body.token)})
  return c.json({ok:await applyMailLink(body.action,body.token)})
})

api.on(['GET','PATCH'], '/me/notification-choices', async c => {
  const user = await requireUser(c)
  if (!user) return c.json({error:'UNAUTHORIZED'},401)
  const watch = c.req.query('watch') || ''
  const write = c.req.method === 'PATCH'
  const body = write ? await c.req.json().catch(() => null) : undefined
  const result = await choices(user.id,telegram?.botId,watch,body)
  if (!result) return c.json({error:'INVALID_OR_STALE_CHOICES'},409)
  return c.json(write ? {saved:true} : result)
})

api.get('/me/communications/preferences',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); return c.json({item:communicationPreferenceView(user)}) })
api.patch('/me/communications/preferences',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body)return c.json({error:'INVALID_INPUT'},400); if(body.emailMarketing!==undefined)return c.json({error:'USE_NOTIFICATION_CHOICES'},400); const keys=['smsMarketing','pushMarketing','emailTransactional','smsTransactional','pushTransactional'] as const; const patch: Record<string,boolean>={}; for(const key of keys){if(body[key]!==undefined){if(typeof body[key]!=='boolean')return c.json({error:'INVALID_INPUT'},400); patch[key]=body[key]}} const prefs=communicationStore.updatePreferences(user.id,patch); if(body.smsMarketing!==undefined){user.marketingSmsConsent=Boolean(body.smsMarketing); user.marketingConsentAt=new Date().toISOString(); await authRepository.updateUser(user)} return c.json({item:prefs}) })
api.get('/me/notifications',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); return c.json({items:communicationStore.listNotifications(user.id)}) })
api.post('/me/notifications/:id/read',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const item=communicationStore.markRead(user.id,c.req.param('id')); if(!item)return c.json({error:'NOT_FOUND'},404); return c.json({item}) })
api.post('/me/notifications/read-all',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); return c.json({items:communicationStore.markAllRead(user.id)}) })
api.get('/promotions',(c)=>c.json({items:promotionStore.list().map(({id,code,title,description,type,value,minBookingAmount,maxDiscount,expiresAt})=>({id,code,title,description,type,value,minBookingAmount,maxDiscount,expiresAt}))}))
api.post('/promotions/validate',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body||typeof body.code!=='string'||typeof body.price!=='number'||typeof body.destination!=='string')return c.json({error:'INVALID_INPUT'},400); const promotion=promotionStore.findByCode(body.code); const bookings=await bookingStore.findByUser(user.id); const quote=quotePromotion(promotion,user.id,body.price,body.destination,bookings.filter((item)=>item.status!=='cancelled').length===0); return c.json(quote,quote.valid?200:400) })
api.get('/me/bookings',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); return c.json({items:await bookingStore.findByUser(user.id)}) })
api.get('/me/bookings/:id/events',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const item=await bookingStore.find(c.req.param('id')); if(!item||item.userId!==user.id)return c.json({error:'NOT_FOUND'},404); return c.json({items:await bookingStore.events(item.id)}) })
api.get('/me/bookings/:id',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const item=await bookingStore.find(c.req.param('id')); if(!item || item.userId!==user.id)return c.json({error:'NOT_FOUND'},404); return c.json({item}) })
api.post('/bookings/preview',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const limited=await tooMany(c,'booking-preview',12,10*60*1000); if(limited)return limited; const key=c.req.header('Idempotency-Key'); if(!key || key.length<8 || key.length>128)return c.json({error:'IDEMPOTENCY_KEY_REQUIRED'},400); const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body || typeof body.offerId!=='string' || typeof body.providerId!=='string' || !Array.isArray(body.passengers) || !body.contact || typeof body.contact!=='object')return c.json({error:'INVALID_INPUT'},400); const contact=body.contact as Record<string,unknown>; if(typeof contact.email!=='string')return c.json({error:'INVALID_CONTACT'},400); const consent=body.consent&&typeof body.consent==='object'?body.consent as Record<string,unknown>:null; if(!consent||consent.termsAccepted!==true||typeof consent.termsVersion!=='string'||typeof consent.privacyVersion!=='string')return c.json({error:'CONSENT_REQUIRED'},400); try { const item=await previewBooking(user.id,{offerId:body.offerId,providerId:body.providerId,passengers:body.passengers as never,contact:{email:contact.email,phone:typeof contact.phone==='string'?contact.phone:undefined,address:contact.address&&typeof contact.address==='object'?contact.address as {country:string;city:string;address:string;zip?:string}:undefined},promoCode:typeof body.promoCode==='string'?body.promoCode.trim():undefined,idempotencyKey:key,consent:{termsAccepted:true,termsVersion:consent.termsVersion,privacyVersion:consent.privacyVersion}}); return c.json({item}) } catch(error){ const code=error instanceof Error?error.message:'BOOKING_PREVIEW_FAILED'; const map:Record<string,400 | 404 | 409>={PROVIDER_NOT_FOUND:404,OFFER_NOT_FOUND:404,OFFER_UNAVAILABLE:409,PRICE_CHANGED:409,INVALID_PASSENGERS:400,PRICE_CHECK_UNAVAILABLE:409,PAYMENT_REQUIRED:409,NATIVE_CHECKOUT_DISABLED:409}; if(code.startsWith('PROMO_INVALID:'))return c.json({error:'PROMO_INVALID',message:code.slice(13)},400); return c.json({error:code},map[code]??400) } })
api.post('/payments/intents',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body||typeof body.bookingId!=='string')return c.json({error:'INVALID_INPUT'},400); try { const item=await createPaymentIntent(user.id,body.bookingId); return c.json({item}) } catch(error){ const code=error instanceof Error?error.message:'PAYMENT_INTENT_FAILED'; const map:Record<string,400 | 404 | 409>={NOT_FOUND:404,BOOKING_NOT_PAYABLE:409,ALREADY_PAID:409,NATIVE_CHECKOUT_DISABLED:409}; return c.json({error:code},map[code]??400) } })
api.post('/payments/intents/:id/confirm',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const limited=await tooMany(c,'payment-confirm',5,10*60*1000); if(limited)return limited; try { const item=await confirmPayment(user.id,c.req.param('id')); return c.json({item}) } catch(error){ const code=error instanceof Error?error.message:'PAYMENT_FAILED'; const map:Record<string,400 | 404 | 409>={NOT_FOUND:404,PAYMENT_EXPIRED:409,PAYMENT_NOT_CONFIRMABLE:409}; return c.json({error:code},map[code]??400) } })
api.post('/payments/intents/:id/reconcile',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); try { return c.json({item:await reconcilePayment(user.id,c.req.param('id'))}) } catch(error){ const code=error instanceof Error?error.message:'PAYMENT_RECONCILIATION_FAILED'; return c.json({error:code},code==='NOT_FOUND'?404:400) } })
api.get('/me/bookings/:id/attempts',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const booking=await bookingStore.find(c.req.param('id')); if(!booking||booking.userId!==user.id)return c.json({error:'NOT_FOUND'},404); return c.json({items:await getAttempts(booking.id)}) })
api.post('/bookings/:id/recover',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); try { return c.json(await reconcileBooking(user.id,c.req.param('id'))) } catch(error){ const code=error instanceof Error?error.message:'BOOKING_RECOVERY_FAILED'; return c.json({error:code},code==='NOT_FOUND'?404:400) } })
api.post('/payments/webhooks/yookassa',async(c)=>{ const rawBody=await c.req.text(); try { return c.json(await verifyAndHandleWebhook('yookassa',rawBody,undefined)) } catch(error){ const code=error instanceof Error?error.message:'WEBHOOK_FAILED'; return c.json({error:code},code==='NOT_FOUND'?404:400) } })
api.post('/payments/webhooks/mock',async(c)=>{ if(process.env.NODE_ENV!=='development' && process.env.NODE_ENV!=='test')return c.json({error:'NOT_FOUND'},404); const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body||typeof body.eventId!=='string'||typeof body.paymentIntentId!=='string'||!['succeeded','failed'].includes(String(body.status)))return c.json({error:'INVALID_INPUT'},400); const payload={eventId:body.eventId,paymentIntentId:body.paymentIntentId,status:body.status as 'succeeded'|'failed',providerPaymentId:typeof body.providerPaymentId==='string'?body.providerPaymentId:undefined,failureReason:typeof body.failureReason==='string'?body.failureReason:undefined}; const signed=signMockWebhook(payload); try { return c.json(await verifyAndHandleWebhook('mock-payment',signed.rawBody,signed.signature)) } catch(error){ const code=error instanceof Error?error.message:'WEBHOOK_FAILED'; return c.json({error:code},code==='NOT_FOUND'?404:400) } })
api.get('/me/payments/:id/events',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const item=await paymentStore.find(c.req.param('id')); if(!item||item.userId!==user.id)return c.json({error:'NOT_FOUND'},404); return c.json({items:await paymentStore.events(item.id)}) })
api.post('/bookings/:id/confirm',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const limited=await tooMany(c,'booking-confirm',6,10*60*1000); if(limited)return limited; const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body||typeof body.previewToken!=='string')return c.json({error:'INVALID_INPUT'},400); try { const item=await confirmBooking(user.id,c.req.param('id'),body.previewToken); audit({type:'BOOKING_CONFIRMED',userId:user.id,ip:requestIp(c),metadata:{bookingId:item.id}}); emitCommunication(user,{userId:user.id,type:'BOOKING_CONFIRMED',category:'transactional',title:'Бронирование подтверждено',body:`Поездка ${item.id} подтверждена.`,payload:{bookingId:item.id}}); return c.json({item}) } catch(error){ const code=error instanceof Error?error.message:'BOOKING_CONFIRM_FAILED'; const map:Record<string,400 | 404 | 409>={NOT_FOUND:404,INVALID_PREVIEW_TOKEN:409,PREVIEW_EXPIRED:409,PRICE_CHANGED:409,OFFER_UNAVAILABLE:409,NATIVE_BOOKING_UNAVAILABLE:409,NATIVE_BOOKING_DISABLED:409,NATIVE_CHECKOUT_DISABLED:409}; return c.json({error:code},map[code]??400) } })
api.post('/bookings',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const limited=await tooMany(c,'booking-create',8,10*60*1000); if(limited)return limited; const key=c.req.header('Idempotency-Key'); if(!key || key.length<8 || key.length>128)return c.json({error:'IDEMPOTENCY_KEY_REQUIRED'},400); const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null; if(!body || typeof body.offerId!=='string' || typeof body.providerId!=='string' || !Array.isArray(body.passengers) || !body.contact || typeof body.contact!=='object')return c.json({error:'INVALID_INPUT'},400); const contact=body.contact as Record<string,unknown>; if(typeof contact.email!=='string')return c.json({error:'INVALID_CONTACT'},400); const consent=body.consent&&typeof body.consent==='object'?body.consent as Record<string,unknown>:null; if(!consent||consent.termsAccepted!==true||typeof consent.termsVersion!=='string'||typeof consent.privacyVersion!=='string')return c.json({error:'CONSENT_REQUIRED'},400); try { const item=await createBooking(user.id,{offerId:body.offerId,providerId:body.providerId,passengers:body.passengers as never,contact:{email:contact.email,phone:typeof contact.phone==='string'?contact.phone:undefined,address:contact.address&&typeof contact.address==='object'?contact.address as {country:string;city:string;address:string;zip?:string}:undefined},promoCode:typeof body.promoCode==='string'?body.promoCode.trim():undefined,idempotencyKey:key,consent:{termsAccepted:true,termsVersion:consent.termsVersion,privacyVersion:consent.privacyVersion}}); audit({type:'BOOKING_CREATED',userId:user.id,ip:requestIp(c),metadata:{bookingId:item.id}}); emitCommunication(user,{userId:user.id,type:'BOOKING_CREATED',category:'transactional',title:'Бронирование создано',body:`Заявка ${item.id} создана. Мы сохранили детали поездки и проверили актуальную цену.`,payload:{bookingId:item.id}}); return c.json({item},201) } catch(error){ const code=error instanceof Error?error.message:'BOOKING_FAILED'; const map:Record<string,400 | 404 | 409>={PROVIDER_NOT_FOUND:404,OFFER_NOT_FOUND:404,OFFER_UNAVAILABLE:409,PRICE_CHANGED:409,INVALID_PASSENGERS:400,PRICE_CHECK_UNAVAILABLE:409,PAYMENT_REQUIRED:409,NATIVE_CHECKOUT_DISABLED:409}; if(code.startsWith('PROMO_INVALID:')) return c.json({error:'PROMO_INVALID',message:code.slice('PROMO_INVALID:'.length)},400); return c.json({error:code},map[code]??400) } })
api.post('/me/bookings/:id/cancel',async(c)=>{ const user=await requireUser(c); if(!user)return c.json({error:'UNAUTHORIZED'},401); const existing=await bookingStore.find(c.req.param('id')); if(!existing||existing.userId!==user.id)return c.json({error:'NOT_FOUND'},404); if(['confirmed','provider_booking'].includes(existing.status))return c.json({error:'PROVIDER_CANCELLATION_REQUIRED'},409); if(['cancelled','failed','expired'].includes(existing.status))return c.json({item:existing}); const item=await bookingStore.cancel(user.id,c.req.param('id')); return c.json({item}) })

async function requireUser(c: Context) {
  const active = await currentUser(c)
  if (!active?.user) return null
  if (active.user.status !== 'active') return null
  return active.user
}

api.get('/me/personalization', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  return c.json({ favorites: personalizationStore.getFavorites(user.id), viewed: personalizationStore.getViewed(user.id), savedSearches: await savedSearches(user.id), preferences: personalizationStore.getPreferences(user.id) })
})

api.post('/me/favorites/:tourId', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  const tourId = c.req.param('tourId')
  const isFavorite = personalizationStore.toggleFavorite(user.id, tourId)
  return c.json({ tourId, isFavorite })
})

api.post('/me/viewed/:tourId', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  return c.json({ items: personalizationStore.addViewed(user.id, c.req.param('tourId')) })
})

api.get('/me/saved-searches', async c => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' },401)
  c.header('Cache-Control','private, no-store')
  return c.json({items:await savedSearches(user.id)})
})

api.post('/me/saved-searches', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  const body = await c.req.json().catch(() => null) as { name?: unknown; params?: unknown } | null
  if (!body || typeof body.name !== 'string' || !body.name.trim() || !body.params || typeof body.params !== 'object') return c.json({ error: 'INVALID_INPUT' }, 400)
  if (Array.isArray(body.params) || JSON.stringify(body.params).length>4096 || Object.values(body.params).some(v=>typeof v!=='string' && typeof v!=='number')) return c.json({error:'INVALID_INPUT'},400)
  return c.json({ item: await saveSearch(user.id, body.name, body.params as Record<string, string | number | undefined>) }, 201)
})

api.delete('/me/saved-searches/:id', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  const deleted = await removeSearch(user.id, c.req.param('id'))
  return deleted ? c.json({ ok: true }) : c.json({ error: 'NOT_FOUND' }, 404)
})

api.patch('/me/preferences', async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: 'UNAUTHORIZED' }, 401)
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return c.json({ error: 'INVALID_INPUT' }, 400)
  return c.json({ preferences: personalizationStore.updatePreferences(user.id, body as never) })
})
api.post('/auth/forgot-password',async(c)=>{if(!publicContactDeliveryAvailable())return c.json({error:'AUTH_CONTACT_DELIVERY_UNAVAILABLE'},503);const limited=await tooMany(c,'forgot-password',5,15*60*1000);if(limited)return limited;const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null;const identifier=body&&typeof body.identifier==='string'?body.identifier:'';if(!identifier)return c.json({error:'INVALID_INPUT'},400);const code=await requestPasswordReset(identifier);audit({type:'PASSWORD_RESET_REQUESTED',ip:requestIp(c)});return c.json({ok:true,demoOnlyResetCode:process.env.NODE_ENV==='production'?undefined:code})})
api.post('/auth/reset-password',async(c)=>{const limited=await tooMany(c,'reset-password',5,15*60*1000);if(limited)return limited;const body=await c.req.json().catch(()=>null) as Record<string,unknown>|null;if(!body||typeof body.code!=='string'||typeof body.password!=='string'||body.password.length<8)return c.json({error:'INVALID_INPUT'},400);const user=await resetPassword(body.code,body.password);if(!user)return c.json({error:'INVALID_OR_EXPIRED_CODE'},400);audit({type:'PASSWORD_RESET_COMPLETED',userId:user.id,ip:requestIp(c)});return c.json({ok:true})})

export type AppType = typeof app
export default app
