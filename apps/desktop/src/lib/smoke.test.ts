import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { buildCsp } from './security'
import { EXPECTED_BRIDGE_KEYS, MOUNTED_SCRIPT, RENDERER_SCRIPT, evaluateSmoke, type SmokeInput } from './smoke'

const good = (): SmokeInput => ({
  raw: {
    mounted: true,
    noNode: true,
    bridgeKeys: [...EXPECTED_BRIDGE_KEYS],
    hasIpcRenderer: false,
    secureContext: true,
    protocol: 'app:',
    csp: buildCsp('http://localhost:8000'),
    inlineBlocked: true,
    evalBlocked: true,
    traversal: { status: 404, type: 'text/plain', bytes: 9 },
    model: { status: 200, type: 'application/octet-stream', bytes: 7_800_000 },
    wasm: { status: 200, type: 'application/wasm', bytes: 9_000_000 },
    wasmCompile: 'ok',
    audio: 'NotAllowedError',
    geo: 1,
    windowOpenBlocked: true,
    cameraAccess: 'granted',
    webgl2: true,
  },
  prefs: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, webSecurity: true },
  navigation: { before: 'app://aether/index.html', after: 'app://aether/index.html' },
})

const failed = (mutate: (i: SmokeInput) => void): string[] => {
  const input = good()
  mutate(input)
  return evaluateSmoke(input)
    .checks.filter((c) => c.severity === 'hard' && !c.ok)
    .map((c) => c.name)
}

describe('evaluateSmoke', () => {
  it('passes a correctly locked-down app', () => {
    const report = evaluateSmoke(good())
    expect(report.ok).toBe(true)
    expect(report.checks.filter((c) => c.severity === 'hard' && !c.ok)).toEqual([])
  })

  it.each([
    ['sandbox off', (i: SmokeInput) => (i.prefs.sandbox = false), /locked down/],
    ['context isolation off', (i: SmokeInput) => (i.prefs.contextIsolation = false), /locked down/],
    ['node integration on', (i: SmokeInput) => (i.prefs.nodeIntegration = true), /locked down/],
    ['webviews on', (i: SmokeInput) => (i.prefs.webviewTag = true), /locked down/],
    ['web security off', (i: SmokeInput) => (i.prefs.webSecurity = false), /locked down/],
    ['require visible in the page', (i: SmokeInput) => (i.raw.noNode = false), /No Node/],
    ['app not mounted', (i: SmokeInput) => (i.raw.mounted = false), /finished loading/],
    ['insecure context', (i: SmokeInput) => (i.raw.secureContext = false), /secure context/],
    ['window.open works', (i: SmokeInput) => (i.raw.windowOpenBlocked = false), /new windows/],
    ['geolocation not denied', (i: SmokeInput) => (i.raw.geo = 'granted'), /Geolocation/],
    ['geolocation timed out', (i: SmokeInput) => (i.raw.geo = 'timeout'), /Geolocation/],
    ['microphone opened', (i: SmokeInput) => (i.raw.audio = 'granted'), /microphone/],
    ['camera query broken', (i: SmokeInput) => (i.raw.cameraAccess = 'error'), /camera-access/],
    ['navigation succeeded', (i: SmokeInput) => (i.navigation.after = 'https://example.com/'), /Navigating away/],
    ['wasm blocked by the policy', (i: SmokeInput) => (i.raw.wasmCompile = 'CompileError: blocked'), /compiled/],
  ])('fails when %s', (_label, mutate, name) => {
    expect(failed(mutate).join()).toMatch(name)
  })

  it('fails when the bridge exposes more, less, or the raw ipcRenderer', () => {
    expect(failed((i) => (i.raw.bridgeKeys = [...EXPECTED_BRIDGE_KEYS, 'ipcRenderer'])).join()).toMatch(/bridge/)
    expect(failed((i) => (i.raw.bridgeKeys = EXPECTED_BRIDGE_KEYS.slice(1))).join()).toMatch(/bridge/)
    expect(failed((i) => (i.raw.hasIpcRenderer = true)).join()).toMatch(/bridge/)
    expect(failed((i) => (i.raw.bridgeKeys = null)).join()).toMatch(/bridge/)
  })

  it('treats a microphone with nothing attached as fine, since it still cannot open', () => {
    expect(failed((i) => (i.raw.audio = 'NotFoundError'))).toEqual([])
  })

  it('checks the content security policy properly', () => {
    expect(failed((i) => (i.raw.csp = null)).join()).toMatch(/Content-Security-Policy/)
    expect(failed((i) => (i.raw.csp = "default-src 'self'; script-src 'self' 'unsafe-eval'")).join()).toMatch(/Content-Security-Policy/)
    expect(failed((i) => (i.raw.csp = "script-src 'self' 'unsafe-inline'")).join()).toMatch(/Content-Security-Policy/)
    expect(failed((i) => (i.raw.csp = 'script-src https://cdn.example.com')).join()).toMatch(/Content-Security-Policy/)
  })

  it('does not mistake wasm-unsafe-eval for unsafe-eval', () => {
    expect(failed((i) => (i.raw.csp = "script-src 'self' 'wasm-unsafe-eval'"))).toEqual([])
  })

  it('fails when scripts can run inline, traversal works, or files are wrong', () => {
    expect(failed((i) => (i.raw.inlineBlocked = false)).join()).toMatch(/Inline scripts/)
    expect(failed((i) => (i.raw.traversal = { status: 200, bytes: 100 })).join()).toMatch(/traversal/)
    expect(failed((i) => (i.raw.model = { status: 200, bytes: 100 })).join()).toMatch(/model/)
    expect(failed((i) => (i.raw.model = { status: 404 })).join()).toMatch(/model/)
    expect(failed((i) => (i.raw.wasm = { status: 200, type: 'text/plain', bytes: 9_000_000 })).join()).toMatch(/WebAssembly/)
    expect(failed((i) => (i.raw.wasmCompile = undefined)).join()).toMatch(/compiled/)
  })

  it('skips protocol-specific checks when running from a dev server', () => {
    const report = evaluateSmoke({
      ...good(),
      raw: { ...good().raw, protocol: 'http:', csp: null, inlineBlocked: false },
    })
    expect(report.ok).toBe(true)
    expect(report.checks.some((c) => c.name.startsWith('Packaged-protocol checks skipped'))).toBe(true)
  })

  it('fails cleanly, without throwing, when nothing was collected', () => {
    const report = evaluateSmoke({ raw: {}, prefs: {}, navigation: { before: '', after: '' } })
    expect(report.ok).toBe(false)
  })
})

describe('page scripts', () => {
  it('are valid JavaScript', () => {
    expect(() => new vm.Script(RENDERER_SCRIPT)).not.toThrow()
    expect(() => new vm.Script(MOUNTED_SCRIPT)).not.toThrow()
  })
})