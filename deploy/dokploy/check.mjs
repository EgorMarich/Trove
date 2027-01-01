import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { spawnSync } from 'node:child_process'
import { checkRelease } from '../../backend/scripts/check-release.mjs'

const file = process.argv[2]
if (!file) throw new Error('Pass the path to one private environment file')
const env = parseEnv(readFileSync(file, 'utf8'))
checkRelease(env)
const origin = 'https://' + env.TROVE_DOMAIN
const run = spawnSync('sh', ['../preflight.sh'], {
  cwd: new URL('.', import.meta.url),
  env: { ...env, TROVE_ORIGIN:origin, NUXT_PUBLIC_SITE_URL:origin },
  stdio: 'inherit',
})
process.exitCode = run.status ?? 1
