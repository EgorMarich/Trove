/** Paths are deliberately restricted to public travel and customer views.
 * Never redirect arbitrary input, the admin area, checkout or authentication. */
export const MINI_ROOT = '/telegram'

export function miniRoot(path: string): string | null {
  const match = /^(\/(?:ru|en|es|kk))?\/telegram(?:\/|$)/.exec(path)
  return match ? (match[1] ?? '') + MINI_ROOT : null
}

export function travelPath(current: string, destination: string): string {
  const root = miniRoot(current)
  if (!root) return destination
  if (destination === '/') return root
  if (destination === '/#search') return root + '/search'
  if (destination === '/account') return root + '/profile'
  if (destination === '/account/radar') return root + '/radar'
  if (['/tours', '/favorites', '/compare'].includes(destination)) return root + destination
  if (destination.startsWith('/tours/')) {
    try {
      const offer = decodeURIComponent(destination.slice('/tours/'.length))
      if (/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(offer)) return root + '/tours/' + encodeURIComponent(offer)
    } catch { /* malformed encoding is not mapped */ }
  }
  return destination
}

export function miniSection(path: string): 'home' | 'search' | 'favorites' | 'radar' | 'profile' | 'compare' | null {
  const root = miniRoot(path)
  if (!root) return null
  const rest = path.slice(root.length).replace(/\/$/, '')
  if (rest === '') return 'home'
  if (rest === '/search' || rest === '/tours' || rest.startsWith('/tours/')) return 'search'
  if (rest === '/favorites') return 'favorites'
  if (rest === '/radar') return 'radar'
  if (rest === '/profile') return 'profile'
  if (rest === '/compare') return 'compare'
  return null
}

export function miniBackPath(path: string, hasCatalog: boolean): string {
  const root = miniRoot(path) ?? MINI_ROOT
  if (path.startsWith(root + '/tours/')) return root + (hasCatalog ? '/tours' : '/search')
  if (path === root + '/tours') return root + '/search'
  return root
}

/** Frontend presentation gate; backend sessions remain the authority for all API calls. */
export function canRenderMini(input: {
  dev: boolean; preview: boolean; busy: boolean; inside: boolean; linked: boolean;
  verifiedUserId?: string | null; activeUserId?: string | null
}): boolean {
  if (input.busy) return false
  if (input.dev && input.preview) return true
  return Boolean(input.inside && input.linked && input.verifiedUserId && input.verifiedUserId === input.activeUserId)
}
