import { bookingProviderById, providerById } from '../providers'
import { nativeCheckoutAllowed } from './model'

export function assertNativeCheckout(providerId: string) {
  if (!nativeCheckoutAllowed(providerId, providerById(providerId)?.capabilities, Boolean(bookingProviderById(providerId)), { NODE_ENV: process.env.NODE_ENV, PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER })) {
    throw new Error('NATIVE_CHECKOUT_DISABLED')
  }
}
