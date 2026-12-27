const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const SLUG = /^[a-zA-Z0-9_-]{1,64}$/
export const IDLE_MS = 30 * 60 * 1000
export type Campaign = { source: string; medium: string | null; campaign: string | null }
export type Journey = Campaign & { id: string; lastSeen: number }
const direct: Campaign = { source: 'direct', medium: null, campaign: null }
export function parseCampaign(value: unknown): Campaign | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const item = value as Record<string, unknown>
  const slug = (v: unknown) => typeof v === 'string' && SLUG.test(v) ? v.toLowerCase() : null
  const source = slug(item.source)
  return source ? { source, medium: slug(item.medium), campaign: slug(item.campaign) } : null
}

export function nextJourney(previous: unknown, campaign: Campaign, now: number, generateId: () => string): Journey | null {
  const old = previous && typeof previous === 'object' ? previous as Partial<Journey> : null
  const attribution = parseCampaign(campaign) ?? direct
  const valid = old && typeof old.id === 'string' && UUID_V4.test(old.id)
    && typeof old.lastSeen === 'number' && Number.isFinite(old.lastSeen) && now >= old.lastSeen && now - old.lastSeen < IDLE_MS
    && old.source === attribution.source && old.medium === attribution.medium && old.campaign === attribution.campaign
  const id = valid ? old.id! : generateId()
  if (!UUID_V4.test(id)) return null
  return { id, ...attribution, lastSeen: now }
}

const CLIENT_EVENTS = new Set(['conversion_visit', 'catalog_search_started', 'offer_viewed', 'comparison_opened', 'comparison_share_opened'])
export function shouldAttachJourney(path: string, method: unknown, body: unknown) {
  if (String(method).toUpperCase() !== 'POST' || !body || typeof body !== 'object' || Array.isArray(body)) return false
  if (path === '/api/commerce/clicks') return true
  return path === '/api/events' && CLIENT_EVENTS.has((body as {event?: string}).event ?? '')
}

const KEY = 'trove_conversion_journey_v1'
let memory: Journey | null = null
export function browserJourney(): Omit<Journey, 'lastSeen'> | null {
  try { return readBrowserJourney() } catch { return null }
}
function readBrowserJourney(): Omit<Journey, 'lastSeen'> | null {
  if (typeof window === 'undefined' || !window.crypto?.randomUUID) return null
  if (navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return null
  const search = new URLSearchParams(window.location.search)
  const tagged = parseCampaign({ source: search.get('utm_source'), medium: search.get('utm_medium'), campaign: search.get('utm_campaign') })
  let previous: unknown = memory
  let storedCampaign: Campaign | null = null
  try {
    if (!previous) previous = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    storedCampaign = parseCampaign(JSON.parse(sessionStorage.getItem('trove_commerce_attribution_v1') || 'null'))
  } catch { /* no storage: current page and memory still work */ }
  // A current explicit tag takes precedence over the previous tab campaign.
  const campaign = tagged ?? storedCampaign ?? parseCampaign(previous) ?? direct
  const next = nextJourney(previous, campaign, Date.now(), () => window.crypto.randomUUID())
  if (!next) return null
  memory = next
  try { sessionStorage.setItem(KEY, JSON.stringify(next)) } catch { /* keep memory only */ }
  const { lastSeen: _, ...context } = next
  return context
}

export function publicJourneyPath(path: string) {
  return path === '/' || /^\/(tours|compare|hot|guides)(\/|$)/.test(path)
}
