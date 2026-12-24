const DEFAULT_BASE = 'https://demandapi-sandbox.booking.com/3.2'
const ALLOWED_BASES = [DEFAULT_BASE, 'https://demandapi.booking.com/3.2']
const validCity = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v !== 0
export function bookingConfig(env = process.env) {
  const baseUrl = (env.BOOKING_API_BASE_URL || DEFAULT_BASE).replace(/\/$/, '')
  const currency = (env.BOOKING_CURRENCY || 'EUR').toUpperCase()
  const bookerCountry = (env.BOOKING_BOOKER_COUNTRY || 'ru').toLowerCase()
  const issues: string[] = []
  if (!ALLOWED_BASES.includes(baseUrl)) issues.push('BOOKING_API_BASE_URL')
  if (!env.BOOKING_API_KEY?.trim()) issues.push('BOOKING_API_KEY')
  if (!/^\d+$/.test(env.BOOKING_AFFILIATE_ID || '')) issues.push('BOOKING_AFFILIATE_ID')
  if (!['RUB', 'USD', 'EUR'].includes(currency)) issues.push('BOOKING_CURRENCY')
  if (!/^[a-z]{2}$/.test(bookerCountry)) issues.push('BOOKING_BOOKER_COUNTRY')
  const cities: Record<string, number> = Object.create(null)
  try {
    const map = JSON.parse(env.BOOKING_CITY_MAP_JSON || '{}')
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error()
    for (const [key, value] of Object.entries(map)) {
      if (!key.trim() || !validCity(value)) throw new Error()
      cities[key.trim().toLowerCase()] = value
    }
  } catch { issues.push('BOOKING_CITY_MAP_JSON') }
  const defaultCity = env.BOOKING_DEFAULT_CITY_ID?.trim() ? Number(env.BOOKING_DEFAULT_CITY_ID) : undefined
  if (defaultCity !== undefined && !validCity(defaultCity)) issues.push('BOOKING_DEFAULT_CITY_ID')
  return {
    baseUrl, currency, bookerCountry, cities, defaultCity, issues,
    configured: issues.length === 0,
    nativeBooking: issues.length === 0 && env.BOOKING_NATIVE_BOOKING_ENABLED === 'true',
    cityId(destination?: string) { return destination?.trim() ? cities[destination.trim().toLowerCase()] : defaultCity },
  }
}
