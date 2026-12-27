import { useRoute } from 'vue-router'
import { miniRoot, travelPath } from '../features/telegram/model/navigation'

/** Standard pages keep their existing routes; their Mini App wrappers use the
 * same UI but stay under the Telegram parent and its verified session gate. */
export function useTravelNavigation() {
  const route = useRoute()
  const currentSearch = useState<Record<string, string | undefined> | null>('trove-mini-catalog-query', () => null)
  const toTravel = (path: string) => travelPath(route.path, path)
  // From a tour or an empty saved list, resume the last real search instead
  // of requesting an unfiltered provider search.
  function travelLink(path: string) {
    const root = miniRoot(route.path)
    if (root && path === '/tours') return currentSearch.value
      ? { path: root + '/tours', query: currentSearch.value }
      : root + '/search'
    return toTravel(path)
  }
  const inMiniApp = () => miniRoot(route.path) !== null
  return { toTravel, travelLink, inMiniApp }
}
