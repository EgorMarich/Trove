import type { PaymentProvider } from './types'
import { mockPaymentProvider } from './mock'
import { yookassaPaymentProvider, yookassaPaymentProviderConfigured } from './yookassa'

export const paymentProviders: PaymentProvider[] = [mockPaymentProvider, ...(yookassaPaymentProviderConfigured ? [yookassaPaymentProvider] : [])]

export function getPaymentProvider(id = process.env.PAYMENT_PROVIDER || (process.env.NODE_ENV === 'production' ? 'disabled' : 'mock-payment')) {
  if (process.env.NODE_ENV === 'production' && id === 'mock-payment') return undefined
  return paymentProviders.find((provider) => provider.id === id)
}
