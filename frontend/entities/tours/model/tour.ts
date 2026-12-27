import type { Tour, TourMeal } from '../../../types/tours'

export const formatPrice = (price: number, currency: Tour['currency'] = 'RUB') =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price)

export const mealLabel = {
  'BB': 'Завтраки',
  'RO': 'Без питания',
  'HB': 'Полупансион',
  'FB': 'Полный пансион',
  'AI': 'Всё включено',
  'UAI': 'Ультра всё включено',
} as const satisfies Record<TourMeal, string>



export const badgeLabel: Record<NonNullable<Tour['badge']>, string> = {
  recommended: 'Выбор Trove', hot: 'Горящее', sale: 'Цена снизилась', new: 'Новинка',
}
