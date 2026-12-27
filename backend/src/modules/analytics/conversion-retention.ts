import { databaseEnabled } from '../../infrastructure/database/client'
import { logger } from '../../infrastructure/observability/logger'
import { purgeConversionJourneys } from './conversion-service'

export function startConversionRetention() {
  if (!databaseEnabled) return async () => {}
  let pending: Promise<void> | null = null
  const run = () => {
    if (pending) return
    pending = purgeConversionJourneys()
      .catch(() => { logger.warn('conversion retention failed') })
      .finally(() => { pending = null })
  }
  run()
  const timer = setInterval(run, 24 * 60 * 60 * 1000)
  timer.unref()
  return async () => { clearInterval(timer); await pending }
}
