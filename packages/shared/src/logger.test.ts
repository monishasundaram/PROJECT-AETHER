import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLogger, formatLogArgs, logBuffer } from './logger'

beforeEach(() => {
  logBuffer.clear()
  for (const level of ['debug', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation(() => {})
  }
})
afterEach(() => vi.restoreAllMocks())

describe('log buffer', () => {
  it('records level, scope and message with increasing ids', () => {
    const log = createLogger('camera')
    log.info('started')
    log.error('failed', new Error('boom'))
    const [a, b] = logBuffer.get()
    expect(a).toMatchObject({ level: 'info', scope: 'camera', message: 'started' })
    expect(b).toMatchObject({ level: 'error', message: 'failed Error: boom' })
    expect(b.id).toBeGreaterThan(a.id)
  })

  it('keeps only the most recent 200 entries', () => {
    const log = createLogger('t')
    for (let i = 0; i < 250; i++) log.info(i)
    const all = logBuffer.get()
    expect(all).toHaveLength(200)
    expect(all[0].message).toBe('50')
    expect(all[199].message).toBe('249')
  })

  it('notifies subscribers until they unsubscribe', () => {
    const listener = vi.fn()
    const off = logBuffer.subscribe(listener)
    createLogger('t').warn('x')
    expect(listener).toHaveBeenCalledTimes(1)
    off()
    createLogger('t').warn('y')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('returns a stable snapshot until something is logged', () => {
    const before = logBuffer.get()
    expect(logBuffer.get()).toBe(before)
    createLogger('t').info('x')
    expect(logBuffer.get()).not.toBe(before)
  })
})

describe('formatLogArgs', () => {
  it('formats strings, errors, objects and undefined', () => {
    expect(formatLogArgs(['a', new Error('boom'), { x: 1 }, undefined])).toBe('a Error: boom {"x":1} undefined')
  })

  it('survives circular objects', () => {
    const c: Record<string, unknown> = {}
    c.self = c
    expect(formatLogArgs([c])).toBe('[object Object]')
  })
})