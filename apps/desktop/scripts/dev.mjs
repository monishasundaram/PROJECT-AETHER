import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const devUrl = process.env.AETHER_DEV_URL ?? 'http://localhost:5173'

try {
  await fetch(devUrl, { signal: AbortSignal.timeout(3000) })
} catch {
  console.error(`[desktop] Cannot reach ${devUrl}.\n  Start the web app first ("pnpm dev" in another terminal), then run this again.`)
  process.exit(1)
}

await import('./bundle.mjs')

let electronPath
try {
  electronPath = createRequire(import.meta.url)('electron')
} catch (err) {
  console.error(`[desktop] Electron is not installed correctly: ${err.message}\n  Try: node node_modules/electron/install.js`)
  process.exit(1)
}

const env = { ...process.env, AETHER_DEV_URL: devUrl }
delete env.ELECTRON_RUN_AS_NODE // if this is set, Electron behaves like plain Node and the app cannot start

const child = spawn(electronPath, ['.'], { cwd: desktopDir, stdio: 'inherit', env })
child.on('exit', (code) => process.exit(code ?? 0))