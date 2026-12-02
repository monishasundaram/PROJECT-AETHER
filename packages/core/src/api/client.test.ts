import { describe, expect, it, vi } from 'vitest'
import { createApiClient } from './client'
import { ApiClientError, describeApiError } from './errors'

const KEY = 'k'.repeat(43)
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const summary = { id: 'w1', name: 'A', revision: 1, objectCount: 2, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }
const full = { ...summary, payload: { schemaVersion: 1, objects: [] } }

function setup(handler: (url: string, init: RequestInit) => Response | Promise<Response>, timeoutMs?: number) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const stub = vi.fn(async (input: unknown, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} })
    return handler(String(input), init ?? {})
  })
  const client = createApiClient({
    baseUrl: 'http://api.test/',
    deviceKey: () => KEY,
    fetch: stub as unknown as typeof fetch,
    timeoutMs,
  })
  return { client, calls }
}

async function failure(p: Promise<unknown>): Promise<ApiClientError> {
  try {
    await p
  } catch (e) {
    if (e instanceof ApiClientError) return e
    throw e
  }
  throw new Error('expected the call to fail')
}

const headersOf = (init: RequestInit) => init.headers as Record<string, string>

describe('requests', () => {
  it('sends the device key and builds URLs without double slashes', async () => {
    const { client, calls } = setup(() => json(200, []))
    await client.listWorkspaces()
    expect(calls[0].url).toBe('http://api.test/api/v1/workspaces')
    expect(calls[0].init.method).toBe('GET')
    expect(headersOf(calls[0].init)['X-Device-Key']).toBe(KEY)
    expect(calls[0].init.body).toBeUndefined()
  })

  it('sends JSON bodies with a content type', async () => {
    const { client, calls } = setup(() => json(201, full))
    await client.createWorkspace('A', full.payload)
    expect(calls[0].init.method).toBe('POST')
    expect(headersOf(calls[0].init)['Content-Type']).toBe('application/json')
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ name: 'A', payload: full.payload })
  })

  it('update sends only the fields given', async () => {
    const { client, calls } = setup(() => json(200, full))
    await client.updateWorkspace('w1', { baseRevision: 1, name: 'B' })
    expect(calls[0].init.method).toBe('PATCH')
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ baseRevision: 1, name: 'B' })
  })

  it('encodes ids in paths', async () => {
    const { client, calls } = setup(() => json(200, full))
    await client.getWorkspace('a/b')
    expect(calls[0].url).toBe('http://api.test/api/v1/workspaces/a%2Fb')
  })

  it('delete resolves to nothing on 204', async () => {
    const { client } = setup(() => new Response(null, { status: 204 }))
    await expect(client.deleteWorkspace('w1')).resolves.toBeUndefined()
    await expect(client.deleteAccount()).resolves.toBeUndefined()
  })
})

describe('responses', () => {
  it('parses lists and workspaces', async () => {
    expect(await setup(() => json(200, [summary])).client.listWorkspaces()).toEqual([summary])
    expect(await setup(() => json(200, full)).client.getWorkspace('w1')).toEqual(full)
  })

  it('rejects responses with the wrong shape', async () => {
    expect((await failure(setup(() => json(200, [{ id: 1 }])).client.listWorkspaces())).kind).toBe('bad_response')
    expect((await failure(setup(() => json(200, { nope: true })).client.listWorkspaces())).kind).toBe('bad_response')
    expect((await failure(setup(() => json(200, summary)).client.getWorkspace('w1'))).kind).toBe('bad_response') // no payload
  })

  it('rejects invalid JSON in a success response', async () => {
    const { client } = setup(() => new Response('not json', { status: 200 }))
    expect((await failure(client.listWorkspaces())).kind).toBe('bad_response')
  })
})

describe('errors', () => {
  it('maps the server error envelope', async () => {
    const { client } = setup(() => json(409, { error: { code: 'name_taken', message: 'You already have a workspace with that name.' } }))
    const err = await failure(client.createWorkspace('A', {}))
    expect(err.kind).toBe('http')
    expect(err.status).toBe(409)
    expect(err.code).toBe('name_taken')
    expect(err.message).toBe('You already have a workspace with that name.')
    expect(describeApiError(err)).toBe(err.message)
  })

  it('copes with error bodies that are not JSON', async () => {
    const { client } = setup(() => new Response('<html>Bad gateway</html>', { status: 502 }))
    const err = await failure(client.listWorkspaces())
    expect(err.kind).toBe('http')
    expect(err.code).toBeNull()
    expect(describeApiError(err)).toMatch(/status 502/)
  })

  it('reports network failures without leaking the key', async () => {
    const { client } = setup(() => {
      throw new TypeError('Failed to fetch')
    })
    const err = await failure(client.listWorkspaces())
    expect(err.kind).toBe('network')
    expect(err.message).not.toContain(KEY)
    expect(describeApiError(err)).toMatch(/Cannot reach the AETHER server/)
  })

  it('times out slow requests', async () => {
    const { client } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')))
        }),
      20,
    )
    expect((await failure(client.listWorkspaces())).kind).toBe('timeout')
  })

  it('describes unknown errors and plain errors', () => {
    expect(describeApiError(new Error('boom'))).toBe('boom')
    expect(describeApiError('x')).toBe('Something went wrong.')
    expect(describeApiError(new ApiClientError('http', 'x', 500, 'internal_error'))).toMatch(/status 500/)
  })
})

describe('settings', () => {
  const record = { revision: 2, data: { version: 1 }, updatedAt: '2026-01-01T00:00:00Z' }

  it('returns null when nothing has been uploaded', async () => {
    const { client } = setup(() => json(404, { error: { code: 'no_settings', message: 'none' } }))
    expect(await client.getSettings()).toBeNull()
  })

  it('does not hide other failures', async () => {
    const { client } = setup(() => json(500, { error: { code: 'internal_error', message: 'x' } }))
    expect((await failure(client.getSettings())).status).toBe(500)
  })

  it('reads and writes settings', async () => {
    const { client, calls } = setup(() => json(200, record))
    expect(await client.getSettings()).toEqual(record)
    await client.putSettings(2, { version: 1 })
    expect(calls[1].init.method).toBe('PUT')
    expect(JSON.parse(calls[1].init.body as string)).toEqual({ baseRevision: 2, data: { version: 1 } })
  })
})