export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

export interface ResolvedStorage {
  storage: StorageLike
  /** False when browser storage is unavailable and settings will only last for this session. */
  persistent: boolean
}

/** Probes browser storage (it can throw or be disabled) and falls back to memory. */
export function resolveStorage(candidate?: () => StorageLike): ResolvedStorage {
  try {
    const s = candidate ? candidate() : localStorage
    const probe = '__aether_probe__'
    s.setItem(probe, '1')
    s.removeItem(probe)
    return { storage: s, persistent: true }
  } catch {
    return { storage: memoryStorage(), persistent: false }
  }
}