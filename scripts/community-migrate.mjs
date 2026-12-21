import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const url = process.env.DIRECT_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim()
if (!url) {
  console.error('Укажите DIRECT_DATABASE_URL или DATABASE_URL для Prisma Migrate.')
  process.exitCode = 1
} else {
  const migrate = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  })
  if (migrate.error) console.error('Не удалось запустить Prisma Migrate.')
  process.exitCode = migrate.status ?? 1
}
