import { createHash } from 'node:crypto'

// Stable PostgreSQL session advisory lock for all Trove migration entrypoints.
export const MIGRATION_LOCK = 1942470065
export const migrationChecksum = sql => createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex')

export async function runMigrations(client, migrations, log = console.log) {
  const ordered = [...migrations].sort((a,b) => a.name.localeCompare(b.name, 'en'))
  if (!ordered.length || new Set(ordered.map(m => m.name)).size !== ordered.length ||
      ordered.some(m => !/^\d{3}_[a-z0-9_]+\.sql$/.test(m.name))) {
    throw new Error('INVALID_MIGRATION_MANIFEST')
  }
  await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK])
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now(), checksum text
    )`)
    await client.query('ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum text')
    const { rows } = await client.query('SELECT version, checksum FROM schema_migrations')
    const applied = new Map(rows.map(row => [row.version, row.checksum]))
    // The old Docker runner recorded filenames but not checksums. Accept those
    // records, without pretending to know the contents historically applied.
    for (const [version, checksum] of applied) {
      const migration = ordered.find(m => m.name === version)
      if (!migration) throw new Error('UNKNOWN_APPLIED_MIGRATION:' + version)
      if (checksum && checksum !== migrationChecksum(migration.sql)) throw new Error('MIGRATION_CHECKSUM_MISMATCH:' + version)
    }
    const appliedNow = []
    for (const { name, sql } of ordered) {
      if (applied.has(name)) {
        log('Skipping ' + name + (applied.get(name) ? '' : ' (legacy record; checksum unavailable)'))
        continue
      }
      // Every migration and its version record succeed or roll back together.
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations(version, checksum) VALUES ($1,$2)', [name, migrationChecksum(sql)])
        await client.query('COMMIT')
        appliedNow.push(name)
        log('Applied ' + name)
      } catch (error) {
        await client.query('ROLLBACK')
        throw new Error('MIGRATION_FAILED:' + name, { cause: error })
      }
    }
    return appliedNow
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK])
  }
}
