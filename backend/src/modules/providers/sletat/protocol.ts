import type { OfferDetails, NormalizedTour } from '../../../shared/types/tour'

export const sletatCurrency = (value: unknown): NormalizedTour['currency'] | undefined => {
  const code = String(value ?? '').toUpperCase()
  if (code === 'RUB' || code === 'RUR') return 'RUB'
  if (code === 'USD' || code === 'EUR') return code
}
export function positiveAmount(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return
  const normalized = String(value).replace(/[\s\u00a0]/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(normalized)) return
  const amount = Number(normalized)
  if (Number.isFinite(amount) && amount > 0 && amount <= 1e10) return amount
}
const id = (v: unknown) => /^\d{1,20}$/.test(String(v ?? '')) && Number(v) > 0 ? String(v) : undefined
export interface SletatReference { sourceId: string; offerId: string; countryId: string; requestId: number; currency: NormalizedTour['currency'] }
export function referenceFromRow(row: unknown[], requestId: number): SletatReference | undefined {
  const sourceId = id(row[1]), offerId = id(row[0]), countryId = id(row[30]), currency = sletatCurrency(row[43])
  if (sourceId && offerId && countryId && currency && Number.isSafeInteger(requestId) && requestId > 0)
    return { sourceId, offerId, countryId, requestId, currency }
}
export function loadState(payload: any) {
  const result = payload?.GetLoadStateResult
  if (result?.IsError || !Array.isArray(result?.Data)) throw new Error('SLETAT_INVALID_LOAD_STATE')
  const rows = result.Data
  return {
    complete: rows.length > 0 && rows.every((row: any) => row.IsProcessed === true || row.IsError === true || row.IsSkipped === true || row.IsTimeout === true),
    partial: rows.some((row: any) => row.IsError === true || row.IsTimeout === true || row.IsSkipped === true),
    names: new Map<string, string>(rows.filter((row: any) => id(row.Id) && typeof row.Name === 'string').map((row: any) => [String(row.Id), row.Name])),
  }
}
const str = (v: unknown) => typeof v === 'string' ? v.trim().slice(0, 500) : undefined
export function parseActualization(payload: any, ref: SletatReference): OfferDetails {
  const checkedAt = new Date().toISOString()
  const result = payload?.ActualizePriceResult
  const data = result?.Data
  if (!data || result.IsError || data.isError) return { status: 'error', checkedAt }
  if (data.isCompleted !== true) return { status: 'pending', checkedAt }
  if (data.isFound === false) return { status: 'unavailable', checkedAt }
  if (data.isFound !== true || !Array.isArray(data.data)) return { status: 'error', checkedAt }
  const row = data.data
  const currency = sletatCurrency(row[23])
  const price = positiveAmount(row[19])
  const hotelAvailability = ({ '0': 'available', '1': 'unavailable', '2': 'on_request' } as const)[String(row[13]) as '0' | '1' | '2']
  const services = Array.isArray(data.resources) ? data.resources
    .filter((resource: any) => resource?.isChecked === true && resource?.isEnabled === true && str(resource.name))
    .slice(0, 40).map((resource: any) => ({ name: str(resource.name)! })) : undefined
  return { status: hotelAvailability === 'unavailable' ? 'unavailable' : 'observed', checkedAt,
    quote: price && currency === ref.currency ? { amount: price, currency } : undefined,
    operator: str(row[25]), tourName: str(row[3]), hotelAvailability,
    transportIncluded: [true, 1, '1'].includes(row[12]) ? true : [false, 0, '0'].includes(row[12]) ? false : undefined,
    services,
  }
}
