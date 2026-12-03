import { describe, expect, it } from 'vitest'
import {
  APP_ORIGIN,
  allowPermissionCheck,
  allowPermissionRequest,
  buildCsp,
  isAllowedNavigation,
  isTrustedUrl,
  originOf,
} from './security'

const ALLOWED = [APP_ORIGIN]

describe('originOf', () => {
  it('builds scheme://host[:port], including for custom schemes', () => {
    expect(originOf('app://aether/index.html')).toBe('app://aether')
    expect(originOf('http://localhost:5173/x?y=1')).toBe('http://localhost:5173')
    expect(originOf('https://example.com:443/')).toBe('https://example.com')
  })

  it('returns null for things that have no origin', () => {
    for (const bad of [null, undefined, '', 'not a url', 'file:///C:/x', 'javascript:alert(1)']) {
      expect(originOf(bad)).toBeNull()
    }
  })
})

describe('trust and navigation', () => {
  it('trusts only the listed origins', () => {
    expect(isTrustedUrl('app://aether/', ALLOWED)).toBe(true)
    expect(isTrustedUrl('app://evil/', ALLOWED)).toBe(false)
    expect(isTrustedUrl('https://aether.example.com/', ALLOWED)).toBe(false)
    expect(isTrustedUrl(undefined, ALLOWED)).toBe(false)
  })

  it('allows navigation inside the app and blocks everything else', () => {
    expect(isAllowedNavigation('app://aether/other.html', ALLOWED)).toBe(true)
    expect(isAllowedNavigation('https://example.com', ALLOWED)).toBe(false)
    expect(isAllowedNavigation('file:///C:/Windows/win.ini', ALLOWED)).toBe(false)
    expect(isAllowedNavigation('javascript:alert(1)', ALLOWED)).toBe(false)
  })
})

describe('permission requests', () => {
  const ask = (permission: string, mediaTypes?: string[], url = 'app://aether/') =>
    allowPermissionRequest({ permission, url, mediaTypes }, ALLOWED)

  it('allows the camera, and only the camera', () => {
    expect(ask('media', ['video'])).toBe(true)
    expect(ask('media', ['video', 'audio'])).toBe(false)
    expect(ask('media', ['audio'])).toBe(false)
    expect(ask('media', [])).toBe(false)
    expect(ask('media')).toBe(false)
  })

  it('denies other permissions', () => {
    for (const p of ['geolocation', 'notifications', 'midi', 'openExternal', 'fullscreen', 'clipboard-read']) {
      expect(ask(p)).toBe(false)
    }
  })

  it('allows copying text to the clipboard (for Copy diagnostics)', () => {
    expect(ask('clipboard-sanitized-write')).toBe(true)
  })

  it('denies everything from untrusted origins', () => {
    expect(ask('media', ['video'], 'https://evil.example/')).toBe(false)
    expect(ask('clipboard-sanitized-write', undefined, 'https://evil.example/')).toBe(false)
  })
})

describe('permission checks', () => {
  const check = (permission: string, mediaType?: string, url = 'app://aether/') =>
    allowPermissionCheck({ permission, url, mediaType }, ALLOWED)

  it('allows camera status checks but not the microphone', () => {
    expect(check('media', 'video')).toBe(true)
    expect(check('media', 'unknown')).toBe(true)
    expect(check('media')).toBe(true)
    expect(check('media', 'audio')).toBe(false)
  })

  it('denies other permissions and untrusted origins', () => {
    expect(check('geolocation')).toBe(false)
    expect(check('media', 'video', 'https://evil.example/')).toBe(false)
  })
})

describe('buildCsp', () => {
  const csp = buildCsp('http://localhost:8000')
  const directive = (name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `))

  it('allows scripts only from the app itself, plus wasm', () => {
    expect(directive('script-src')).toBe("script-src 'self' 'wasm-unsafe-eval'")
    expect(csp).not.toMatch(/'unsafe-eval'/)
  })

  it('allows connections to the app and the configured server only', () => {
    expect(directive('connect-src')).toBe("connect-src 'self' blob: data: http://localhost:8000")
  })

  it('blocks plugins, base tags and framing', () => {
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
  })

  it('refuses a server origin that could inject extra directives', () => {
    expect(() => buildCsp('http://x; script-src *')).toThrow()
    expect(() => buildCsp('localhost')).toThrow()
    expect(() => buildCsp("http://x'")).toThrow()
  })
})