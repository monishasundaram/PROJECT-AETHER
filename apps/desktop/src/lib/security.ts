export const APP_SCHEME = 'app'
export const APP_HOST = 'aether'
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`

/**
 * scheme://host[:port] of a URL, or null. Built by hand because URL.origin is "null"
 * for custom schemes like app://.
 */
export function originOf(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.host ? `${u.protocol}//${u.host}` : null
  } catch {
    return null
  }
}

export function isTrustedUrl(url: string | null | undefined, allowedOrigins: readonly string[]): boolean {
  const origin = originOf(url)
  return origin !== null && allowedOrigins.includes(origin)
}

/** The window may only ever show our own pages. */
export const isAllowedNavigation = isTrustedUrl

export interface PermissionRequestInfo {
  permission: string
  url: string | undefined
  /** For "media": which kinds of device are being requested. */
  mediaTypes?: readonly string[]
}

export interface PermissionCheckInfo {
  permission: string
  url: string | undefined
  mediaType?: string
}

const CLIPBOARD_WRITE = 'clipboard-sanitized-write' // "Copy diagnostics"

/** Asked when a page calls getUserMedia etc. Camera only, never the microphone. */
export function allowPermissionRequest(info: PermissionRequestInfo, allowedOrigins: readonly string[]): boolean {
  if (!isTrustedUrl(info.url, allowedOrigins)) return false
  if (info.permission === CLIPBOARD_WRITE) return true
  if (info.permission !== 'media') return false
  const types = info.mediaTypes ?? []
  return types.length > 0 && types.every((t) => t === 'video')
}

/** Asked for status checks, such as enumerateDevices() deciding whether to show camera names. */
export function allowPermissionCheck(info: PermissionCheckInfo, allowedOrigins: readonly string[]): boolean {
  if (!isTrustedUrl(info.url, allowedOrigins)) return false
  if (info.permission === CLIPBOARD_WRITE) return true
  return info.permission === 'media' && info.mediaType !== 'audio'
}

export function buildCsp(apiOrigin: string): string {
  if (!/^https?:\/\/[^\s;,'"]+$/.test(apiOrigin)) {
    throw new Error('Invalid server origin for the content security policy.')
  }
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'", // wasm is needed by MediaPipe; no eval, no inline scripts
    "style-src 'self' 'unsafe-inline'", // React sets inline style attributes
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    `connect-src 'self' blob: data: ${apiOrigin}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}