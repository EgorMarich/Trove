import 'dotenv/config'
import { bookingConfig } from '../src/modules/providers/booking-com/config'
import { BookingComProvider } from '../src/modules/providers/booking-com/provider'
import { SletatProvider } from '../src/modules/providers/sletat/provider'

async function main() {
  const live = process.argv.includes('--live')
  const booking = bookingConfig(), sletat = Boolean(process.env.SLETAT_LOGIN && process.env.SLETAT_PASSWORD)
  console.log('Booking.com:', booking.configured ? 'configured (not verified)' : 'missing or invalid: ' + booking.issues.join(', '))
  console.log('Booking.com mapped cities:', Object.keys(booking.cities).length, 'native booking:', booking.nativeBooking)
  console.log('Sletat:', sletat ? 'configured (not verified)' : 'missing SLETAT_LOGIN / SLETAT_PASSWORD')
  console.log('Sletat actualization enabled:', process.env.SLETAT_ACTUALIZATION_ENABLED === 'true')
  if (!live) return
  // The live probe only searches; never invokes orders/create, payment, booking or actualization.
  if (booking.configured) {
    const destination = Object.keys(booking.cities)[0]
    const date = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0,10)
    if (!booking.cityId(destination)) console.log('Booking.com live: skipped; map a test city first')
    else {
      try {
        const items = await new BookingComProvider().search({ destination, dateFrom: date(30), dateTo: date(33), guests: 2 })
        console.log('Booking.com live search/detail:', items.length ? `OK (${items.length} normalized products)` : 'NO NORMALIZED OFFERS (check inventory/date/permissions)')
      } catch (error) { console.error('Booking.com live probe failed:', error instanceof Error && /^BOOKING_[A-Z0-9_]+$/.test(error.message) ? error.message : 'TRANSPORT_OR_SCHEMA_ERROR'); process.exitCode = 1 }
    }
  }
  if (sletat) {
    const destination = process.env.SLETAT_PROBE_DESTINATION
    if (!destination) console.log('Sletat live: skipped; set SLETAT_PROBE_DESTINATION to a supported country')
    else try {
      const result = await new SletatProvider(process.env.SLETAT_LOGIN!, process.env.SLETAT_PASSWORD!).search({ destination, departure: 'Москва', guests: 2 })
      console.log('Sletat live search:', result.items.length, 'offers; partial:', !!result.partial)
    } catch { console.error('Sletat live probe failed; check access, dictionaries and search quota'); process.exitCode = 1 }
  }
}
void main().catch(() => { console.error('Provider check failed'); process.exitCode = 1 })
