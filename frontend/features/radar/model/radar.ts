export type Currency = 'RUB' | 'EUR' | 'USD'
export type RadarMode = 'observed' | 'scheduled'
export interface RadarPoint {
  id: string
  watchId: string
  amount: number
  observedAt: string
  alertFrom: number | null
  readAt: string | null
}
export interface RadarWatch {
  id: string
  offerId: string
  providerId: 'sletat' | 'booking-com'
  snapshot: {
    hotel: string; destination: string; city: string; image?: string; departureDate: string;
    duration: number; departure: string; adults: number; children: number; meal: string; room: string
  }
  mode: RadarMode
  currency: Currency
  basis: 'full' | 'offer' | 'booking_display'
  initialPrice: number
  lastPrice: number
  threshold: number
  status: 'tracking' | 'unavailable' | 'error' | 'expired'
  lastObservedAt: string
  lastCheckedAt: string | null
  refreshResult?: "matched" | "partial" | "missing" | "ambiguous" | "error" | null
  createdAt: string
  history: RadarPoint[]
}
export interface RadarResponse {
  smartUnread?: number
  items: RadarWatch[]
  alerts: RadarPoint[]
  unread: number
  scheduledChecksEnabled: boolean
}
export const money = (amount: number, currency: Currency) => new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format(amount)
export const day = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
export const timestamp = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value))
export const providerName = (id: string) => id === 'booking-com' ? 'Booking.com' : 'Слетать.ру'
export const basisName = (basis: RadarWatch['basis']) => basis === 'full' ? 'Полная цена пакета из источника' : basis === 'booking_display' ? 'Цена проживания из источника' : 'Цена предложения, состав уточняется'
export const priceDelta = (initial: number, latest: number) => Math.round((latest - initial) * 100) / 100
export const statusLabel = (item: RadarWatch, scheduled: boolean) => {
  if (item.status === 'expired') return 'Дата поездки наступила'
  if (item.status === 'unavailable') return 'Точный вариант не найден'
  if (item.status === 'error') return 'Последняя проверка не удалась'
  if (item.refreshResult === "matched") return "Цена обновлена по результатам поиска"
  if (item.refreshResult === "missing") return "В последнем поиске тур не найден"
  if (item.refreshResult === "partial") return "Получили неполный ответ, цену сохранили"
  if (item.refreshResult === "ambiguous") return "Цены различаются, ждём уточнения"
  if (item.refreshResult === "error") return "Не удалось обновить цену"
  if (item.mode === 'observed') return 'Ожидаем новое наблюдение'
  return scheduled ? 'Автопроверка включена' : 'Автопроверка выключена'
}
