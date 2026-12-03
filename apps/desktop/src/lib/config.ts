export const DEFAULT_API_URL = 'http://localhost:8000'

// A secure page (app://) cannot call plain-http servers, except on this machine.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** A clean server address (no trailing slash, query or credentials), or null if it is not acceptable. */
export function normalizeApiUrl(input: string): string | null {
  let u: URL
  try {
    u = new URL(input.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  if (u.username || u.password || !u.hostname) return null
  if (u.protocol === 'http:' && !LOCAL_HOSTS.has(u.hostname)) return null
  return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`
}

export function apiOriginOf(apiUrl: string): string {
  const u = new URL(apiUrl)
  return `${u.protocol}//${u.host}`
}

/** Reads the optional config.json in the user data folder. Never throws. */
export function parseConfigFile(text: string): { apiUrl?: string; warnings: string[] } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { warnings: ['config.json is not valid JSON and was ignored.'] }
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { warnings: ['config.json must contain a JSON object and was ignored.'] }
  }
  const apiUrl = (data as Record<string, unknown>).apiUrl
  if (apiUrl === undefined) return { warnings: [] }
  if (typeof apiUrl !== 'string') return { warnings: ['config.json: "apiUrl" must be a string.'] }
  return { apiUrl, warnings: [] }
}

export interface ResolvedApi {
  apiUrl: string
  apiOrigin: string
  source: 'environment' | 'config file' | 'default'
  warnings: string[]
}

/** Environment variable first, then config.json, then the default. Invalid values are skipped with a warning. */
export function resolveApi(env: string | undefined, file: string | undefined): ResolvedApi {
  const warnings: string[] = []
  const candidates: Array<['environment' | 'config file', string | undefined]> = [
    ['environment', env],
    ['config file', file],
  ]
  for (const [source, value] of candidates) {
    if (value === undefined || value.trim() === '') continue
    const normalized = normalizeApiUrl(value)
    if (normalized) return { apiUrl: normalized, apiOrigin: apiOriginOf(normalized), source, warnings }
    warnings.push(`Ignored the server address from the ${source} ("${value}"): it must be https://, or http:// on localhost.`)
  }
  return { apiUrl: DEFAULT_API_URL, apiOrigin: apiOriginOf(DEFAULT_API_URL), source: 'default', warnings }
}