import { describe, expect, it } from 'vitest'
import {
  buildDiagnosticsReport,
  formatUptime,
  runSystemChecks,
  summarizeChecks,
  type CheckResult,
  type DiagnosticsInput,
  type EnvProbe,
} from './diagnostics'
import { EMPTY_RENDER, EMPTY_TRACKING } from './monitor'
import { DEFAULT_SETTINGS, applyPatch } from './settings'

const probe = (over: Partial<EnvProbe> = {}): EnvProbe => ({
  isSecureContext: () => true,
  hasWebAssembly: () => true,
  hasMediaDevices: () => true,
  webgl2: () => ({ ok: true, renderer: 'Test GPU' }),
  storagePersistent: () => true,
  cameraPermission: async () => 'granted',
  cameraCount: async () => 1,
  ...over,
})

const status = (results: CheckResult[], id: string) => results.find((r) => r.id === id)?.status

describe('runSystemChecks', () => {
  it('runs every check in order and reports each as it completes', async () => {
    const seen: string[] = []
    const results = await runSystemChecks(probe(), (r) => seen.push(r.id))
    const ids = ['webgl', 'wasm', 'secure', 'camera-api', 'camera-permission', 'camera-devices', 'storage']
    expect(results.map((r) => r.id)).toEqual(ids)
    expect(seen).toEqual(ids)
    expect(results.every((r) => r.status === 'pass')).toBe(true)
    expect(summarizeChecks(results)).toEqual({ canEnter: true, cameraReady: true, hasWarnings: false })
  })

  it('missing WebGL 2 is fatal', async () => {
    const results = await runSystemChecks(probe({ webgl2: () => ({ ok: false, renderer: null }) }))
    expect(status(results, 'webgl')).toBe('fail')
    expect(summarizeChecks(results).canEnter).toBe(false)
  })

  it('no camera is a warning, not a blocker', async () => {
    const results = await runSystemChecks(probe({ cameraCount: async () => 0 }))
    expect(status(results, 'camera-devices')).toBe('warn')
    expect(summarizeChecks(results)).toEqual({ canEnter: true, cameraReady: false, hasWarnings: true })
  })

  it('a blocked camera permission is a warning', async () => {
    const results = await runSystemChecks(probe({ cameraPermission: async () => 'denied' }))
    expect(status(results, 'camera-permission')).toBe('warn')
    expect(summarizeChecks(results).cameraReady).toBe(false)
  })

  it('an unrequested or unreadable permission is neutral and the camera can still be ready', async () => {
    for (const p of ['prompt', 'unsupported'] as const) {
      const results = await runSystemChecks(probe({ cameraPermission: async () => p }))
      expect(status(results, 'camera-permission')).toBe('info')
      expect(summarizeChecks(results).cameraReady).toBe(true)
    }
  })

  it('skips camera checks when there is no camera API', async () => {
    const results = await runSystemChecks(probe({ hasMediaDevices: () => false }))
    expect(status(results, 'camera-api')).toBe('warn')
    expect(status(results, 'camera-permission')).toBe('info')
    expect(status(results, 'camera-devices')).toBe('info')
  })

  it('turns a throwing probe into a failed check instead of crashing', async () => {
    const results = await runSystemChecks(
      probe({
        cameraCount: async () => {
          throw new Error('enumerate failed')
        },
      }),
    )
    const r = results.find((x) => x.id === 'camera-devices')!
    expect(r.status).toBe('warn')
    expect(r.detail).toMatch(/enumerate failed/)
    expect(results).toHaveLength(7)
  })

  it('unavailable storage is a warning', async () => {
    const results = await runSystemChecks(probe({ storagePersistent: () => false }))
    expect(status(results, 'storage')).toBe('warn')
  })
})

describe('formatUptime', () => {
  it('formats seconds, minutes and hours', () => {
    expect(formatUptime(5000)).toBe('5s')
    expect(formatUptime(125000)).toBe('2m 05s')
    expect(formatUptime(3723000)).toBe('1h 02m 03s')
    expect(formatUptime(-50)).toBe('0s')
  })
})

describe('buildDiagnosticsReport', () => {
  const input: DiagnosticsInput = {
    appVersion: '0.1.0',
    now: Date.UTC(2026, 10, 29, 12, 0, 0),
    session: { id: 'abc', startedAt: Date.UTC(2026, 10, 29, 11, 58, 55), launchCount: 3 },
    environment: { userAgent: 'TestBrowser/1', language: 'en-IN', screen: '1920x1080', devicePixelRatio: 1.25, gpu: 'Test GPU' },
    checks: [
      { id: 'webgl', label: 'Graphics', status: 'pass', detail: 'GPU' },
      { id: 'camera-devices', label: 'Camera', status: 'warn', detail: 'No camera detected.' },
    ],
    settings: applyPatch(DEFAULT_SETTINGS, { camera: { deviceId: 'SECRET-DEVICE-ID' } }),
    render: { ...EMPTY_RENDER, fps: 58.4 },
    tracking: EMPTY_TRACKING,
    camera: null,
    memory: null,
    logs: Array.from({ length: 40 }, (_, i) => ({ id: i, time: 0, level: 'info' as const, scope: 't', message: `line ${i}` })),
  }
  const report = buildDiagnosticsReport(input)

  it('includes the key sections and values', () => {
    expect(report).toContain('AETHER diagnostics (v0.1.0)')
    expect(report).toContain('up 1m 05s')
    expect(report).toContain('[PASS] Graphics: GPU')
    expect(report).toContain('[WARN] Camera: No camera detected.')
    expect(report).toContain('Render: 58.4 FPS')
    expect(report).toContain('Camera: off')
  })

  it('masks the camera device id', () => {
    expect(report).not.toContain('SECRET-DEVICE-ID')
    expect(report).toContain('"deviceId": "(set)"')
  })

  it('includes only the most recent log lines', () => {
    expect(report).toContain('line 39')
    expect(report).toContain('line 10')
    expect(report).not.toContain('line 9\n')
    expect(report).toContain('Recent log (last 30)')
  })
})