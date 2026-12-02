import { ApiClientError } from './errors'
import type { SettingsRecord, WorkspaceFull, WorkspaceSummary } from './types'

const DEFAULT_TIMEOUT_MS = 10_000

export interface ApiClientOptions {
  baseUrl: string
  /** Called for every request. The key is secret: it only ever goes into a request header. */
  deviceKey: () => string
  fetch?: typeof fetch
  timeoutMs?: number
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function bad(what: string): never {
  throw new ApiClientError('bad_response', `Unexpected ${what} from the server.`)
}

function parseSummary(v: unknown): WorkspaceSummary {
  if (
    !isRecord(v) ||
    typeof v.id !== 'string' ||
    typeof v.name !== 'string' ||
    !Number.isInteger(v.revision) ||
    !Number.isInteger(v.objectCount) ||
    typeof v.createdAt !== 'string' ||
    typeof v.updatedAt !== 'string'
  ) {
    return bad('workspace')
  }
  return {
    id: v.id,
    name: v.name,
    revision: v.revision as number,
    objectCount: v.objectCount as number,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }
}

function parseWorkspace(v: unknown): WorkspaceFull {
  const summary = parseSummary(v)
  if (!isRecord(v) || !('payload' in v)) return bad('workspace')
  return { ...summary, payload: v.payload }
}

function parseSettings(v: unknown): SettingsRecord {
  if (!isRecord(v) || !Number.isInteger(v.revision) || !isRecord(v.data) || typeof v.updatedAt !== 'string') {
    return bad('settings')
  }
  return { revision: v.revision as number, data: v.data, updatedAt: v.updatedAt }
}

function httpError(status: number, text: string): ApiClientError {
  try {
    const parsed: unknown = JSON.parse(text)
    if (
      isRecord(parsed) &&
      isRecord(parsed.error) &&
      typeof parsed.error.code === 'string' &&
      typeof parsed.error.message === 'string'
    ) {
      return new ApiClientError('http', parsed.error.message, status, parsed.error.code, parsed.error.details)
    }
  } catch {
    // not JSON (for example an HTML error page from a proxy)
  }
  return new ApiClientError('http', `The server returned an error (status ${status}).`, status, null)
}

export function createApiClient(options: ApiClientOptions) {
  const base = options.baseUrl.replace(/\/+$/, '')
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function request(method: string, path: string, body?: unknown): Promise<unknown> {
    const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis)
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)

    try {
      const headers: Record<string, string> = { 'X-Device-Key': options.deviceKey(), Accept: 'application/json' }
      if (body !== undefined) headers['Content-Type'] = 'application/json'

      let res: Response
      let text: string
      try {
        res = await doFetch(`${base}${path}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        })
        text = await res.text()
      } catch {
        throw timedOut
          ? new ApiClientError('timeout', 'The request timed out.')
          : new ApiClientError('network', 'Could not reach the server.')
      }

      if (!res.ok) throw httpError(res.status, text)
      if (res.status === 204 || text === '') return undefined
      try {
        return JSON.parse(text) as unknown
      } catch {
        throw new ApiClientError('bad_response', 'The server sent invalid JSON.')
      }
    } finally {
      clearTimeout(timer)
    }
  }

  const ws = (id: string) => `/api/v1/workspaces/${encodeURIComponent(id)}`

  return {
    async listWorkspaces(): Promise<WorkspaceSummary[]> {
      const data = await request('GET', '/api/v1/workspaces')
      if (!Array.isArray(data)) return bad('workspace list')
      return data.map(parseSummary)
    },

    async getWorkspace(id: string): Promise<WorkspaceFull> {
      return parseWorkspace(await request('GET', ws(id)))
    },

    async createWorkspace(name: string, payload: unknown): Promise<WorkspaceFull> {
      return parseWorkspace(await request('POST', '/api/v1/workspaces', { name, payload }))
    },

    async updateWorkspace(
      id: string,
      update: { baseRevision: number; name?: string; payload?: unknown },
    ): Promise<WorkspaceFull> {
      return parseWorkspace(await request('PATCH', ws(id), update))
    },

    async deleteWorkspace(id: string): Promise<void> {
      await request('DELETE', ws(id))
    },

    /** Null when nothing has been uploaded yet. */
    async getSettings(): Promise<SettingsRecord | null> {
      try {
        return parseSettings(await request('GET', '/api/v1/settings'))
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'no_settings') return null
        throw err
      }
    },

    async putSettings(baseRevision: number, data: unknown): Promise<SettingsRecord> {
      return parseSettings(await request('PUT', '/api/v1/settings', { baseRevision, data }))
    },

    async deleteAccount(): Promise<void> {
      await request('DELETE', '/api/v1/account')
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>