import { describe, expect, it } from 'vitest'
import { parseGlb } from './glb'
import { buildGlb, rawGlb } from './testUtils'

const errorsOf = (r: ReturnType<typeof parseGlb>) => (r.ok ? '' : r.errors.join(' | '))

describe('parseGlb', () => {
  it('reads the JSON and binary blocks', () => {
    const bin = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
    const r = parseGlb(buildGlb({ asset: { version: '2.0' } }, bin))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.json).toEqual({ asset: { version: '2.0' } })
    expect(Array.from(r.value.bin ?? [])).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(r.value.warnings).toEqual([])
  })

  it('accepts a file with no binary block', () => {
    const r = parseGlb(buildGlb({ asset: { version: '2.0' } }))
    expect(r.ok && r.value.bin).toBeNull()
  })

  it('rejects files that are too small or have the wrong header', () => {
    expect(errorsOf(parseGlb(new ArrayBuffer(8)))).toMatch(/too small/)
    const bad = buildGlb({})
    new DataView(bad).setUint32(0, 0x12345678, true)
    expect(errorsOf(parseGlb(bad))).toMatch(/not a GLB file/)
  })

  it('rejects other versions', () => {
    const buf = buildGlb({})
    new DataView(buf).setUint32(4, 1, true)
    expect(errorsOf(parseGlb(buf))).toMatch(/version 1/)
  })

  it('rejects truncated files and blocks that run past the end', () => {
    const buf = buildGlb({ asset: { version: '2.0' } }, new Uint8Array(16))
    expect(errorsOf(parseGlb(buf.slice(0, 40)))).toMatch(/truncated/)
    const damaged = buf.slice(0)
    new DataView(damaged).setUint32(12, 100_000, true)
    expect(errorsOf(parseGlb(damaged))).toMatch(/damaged/)
  })

  it('requires the first block to be JSON', () => {
    const buf = buildGlb({})
    new DataView(buf).setUint32(16, 0x004e4942, true)
    expect(errorsOf(parseGlb(buf))).toMatch(/must be JSON/)
  })

  it('rejects invalid JSON and invalid text', () => {
    expect(errorsOf(parseGlb(buildGlb('{not json')))).toMatch(/not valid JSON/)
    expect(errorsOf(parseGlb(rawGlb(new Uint8Array([0xff, 0xfe, 0x20, 0x20]))))).toMatch(/not valid text/)
  })

  it('warns about extra data after the model', () => {
    const buf = buildGlb({})
    const longer = new Uint8Array(buf.byteLength + 4)
    longer.set(new Uint8Array(buf))
    const r = parseGlb(longer.buffer)
    expect(r.ok && r.value.warnings.join()).toMatch(/extra data/)
  })
})