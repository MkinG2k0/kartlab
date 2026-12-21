import { spawnSync } from 'node:child_process'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)
const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'generate'], { stdio: 'inherit' })
if (result.status !== 0) throw new Error('Prisma Client generation failed')

const dir = new URL('../server/generated/', import.meta.url)
await mkdir(dir, { recursive: true })
const { outputFiles } = await build({
  entryPoints: ['server/project-validation.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  packages: 'external',
  write: false,
  logLevel: 'warning',
})
const scratch = new URL(`project-validation-${process.pid}.tmp`, dir)
await writeFile(scratch, outputFiles[0].contents)
await rename(scratch, new URL('project-validation.mjs', dir))
