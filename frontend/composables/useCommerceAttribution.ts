type Attribution = { source: string; medium: string | null; campaign: string | null; content: string | null }
const KEY = 'trove_commerce_attribution_v1'
const safeSlug = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value.toLowerCase() : null
const validate = (value: Record<string, unknown>): Attribution | null => {
  const source = safeSlug(value.source)
  return source ? { source, medium: safeSlug(value.medium), campaign: safeSlug(value.campaign), content: safeSlug(value.content) } : null
}

// Last explicitly tagged campaign, scoped to this browser tab. No account identifiers,
// full URLs, or arbitrary query strings are persisted or passed to the partner.
export function useCommerceAttribution() {
  const state = useState<Attribution | null>('commerce-attribution', () => null)
  function capture(query: Record<string, unknown>) {
    if (!import.meta.client) return
    const next = validate({ source: query.utm_source, medium: query.utm_medium, campaign: query.utm_campaign, content: query.utm_content })
    if (next) {
      state.value = next
      try { sessionStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage disabled */ }
    } else if (!state.value) {
      try {
        const previous = JSON.parse(sessionStorage.getItem(KEY) || 'null')
        if (previous && typeof previous === 'object') state.value = validate(previous)
      } catch { /* storage disabled or invalid */ }
    }
  }
  return { capture, attribution: state }
}
