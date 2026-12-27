import 'dotenv/config'
import { serve } from '@hono/node-server'
import app from './index'
import { closeDatabase } from './infrastructure/database/client'
import { closeRedis } from './infrastructure/redis/client'
import { startReconciliationWorker } from './infrastructure/operations/reconciliation-worker'
import { startConversionRetention } from './modules/analytics/conversion-retention'
import { startRadarWorker } from './modules/radar/worker'
import { logger } from './infrastructure/observability/logger'
import { startMarketingAutomationWorker } from './infrastructure/operations/marketing-automation-worker'

import { startTelegramWorker } from './modules/telegram/worker'

const port = Number(process.env.PORT || 3001)
const hostname = process.env.HOST || '127.0.0.1'

const server = serve({ fetch: app.fetch, port, hostname })
const stopReconciliationWorker = startReconciliationWorker()
const stopMarketingAutomationWorker = startMarketingAutomationWorker()
const stopRadarWorker = startRadarWorker()
const stopConversionRetention = startConversionRetention()
const stopTelegramWorker = startTelegramWorker()

let shuttingDown = false
async function shutdown(signal: string) {
  if (shuttingDown) return
  shuttingDown = true
  logger.info('shutdown requested', { signal })
  stopReconciliationWorker()
  stopMarketingAutomationWorker()
  server.close(async () => {
    await Promise.allSettled([stopRadarWorker(), stopConversionRetention(), stopTelegramWorker()])
    await Promise.allSettled([closeDatabase(), closeRedis()])
    process.exit(0)
  })
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))

logger.info('server listening', { hostname, port })
