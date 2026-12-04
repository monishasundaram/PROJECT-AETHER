import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packaged = process.argv.includes('--packaged')

const exe = packaged
  ? (process.env.AETHER_EXE ?? path.join(desktopDir, 'release', 'win-unpacked', 'AETHER.exe'))
  : createRequire(import.meta.url)('electron')

if (!existsSync(exe)) {
  console.error(`[smoke] Cannot find ${exe}.${packaged ? '\n  Build it first: pnpm desktop:pack' : ''}`)
  process.exit(1)
}

const workDir = await mkdtemp(path.join(os.tmpdir(), 'aether-smoke-'))
const reportPath = path.join(workDir, 'report.json')

const env = {
  ...process.env,
  AETHER_SMOKE_TEST: '1',
  AETHER_SMOKE_OUT: reportPath,
  AETHER_SMOKE_USER_DATA: path.join(workDir, 'profile'),
}
delete env.ELECTRON_RUN_AS_NODE
delete env.AETHER_DEV_URL // always test the real packaged-file path

console.log(`[smoke] Launching ${packaged ? 'the packaged app' : 'Electron from source'}...`)
const child = spawn(exe, packaged ? [] : ['.'], { cwd: desktopDir, env, stdio: ['ignore', 'inherit', 'inherit'] })

const exitCode = await new Promise((resolve) => {
  const timer = setTimeout(() => {
    child.kill()
    resolve('timeout')
  }, 90_000)
  child.on('exit', (code) => {
    clearTimeout(timer)
    resolve(code)
  })
  child.on('error', (err) => {
    clearTimeout(timer)
    console.error(`[smoke] Could not start: ${err.message}`)
    resolve('error')
  })
})

let report = null
try {
  report = JSON.parse(await readFile(reportPath, 'utf8'))
} catch {
  // handled below
}
await rm(workDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => undefined)

if (!report) {
  console.error(`[smoke] The app did not write a report (exit: ${exitCode}).`)
  process.exit(1)
}

for (const c of report.checks) {
  const mark = c.severity === 'info' ? 'info' : c.ok ? 'PASS' : 'FAIL'
  console.log(`  ${mark.padEnd(4)}  ${c.name}${c.detail ? `  (${c.detail})` : ''}`)
}
console.log(report.ok ? '\n[smoke] PASSED' : '\n[smoke] FAILED')
process.exit(report.ok ? 0 : 1)