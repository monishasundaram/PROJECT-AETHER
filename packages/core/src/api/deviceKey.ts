import type { StorageLike } from '../storage'

export const DEVICE_KEY_STORAGE = 'aether.deviceKey.v1'
// Must match the server's rule.
const KEY_PATTERN = /^[A-Za-z0-9_-]{32,128}$/

export const isValidDeviceKey = (key: string): boolean => KEY_PATTERN.test(key)

function defaultRandomBytes(): Uint8Array {
  const c = globalThis.crypto
  if (!c?.getRandomValues) throw new Error('Secure random numbers are not available in this browser.')
  return c.getRandomValues(new Uint8Array(32))
}

/** 32 random bytes as base64url: 43 characters. There is deliberately no weaker fallback. */
export function generateDeviceKey(randomBytes: () => Uint8Array = defaultRandomBytes): string {
  let binary = ''
  for (const b of randomBytes()) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Reads this device's key, or creates and saves one. If storage fails the key lasts
 * only as long as the caller keeps it, so call this once and reuse the result.
 */
export function getOrCreateDeviceKey(storage: StorageLike, randomBytes?: () => Uint8Array): string {
  try {
    const saved = storage.getItem(DEVICE_KEY_STORAGE)
    if (saved && isValidDeviceKey(saved)) return saved
  } catch {
    // unreadable storage: make a new key
  }
  const key = generateDeviceKey(randomBytes)
  try {
    storage.setItem(DEVICE_KEY_STORAGE, key)
  } catch {
    // not saved; fine for this session
  }
  return key
}