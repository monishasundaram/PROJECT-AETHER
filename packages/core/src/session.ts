import type { StorageLike } from './storage'

export const SESSION_KEY = 'aether.session.v1'

export interface SessionInfo {
  id: string
  startedAt: number
  /** How many times AETHER has been launched in this browser, including this one. */
  launchCount: number
  previousStartedAt: number | null
}

function defaultId(): string {
  const c = globalThis.crypto
  return c?.randomUUID ? c.randomUUID() : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Registers a launch. Storage problems never prevent a session from starting. */
export function startSession(storage: StorageLike, now: number = Date.now(), makeId: () => string = defaultId): SessionInfo {
  let launchCount = 0
  let previous: number | null = null
  try {
    const raw = storage.getItem(SESSION_KEY)
    if (raw) {
      const p = JSON.parse(raw) as { launchCount?: unknown; lastStartedAt?: unknown }
      if (typeof p.launchCount === 'number' && Number.isFinite(p.launchCount) && p.launchCount >= 0) {
        launchCount = Math.floor(p.launchCount)
      }
      if (typeof p.lastStartedAt === 'number' && Number.isFinite(p.lastStartedAt)) previous = p.lastStartedAt
    }
  } catch {
    // corrupt record: start counting again
  }
  launchCount += 1
  try {
    storage.setItem(SESSION_KEY, JSON.stringify({ launchCount, lastStartedAt: now }))
  } catch {
    // not fatal
  }
  return { id: makeId(), startedAt: now, launchCount, previousStartedAt: previous }
}