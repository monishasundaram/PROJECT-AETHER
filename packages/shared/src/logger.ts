export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  id: number
  /** Epoch milliseconds. */
  time: number
  level: LogLevel
  scope: string
  message: string
}

const MAX_ENTRIES = 200
let entries: readonly LogEntry[] = []
let nextId = 1
const listeners = new Set<() => void>()

/** In-memory ring buffer of recent log lines, read by the system monitor. */
export const logBuffer = {
  /** Snapshot. The reference changes only when entries change (safe for useSyncExternalStore). */
  get: (): readonly LogEntry[] => entries,
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  clear() {
    entries = []
    listeners.forEach((l) => l())
  },
}

export function formatLogArgs(args: unknown[]): string {
  return args
    .map((a) => {
      if (typeof a === 'string') return a
      if (a instanceof Error) return `${a.name}: ${a.message}`
      try {
        return JSON.stringify(a) ?? String(a)
      } catch {
        return String(a)
      }
    })
    .join(' ')
}

function record(level: LogLevel, scope: string, args: unknown[]) {
  const entry: LogEntry = { id: nextId++, time: Date.now(), level, scope, message: formatLogArgs(args) }
  entries = [...entries, entry].slice(-MAX_ENTRIES)
  listeners.forEach((l) => l())
}

export function createLogger(scope: string) {
  const prefix = () => `[${new Date().toISOString().slice(11, 23)}] [${scope}]`
  const make =
    (level: LogLevel) =>
    (...args: unknown[]) => {
      console[level](prefix(), ...args)
      record(level, scope, args)
    }

  return {
    debug: make('debug'),
    info: make('info'),
    warn: make('warn'),
    error: make('error'),
  }
}