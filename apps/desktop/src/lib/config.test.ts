import { describe, expect, it } from 'vitest'
import { DEFAULT_API_URL, apiOriginOf, normalizeApiUrl, parseConfigFile, resolveApi } from './config'

describe('normalizeApiUrl', () => {
  it('accepts https anywhere and http on this machine', () => {
    expect(normalizeApiUrl('https://api.example.com')).toBe('https://api.example.com')
    expect(normalizeApiUrl('http://localhost:8000')).toBe('http://localhost:8000')
    expect(normalizeApiUrl('http://127.0.0.1:9000')).toBe('http://127.0.0.1:9000')
    expect(normalizeApiUrl('http://[::1]:8000')).toBe('http://[::1]:8000')
  })

  it('cleans the address', () => {
    expect(normalizeApiUrl('  http://localhost:8000/ ')).toBe('http://localhost:8000')
    expect(normalizeApiUrl('https://a.com/aether/?x=1#y')).toBe('https://a.com/aether')
    expect(normalizeApiUrl('HTTPS://API.EXAMPLE.COM')).toBe('https://api.example.com')
  })

  it('rejects anything unsafe or unusable', () => {
    for (const bad of ['http://example.com', 'ftp://x.com', 'https://user:pw@x.com', 'not a url', '', 'javascript:alert(1)']) {
      expect(normalizeApiUrl(bad), bad).toBeNull()
    }
  })

  it('derives the origin without the path', () => {
    expect(apiOriginOf('https://api.example.com/aether')).toBe('https://api.example.com')
  })
})

describe('parseConfigFile', () => {
  it('reads the server address', () => {
    expect(parseConfigFile('{"apiUrl":"https://x.com"}')).toEqual({ apiUrl: 'https://x.com', warnings: [] })
    expect(parseConfigFile('{}')).toEqual({ warnings: [] })
  })

  it('ignores bad files with a warning instead of failing', () => {
    expect(parseConfigFile('{nope').warnings).toHaveLength(1)
    expect(parseConfigFile('[1]').warnings).toHaveLength(1)
    expect(parseConfigFile('{"apiUrl":5}')).toEqual({ warnings: ['config.json: "apiUrl" must be a string.'] })
  })
})

describe('resolveApi', () => {
  it('defaults to the local backend', () => {
    expect(resolveApi(undefined, undefined)).toEqual({
      apiUrl: DEFAULT_API_URL,
      apiOrigin: 'http://localhost:8000',
      source: 'default',
      warnings: [],
    })
  })

  it('prefers the environment over the config file', () => {
    const r = resolveApi('https://env.example.com', 'https://file.example.com')
    expect(r).toMatchObject({ apiUrl: 'https://env.example.com', source: 'environment' })
  })

  it('falls through invalid values with a warning for each', () => {
    const r = resolveApi('http://example.com', 'https://file.example.com/aether')
    expect(r).toMatchObject({ apiUrl: 'https://file.example.com/aether', apiOrigin: 'https://file.example.com', source: 'config file' })
    expect(r.warnings).toHaveLength(1)

    const both = resolveApi('nope', 'also nope')
    expect(both.source).toBe('default')
    expect(both.warnings).toHaveLength(2)
  })

  it('treats a blank value as unset', () => {
    expect(resolveApi('  ', undefined).warnings).toEqual([])
  })
})