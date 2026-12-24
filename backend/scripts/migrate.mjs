import 'dotenv/config'
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import pg from 'pg'
import { runMigrations } from './migration-runner.mjs'

const directory = fileURLToPath(new URL('../db/migrations/', import.meta.url))
async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL_REQUIRED')
  const names = (await readdir(directory)).filter(name => name.endsWith('.sql'))
  const migrations = await Promise.all(names.map(async name => ({
    name, sql: await readFile(join(directory, name), 'utf8'),
  })))
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
  })
  await client.connect()
  try {
    const applied = await runMigrations(client, migrations)
    console.log('Migration complete; applied: ' + applied.length)
  } finally {
    await client.end()
  }
}
main().catch(error => {
  // Do not dump the connection string, query parameters, or personal data.
  console.error('Migration failed:', error.message, error.cause?.code || '')
  process.exitCode = 1
})
