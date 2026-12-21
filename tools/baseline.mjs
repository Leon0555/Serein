// Build the *original* 1.0.0 kit, including its own generator, templates and
// locked archives. No release credentials, draft artifacts or local snapshot.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const commit = '4fbf9a5420ac9e149f63c17918bb2c8800c90eee'
const cache = join(root, '.cache')
const pointer = join(cache, 'serein-test-kit.json')
const read = p => JSON.parse(readFileSync(p, 'utf8'))
const prior = existsSync(pointer) ? read(pointer) : null
if (prior?.commit !== commit || !existsSync(join(root, prior.folder, 'assets/index.json'))) {
  mkdirSync(cache, {recursive: true})
  const dir = mkdtempSync(join(cache, 'baseline-'))
  const archive = join(dir, 'source.tar')
  const run = (file, args) => execFileSync(file, args, {cwd: dir, stdio: 'inherit', windowsHide: true})
  try {
    run('git', ['-C', root, 'archive', '--format=tar', '--output=' + archive, commit,
      'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'packages', 'tools', 'skills', 'templates'])
  } catch (cause) {
    throw Error('Missing Serein 1.0.0 baseline. Fetch tag v1.0.0 before running pnpm test:kit.', {cause})
  }
  run('tar', ['-xf', archive])
  const pnpm = process.env.npm_execpath
  if (!pnpm) throw Error('Run via pnpm test:kit')
  run(process.execPath, [pnpm, 'install', '--ignore-scripts', '--frozen-lockfile', '--prefer-offline'])
  // A fresh runner has no registry metadata for the original lockfile.
  // Keep the frozen lock and pnpm supply-chain checks, with normal cache fallback.
  run(process.execPath, [pnpm, 'kit'])
  const old = read(join(dir, '.cache/serein-kit.json'))
  if (old.version !== '1.0.0') throw Error('Unexpected kit baseline')
  const folder = relative(root, join(dir, old.folder)).replaceAll('\\', '/')
  writeFileSync(pointer, JSON.stringify({commit, version: old.version, folder}, null, 2) + '\n')
}
