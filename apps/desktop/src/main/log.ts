import { app } from 'electron'
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import path from 'node:path'

const MAX_BYTES = 1_000_000
let file: string | null = null

function logFile(): string | null {
  if (file) return file
  try {
    const dir = path.join(app.getPath('userData'), 'logs')
    mkdirSync(dir, { recursive: true })
    const target = path.join(dir, 'aether-main.log')
    try {
      if (statSync(target).size > MAX_BYTES) renameSync(target, `${target}.old`)
    } catch {
      // no log yet
    }
    file = target
    return file
  } catch {
    return null
  }
}

/** Writes to the console and to %APPDATA%\AETHER\logs\aether-main.log. Logging never throws. */
export function log(level: 'info' | 'warn' | 'error', message: string): void {
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}`
  console[level === 'info' ? 'log' : level](line)
  const target = logFile()
  if (!target) return
  try {
    appendFileSync(target, `${line}\n`)
  } catch {
    // ignore
  }
}

export const logPath = (): string | null => logFile()