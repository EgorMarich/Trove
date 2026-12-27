const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const SLUG = /^[a-zA-Z0-9_-]{1,64}$/

export type JourneyContext = { id: string; source: string; medium: string | null; campaign: string | null }
export function parseJourney(value: unknown): JourneyContext | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const item = value as Record<string, unknown>
  if (typeof item.id !== 'string' || !UUID_V4.test(item.id)) return null
  const slug = (candidate: unknown) => typeof candidate === 'string' && SLUG.test(candidate) ? candidate.toLowerCase() : null
  const source = slug(item.source)
  return { id: item.id.toLowerCase(), source: source ?? 'direct', medium: source ? slug(item.medium) : null, campaign: source ? slug(item.campaign) : null }
}

export type Stage = 'visit' | 'search' | 'view' | 'compare' | 'partner'
export function clientStage(event: string, payload: Record<string, unknown>): Exclude<Stage, 'partner'> | null {
  if (event === 'conversion_visit') return 'visit'
  if (event === 'catalog_search_started') return 'search'
  if (event === 'offer_viewed' && typeof payload.offerId === 'string' && /^[^\s\x00-\x1f\x7f]{1,256}$/.test(payload.offerId)) return 'view'
  if (['comparison_opened', 'comparison_share_opened'].includes(event) &&
      typeof payload.count === 'number' && Number.isInteger(payload.count) && payload.count >= 2 && payload.count <= 3) return 'compare'
  return null
}
export const conversionOnlyEvent = (event: string) => event === 'conversion_visit' || event === 'catalog_search_started'

export type FunnelState = {
  searched: boolean; viewed: boolean; compared: boolean; referred: boolean;
  viewed_after_search: boolean; compared_after_search_view: boolean;
  referred_after_search_view: boolean; referred_after_comparison: boolean;
}
export const emptyFunnel = (): FunnelState => ({
  searched: false, viewed: false, compared: false, referred: false,
  viewed_after_search: false, compared_after_search_view: false,
  referred_after_search_view: false, referred_after_comparison: false,
})
// Ordered server-observed milestones. Direct entries are included in standalone
// reach counters; they cannot fabricate an earlier stage of the ordered funnel.
export function advanceFunnel(previous: FunnelState, stage: Stage): FunnelState {
  const next = { ...previous }
  if (stage === 'search') next.searched = true
  if (stage === 'view') {
    next.viewed = true
    if (previous.searched) next.viewed_after_search = true
  }
  if (stage === 'compare') {
    next.compared = true
    if (previous.viewed_after_search) next.compared_after_search_view = true
  }
  if (stage === 'partner') {
    next.referred = true
    if (previous.viewed_after_search) next.referred_after_search_view = true
    if (previous.compared_after_search_view) next.referred_after_comparison = true
  }
  return next
}

export function reportDays(value: unknown): 7 | 30 | 90 | null {
  if (value === undefined || value === '30') return 30
  if (value === '7') return 7
  if (value === '90') return 90
  return null
}
