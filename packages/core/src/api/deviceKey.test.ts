import { describe, expect, it } from 'vitest'
import { DEVICE_KEY_STORAGE, generateDeviceKey, getOrCreateDeviceKey, isValidDeviceKey } from './deviceKey'
import { memoryStorage, type StorageLike } from '../storage'

const sevens = () => new Uint8Array(32).fill(7)
const hasCrypto = typeof globalThis.crypto?.getRandomValues === 'function'

describe('device key', () => {
  it('is 43 URL-safe characters from 32 bytes', () => {
    const key = generateDeviceKey(sevens)
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(key).toBe(generateDeviceKey(sevens))
    expect(isValidDeviceKey(key)).toBe(true)
  })

  it.skipIf(!hasCrypto)('uses real randomness by default', () => {
    expect(generateDeviceKey()).not.toBe(generateDeviceKey())
  })

  it('is created once, saved, and reused', () => {
    const storage = memoryStorage()
    const a = getOrCreateDeviceKey(storage, sevens)
    expect(storage.getItem(DEVICE_KEY_STORAGE)).toBe(a)
    expect(getOrCreateDeviceKey(storage, () => new Uint8Array(32).fill(9))).toBe(a)
  })

  it('replaces a malformed saved key', () => {
    const storage = memoryStorage({ [DEVICE_KEY_STORAGE]: 'short' })
    const key = getOrCreateDeviceKey(storage, sevens)
    expect(isValidDeviceKey(key)).toBe(true)
    expect(storage.getItem(DEVICE_KEY_STORAGE)).toBe(key)
  })

  it('still returns a key when storage is unusable', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {},
    }
    expect(isValidDeviceKey(getOrCreateDeviceKey(broken, sevens))).toBe(true)
  })

  it('validates like the server does', () => {
    expect(isValidDeviceKey('a'.repeat(31))).toBe(false)
    expect(isValidDeviceKey('a'.repeat(129))).toBe(false)
    expect(isValidDeviceKey('a'.repeat(31) + '!')).toBe(false)
    expect(isValidDeviceKey('a'.repeat(32) + '\n')).toBe(false)
  })
})