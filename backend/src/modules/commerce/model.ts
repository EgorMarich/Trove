import type { ProviderCapabilities } from '../../shared/types/tour'

export const PARTNERS = [
  { id: 'travelata', name: 'Travelata', env: 'COMMERCE_TRAVELATA_LINK' },
  { id: 'level-travel', name: 'Level.Travel', env: 'COMMERCE_LEVEL_TRAVEL_LINK' },
] as const
export type PartnerId = typeof PARTNERS[number]['id']
export const CLICK_ID = /^trv_[a-f0-9]{32}$/
const SLUG = /^[a-zA-Z0-9_-]{1,64}$/
const ORDER_ID = /^[a-zA-Z0-9_.:-]{1,100}$/
const OFFER_ID = /^[^\s\x00-\x1f\x7f]{1,256}$/
export const SALE_STATUSES = ['pending', 'confirmed', 'rejected'] as const
export const CURRENCIES = ['RUB', 'USD', 'EUR'] as const

// This is an offer-level commerce contract, distinct from technical API capabilities.
export function commerceMode(providerId: string, capabilities: ProviderCapabilities, inventory?: string) {
  return {
    mode: providerId === 'sletat' && inventory === 'package' ? 'partner-search'
      : providerId === 'booking-com' && inventory === 'hotel' && capabilities.redirect ? 'offer-redirect'
      : 'search-only',
    nativeCheckout: false,
  } as const
}

// A real checkout must stay closed until a reservation/hold and payment lifecycle
// have been reviewed end-to-end. Only the deterministic local mock can be used in tests.
export function nativeCheckoutAllowed(providerId: string, capabilities: ProviderCapabilities | undefined, hasBookingAdapter: boolean, env: { NODE_ENV?: string; PAYMENT_PROVIDER?: string }) {
  return providerId === 'mock-a' && capabilities?.booking === true && capabilities.priceCheck === true
    && hasBookingAdapter && (env.NODE_ENV === 'test' || env.NODE_ENV === 'development')
    && (env.PAYMENT_PROVIDER || 'mock-payment') === 'mock-payment'
}

export function configuredPartnerLink(value: unknown): URL | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.host !== 'tp.st' || url.username || url.password || url.hash
      || !/^\/[a-zA-Z0-9_-]{3,80}$/.test(url.pathname)) return null
    return url
  } catch { return null }
}

export function affiliateUrl(link: string, clickId: string) {
  const url = configuredPartnerLink(link)
  if (!url || !CLICK_ID.test(clickId)) throw new Error('INVALID_PARTNER_LINK')
  url.searchParams.set('sub_id', clickId)
  return url.toString()
}

export function configuredPartners(env: Record<string, string | undefined>) {
  return env.COMMERCE_AFFILIATE_ENABLED === 'true'
    ? PARTNERS.filter(partner => configuredPartnerLink(env[partner.env])).map(partner => ({
        id: partner.id, name: partner.name, link: env[partner.env]!,
      }))
    : []
}

export function attribution(value: unknown) {
  const item = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const slug = (key: string) => typeof item[key] === 'string' && SLUG.test(item[key] as string)
    ? (item[key] as string).toLowerCase() : null
  const source = slug('source')
  return {
    source: source ?? 'direct',
    medium: source ? slug('medium') : null,
    campaign: source ? slug('campaign') : null,
    content: source ? slug('content') : null,
  }
}
const isPartner = (value: unknown): value is PartnerId => PARTNERS.some(partner => partner.id === value)

export function parseClick(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  if (!isPartner(body.partnerId) || typeof body.offerId !== 'string' || !OFFER_ID.test(body.offerId)) return null
  return { partnerId: body.partnerId, offerId: body.offerId, attribution: attribution(body.attribution) }
}

export function parseSale(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  if (!isPartner(body.partnerId) || typeof body.clickId !== 'string' || !CLICK_ID.test(body.clickId)
    || typeof body.orderId !== 'string' || !ORDER_ID.test(body.orderId)
    || !SALE_STATUSES.includes(body.status as typeof SALE_STATUSES[number])
    || !CURRENCIES.includes(body.currency as typeof CURRENCIES[number])
    || typeof body.commission !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(body.commission)) return null
  return {
    partnerId: body.partnerId, clickId: body.clickId, orderId: body.orderId,
    status: body.status as typeof SALE_STATUSES[number], currency: body.currency as typeof CURRENCIES[number],
    commission: body.commission,
  }
}
