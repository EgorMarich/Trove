import type { TravelProvider } from '../../shared/types/tour'
import { MockProviderA } from './mock-a/provider'
import { MockProviderB } from './mock-b/provider'
import { BookingComProvider } from './booking-com/provider'
import { MockBookingProvider } from './booking'
import type { BookingProvider } from '../../shared/types/tour'
import { SletatProvider } from './sletat/provider'

const bookingCom = new BookingComProvider()
export const providers: TravelProvider[] = [ bookingCom, new SletatProvider(process.env.SLETAT_LOGIN ?? '', process.env.SLETAT_PASSWORD ?? '')]
const bookingProviders: BookingProvider[] = [new MockBookingProvider(), bookingCom]
export const bookingProviderById = (id: string) => bookingProviders.find((provider) => provider.id === id)
export const providerById = (id: string) => providers.find((provider) => provider.id === id)
export const providerHealthById = (id: string) => providers.find((provider) => provider.id === id)
export { BookingComOrdersClient } from './booking-com/orders'
