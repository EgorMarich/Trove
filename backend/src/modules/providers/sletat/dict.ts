const BASE = 'https://module.sletat.ru/Main.svc'

const HEADERS = {
  Referer: 'https://sletat.ru/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
}

type Country = { Id: number; Name: string }

let countriesCache: Promise<Map<number, string>> | null = null
let mealsCache: Promise<Map<string, number>> | null = null
let starsCache: Promise<Map<string, number>> | null = null

export function loadStars(login: string, password: string): Promise<Map<string, number>> {
  if (starsCache) return starsCache

  const promise = (async () => {
    const url = new URL(`${BASE}/GetHotelStars`)
    url.searchParams.set('login', login)
    url.searchParams.set('password', password)
    const res = await fetch(url.toString(), { headers: HEADERS })
    const json = await res.json()
    const data = json?.GetHotelStarsResult?.Data ?? []
    return new Map<string, number>(
      data.map((s: any): [string, number] => [String(s.Name), Number(s.Id)]),
    )
  })().catch((e) => {
    starsCache = null
    throw e
  })

  starsCache = promise
  return promise
}

export function loadMeals(login: string, password: string): Promise<Map<string, number>> {
  if (mealsCache) return mealsCache

  const promise = (async () => {
    const url = new URL(`${BASE}/GetMeals`)
    url.searchParams.set('login', login)
    url.searchParams.set('password', password)
    const res = await fetch(url.toString(), { headers: HEADERS })
    const json = await res.json()
    const data = json?.GetMealsResult?.Data ?? []
    return new Map<string, number>(
      data.map((m: any): [string, number] => [String(m.Name), Number(m.Id)]),
    )
  })().catch((e) => {
    mealsCache = null
    throw e
  })

  mealsCache = promise
  return promise
}

export function loadCountries(login: string, password: string): Promise<Map<number, string>> {
  if (!countriesCache) {
    countriesCache = (async () => {
      const url = new URL(`${BASE}/GetCountries`)

      const res = await fetch(url.toString(), { headers: HEADERS })
      if (!res.ok) throw new Error(`Sletat GetCountries HTTP ${res.status}`)
      const json = await res.json()
      const data: Country[] = json?.GetCountriesResult?.Data ?? []

      return new Map(data.map((c) => [c.Id, c.Name]))
    })().catch((e) => {
      countriesCache = null 
      throw e
    })
  }
  return countriesCache
}