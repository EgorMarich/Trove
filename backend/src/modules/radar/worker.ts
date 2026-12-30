import { channels, sendSmart } from './smart-alerts'
import { smartEnabled, preferSmart, runSmartSearch } from './smart'
import { logger } from '../../infrastructure/observability/logger'
import { runRadarChecks, scheduledChecksEnabled } from './service'
import { packageChecksEnabled, runPackageRefresh } from './package-refresh'

function schedule(task:()=>Promise<void>) {
  let running:Promise<void> | null = null
  const tick = () => {
    if (running) return
    running = task().catch(() => {
      logger.error('radar worker failed', { task:task.name })
    }).finally(() => { running = null })
  }
  const timer = setInterval(tick, 60_000)
  tick()
  return async () => { clearInterval(timer); await running }
}

export function startRadarWorker() {
  const stops:Array<()=>Promise<void>> = []
  if (channels().telegram || channels().email) stops.push(schedule(async function smartNotifications() {
    for (let i=0;i<20;i++) if (!await sendSmart()) break
  }))
  if (scheduledChecksEnabled()) stops.push(schedule(async function booking() {
    const count = await runRadarChecks()
    if (count) logger.info('radar price checks processed', { count })
  }))
  if (packageChecksEnabled() || smartEnabled()) stops.push(schedule(async function packages() {
    const smartFirst = smartEnabled() && (!packageChecksEnabled() || await preferSmart())
    const result = smartFirst
      ? await runSmartSearch() ?? await runPackageRefresh()
      : await runPackageRefresh() ?? await runSmartSearch()
    if (result) logger.info('radar package search processed', result)
  }))
  return async () => { await Promise.all(stops.map(stop=>stop())) }
}
