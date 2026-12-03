import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const common = {
  absWorkingDir: desktopDir,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: true,
  external: ['electron'],
  logLevel: 'info',
}

// The preload runs in a sandbox, so it must be a single self-contained file.
await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist-electron/main.js' })
await build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist-electron/preload.js' })