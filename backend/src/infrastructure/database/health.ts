import { databaseEnabled, query } from './client'

// Migration 019 is the latest required schema for this release.
export async function getDatabaseHealth() {
  if (!databaseEnabled) return { configured: false, ok: false, migrationsReady: false }
  try {
    const { rows } = await query<{ready: boolean}>(`SELECT EXISTS (
      SELECT 1 FROM schema_migrations WHERE version='019_commerce_foundation.sql'
    ) AND to_regclass('commerce_clicks') IS NOT NULL
      AND to_regclass('commerce_sales') IS NOT NULL AS ready`)
    const ready = rows[0]?.ready === true
    return { configured: true, ok: ready, migrationsReady: ready }
  } catch {
    return { configured: true, ok: false, migrationsReady: false }
  }
}
