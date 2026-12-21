import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../src', import.meta.url))
const layers = ['shared', 'entities', 'features', 'widgets', 'pages', 'app']
const unpartitioned = new Set(['app', 'shared'])
const publicModules = new Set([
  'entities/project/catalog.ts',
  'entities/project/geometry.ts',
  'entities/project/repository.ts',
  'entities/project/workspace.ts', // Optional React adapter; keep it outside the worker-safe project barrel.
  'entities/project/ui.ts',
  'widgets/editor/mcp.ts',
])
const sharedEntries = new Set([
  'shared/api/mcp/mcpStatus.ts',
  'shared/lib/download.ts',
  'shared/lib/viewport.ts',
  'shared/ui/index.ts',
])
const problems = []
const graph = new Map()
const externals = new Map()

function typescript(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name)
    return entry.isDirectory() ? typescript(file) : /\.tsx?$/.test(file) ? [file] : []
  })
}

function fromRoot(file) {
  return relative(root, file).split(sep).join('/')
}

function group(file) {
  const [layer, slice] = fromRoot(file).split('/')
  return { layer, slice: unpartitioned.has(layer) ? layer : layer + '/' + slice }
}

function importedFile(file, specifier) {
  const candidate = specifier.startsWith('@/')
    ? resolve(root, specifier.slice(2))
    : resolve(dirname(file), specifier)
  const target = [candidate + '.ts', candidate + '.tsx', join(candidate, 'index.ts'), candidate].find(
    (path) => existsSync(path) && /\.(tsx?|css)$/.test(path),
  )
  if (!target || fromRoot(target).startsWith('../')) return undefined
  return target
}

function isTypeOnly(node) {
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause
    return !!clause && (
      clause.isTypeOnly ||
      (!clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
        clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((item) => item.isTypeOnly))
    )
  }
  return ts.isExportDeclaration(node) && (
    node.isTypeOnly ||
    (node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.length > 0 &&
      node.exportClause.elements.every((item) => item.isTypeOnly))
  )
}

function references(source, visit) {
  function walk(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) visit(node.moduleSpecifier, isTypeOnly(node))
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument)) visit(node.argument.literal, true)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      visit(node.arguments[0], false)
    } else if (ts.isNewExpression(node) && node.expression.getText(source) === 'URL' &&
        node.arguments?.[1]?.getText(source) === 'import.meta.url') {
      visit(node.arguments[0], false)
    }
    ts.forEachChild(node, walk)
  }
  walk(source)
}

const files = typescript(root)
for (const file of files) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  graph.set(file, new Set())
  externals.set(file, new Set())
  const owner = group(file)
  if (!layers.includes(owner.layer)) problems.push(fromRoot(file) + ': module is outside an FSD layer')
  const bad = (literal, reason) => {
    const line = source.getLineAndCharacterOfPosition(literal.getStart(source)).line + 1
    problems.push(`${fromRoot(file)}:${line}: ${reason}`)
  }
  references(source, (literal, typeOnly) => {
    if (!literal || !ts.isStringLiteralLike(literal)) {
      if (literal) bad(literal, 'module paths must be static so layer rules can be checked')
      return
    }
    const spec = literal.text.split('?')[0]
    if (!spec.startsWith('.') && !spec.startsWith('@/')) {
      if (spec.startsWith('/src/')) bad(literal, 'use a public API, not an absolute /src path')
      if (!typeOnly) externals.get(file).add(spec)
      return
    }
    const target = importedFile(file, spec)
    if (!target) {
      bad(literal, 'cannot resolve ' + spec)
      return
    }
    if (!typeOnly && /\.tsx?$/.test(target)) graph.get(file).add(target)
    const sourceGroup = group(target)
    if (owner.slice === sourceGroup.slice) {
      if (!spec.startsWith('.')) bad(literal, 'use a relative import within a slice')
      // Re-entering the same slice via one of its public barrels adds a runtime cycle.
      const name = fromRoot(target)
      if (!unpartitioned.has(owner.layer) &&
          (name === owner.slice + '/index.ts' || publicModules.has(name))) {
        bad(literal, 'local code must import the implementation, not its own public API')
      }
      return
    }
    if (layers.indexOf(owner.layer) <= layers.indexOf(sourceGroup.layer)) {
      bad(literal, `dependency on ${sourceGroup.slice} does not point to a lower layer`)
    }
    const name = fromRoot(target)
    if (!spec.startsWith('@/') ||
        !(name === sourceGroup.slice + '/index.ts' || publicModules.has(name) || sharedEntries.has(name))) {
      bad(literal, `cross-slice dependency on ${name} must use a public API`)
    }
  })
}

// The CAD worker loads Three/Replicad kernels and project data, not UI, IndexedDB, or the browser bridge.
const seen = new Set()
function checkWorker(file) {
  if (seen.has(file)) return
  seen.add(file)
  const inner = fromRoot(file)
  if (/(^|\/)(ui|repository|app|pages|widgets)(\/|\.tsx?$)/.test(inner) ||
      /(^|\/)cadClient\.ts$/.test(inner)) {
    problems.push('CAD worker imports browser module ' + inner)
  }
  for (const spec of externals.get(file) ?? []) {
    if (/^(react|react-dom|lucide-react)(\/|$)/.test(spec)) {
      problems.push('CAD worker imports browser dependency ' + spec + ' through ' + inner)
    }
  }
  for (const dep of graph.get(file) ?? []) checkWorker(dep)
}
const workerEntries = files.filter((file) => file.endsWith('.worker.ts'))
assert.ok(workerEntries.length, 'Architecture check did not locate the CAD worker entry')
for (const worker of workerEntries) checkWorker(worker)
assert.deepEqual(problems, [], problems.join('\n'))
console.log(`FSD boundaries OK (${files.length} modules, ${seen.size} reachable from worker entries)`)
