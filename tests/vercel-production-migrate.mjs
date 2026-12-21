import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

test('only Vercel production main can migrate; failed migrations abort without printing credentials', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kartlab-vercel-gate-'))
  try {
    const gate = join(dir, 'vercel-production-migrate.mjs')
    cpSync(new URL('../scripts/vercel-production-migrate.mjs', import.meta.url), gate)
    writeFileSync(join(dir, 'community-migrate.mjs'),
      "if (!process.env.DATABASE_URL) process.exit(2); console.log(process.env.DATABASE_URL); process.exit(Number(process.env.RESULT));")
    const production = { VERCEL: '1', VERCEL_ENV: 'production' }
    const run = (flags, result = '0') => spawnSync(process.execPath, [gate], {
      encoding: 'utf8',
      env: { ...flags, RESULT: result, DATABASE_URL: 'redacted-test-placeholder' },
    })
    for (const flags of [
      {}, { VERCEL_ENV: 'production' }, { VERCEL: '1' },
      { VERCEL: '1', VERCEL_ENV: 'preview' },
      { ...production, VERCEL_TARGET_ENV: 'preview' },
      { VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_TARGET_ENV: 'production' },
      { ...production, VERCEL_GIT_COMMIT_REF: 'feature/main' },
    ]) {
      const result = run(flags, '72')
      assert.equal(result.status, 0)
      assert.match(result.stdout, /skipped/)
      assert.doesNotMatch(result.stdout + result.stderr, /redacted-test-placeholder/)
    }
    for (const flags of [
      production, { ...production, VERCEL_GIT_COMMIT_REF: 'main' }, { VERCEL: '1', VERCEL_TARGET_ENV: 'production' },
    ]) {
      const result = run(flags)
      assert.equal(result.status, 0)
      assert.match(result.stdout, /migrations applied/)
      assert.doesNotMatch(result.stdout + result.stderr, /redacted-test-placeholder/)
    }
    const result = run(production, '72')
    assert.equal(result.status, 1)
    assert.match(result.stderr, /migration failed/)
    assert.doesNotMatch(result.stdout + result.stderr, /redacted-test-placeholder/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
