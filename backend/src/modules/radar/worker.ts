import { logger } from '../../infrastructure/observability/logger'
import { runRadarChecks, scheduledChecksEnabled } from './service'

export function startRadarWorker() {
  if (!scheduledChecksEnabled()) return async () => {}
  let active = true
  let running: Promise<void> | null = null
  const tick = () => {
    if (!active || running) return
    running = runRadarChecks().then(count => {
      if (count) logger.info('radar price checks processed', { count })
    }).catch(error => {
      logger.error('radar worker failed', { error: error instanceof Error ? error.message : String(error) })
    }).finally(() => { running = null })
  }
  const timer = setInterval(tick, 60_000)
  tick()
  return async () => { active = false; clearInterval(timer); await running }
}
