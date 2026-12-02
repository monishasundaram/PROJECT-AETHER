import { describe, expect, it } from 'vitest'
import { SESSION_KEY, startSession } from './session'
import { memoryStorage, resolveStorage, type StorageLike } from './storage'

describe('resolveStorage', () => {
  it('uses working storage', () => {
    const r = resolveStorage(() => memoryStorage())
    expect(r.persistent).toBe(true)
  })

  it('falls back to memory when storage throws', () => {
    const r = resolveStorage(() => {
      throw new Error('denied')
    })
    expect(r.persistent).toBe(false)
    r.storage.setItem('a', '1')
    expect(r.storage.getItem('a')).toBe('1')
  })

  it('falls back when writes fail', () => {
    const broken: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {},
    }
    expect(resolveStorage(() => broken).persistent).toBe(false)
  })
})

describe('startSession', () => {
  it('counts launches and remembers the previous start', () => {
    const storage = memoryStorage()
    const first = startSession(storage, 1000, () => 'a')
    expect(first).toEqual({ id: 'a', startedAt: 1000, launchCount: 1, previousStartedAt: null })
    const second = startSession(storage, 5000, () => 'b')
    expect(second).toMatchObject({ id: 'b', launchCount: 2, previousStartedAt: 1000 })
  })

  it('recovers from a corrupt record', () => {
    const storage = memoryStorage({ [SESSION_KEY]: 'not json' })
    expect(startSession(storage, 1, () => 'x').launchCount).toBe(1)
    expect(startSession(memoryStorage({ [SESSION_KEY]: 'null' }), 1, () => 'x').launchCount).toBe(1)
  })

  it('still starts when storage cannot be written', () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('nope')
      },
      removeItem: () => {},
    }
    expect(startSession(storage, 7, () => 'z')).toMatchObject({ id: 'z', startedAt: 7, launchCount: 1 })
  })

  it('generates an id by default', () => {
    expect(startSession(memoryStorage()).id.length).toBeGreaterThan(6)
  })
})