import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const { VERCEL, VERCEL_ENV, VERCEL_TARGET_ENV, VERCEL_GIT_COMMIT_REF } = process.env
const targets = [VERCEL_ENV, VERCEL_TARGET_ENV].filter(Boolean)
const production = VERCEL === '1' && targets.length > 0 && targets.every((target) => target === 'production')
const productionBranch = !VERCEL_GIT_COMMIT_REF || VERCEL_GIT_COMMIT_REF === 'main'
if (!production || !productionBranch) {
  console.log('Prisma migration skipped outside Vercel production on main.')
} else {
  const script = fileURLToPath(new URL('./community-migrate.mjs', import.meta.url))
  // Prisma diagnostics can contain connection details. Never forward them to deployment logs.
  const migrate = spawnSync(process.execPath, [script], { stdio: 'ignore' })
  if (migrate.status !== 0) {
    console.error('Production Prisma migration failed. Verify the database environment, reachability and migration state.')
    process.exitCode = 1
  } else {
    console.log('Production Prisma migrations applied.')
  }
}
