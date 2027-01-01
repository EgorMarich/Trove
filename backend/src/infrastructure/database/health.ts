import { existsSync, readdirSync } from 'node:fs'
import { databaseEnabled, query } from './client'

// The source and tsup bundle live at different depths. Read the same files
// as scripts/migrate.mjs once per process, including both 003 migrations.
function migrationFiles() {
  const directories = [new URL('../db/migrations/', import.meta.url), new URL('../../../db/migrations/', import.meta.url)]
  const directory = directories.find(path=>existsSync(path))
  if (!directory) return []
  return readdirSync(directory).filter(name=>name.endsWith('.sql'))
}
const expected = migrationFiles()
const relations = [
  'users','commerce_clicks','commerce_sales','conversion_journeys','conversion_journey_clicks',
  'radar_watches','radar_price_points','radar_sletat_gate','offer_prices','trove_saved_searches',
  'telegram_identities','telegram_contacts','telegram_init_proofs','telegram_link_challenges',
  'telegram_webhook_updates','telegram_outbox','telegram_radar_queue','notification_choices',
  'email_confirmations','smart_searches','smart_jobs','smart_hits','smart_grants','smart_deliveries',
  'tour_inquiries','inquiry_events',
]

export async function getDatabaseHealth() {
  const failed = { configured:databaseEnabled, ok:false, migrationsReady:false }
  if (!databaseEnabled || !expected.includes('031_offer_prices.sql')) return failed
  try {
    const { rows } = await query<{ready:boolean}>(`
      SELECT NOT EXISTS (
        SELECT version FROM unnest($1::text[]) AS expected(version)
        EXCEPT SELECT version FROM schema_migrations
      ) AND NOT EXISTS (
        SELECT FROM unnest($2::text[]) AS relations(name) WHERE to_regclass(name) IS NULL
      ) AS ready`,[expected,relations])
    const ready = rows[0]?.ready === true
    return { configured: true, ok: ready, migrationsReady: ready }
  } catch { return failed }
}
