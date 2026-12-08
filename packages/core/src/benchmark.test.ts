import { describe, expect, it } from 'vitest'
import {
  BENCHMARK_TARGETS,
  BenchmarkRecorder,
  MARKDOWN_HEADER,
  benchmarkPassed,
  evaluateBenchmark,
  formatMarkdownRow,
  percentile,
  summarizeBenchmark,
  type BenchmarkSample,
  type BenchmarkSummary,
} from './benchmark'

const sample = (over: Partial<BenchmarkSample> = {}): BenchmarkSample => ({
  renderFps: 60,
  frameMs: 16.7,
  worstFrameMs: 25,
  trackingFps: 0,
  inferenceMs: 0,
  triangles: 5000,
  geometries: 40,
  textures: 2,
  heapMB: 100,
  ...over,
})

const good = (over: Partial<BenchmarkSummary> = {}): BenchmarkSummary => ({
  samples: 30,
  renderFps: { mean: 58, p5: 50, min: 45 },
  frameMs: { mean: 17.2, p95: 20, worst: 30 },
  trackingFps: { mean: 29, p5: 25 },
  inferenceMs: { mean: 11, p95: 15 },
  triangles: 12000,
  geometryGrowth: 0,
  textureGrowth: 0,
  heapGrowthMB: 3,
  ...over,
})

describe('percentile', () => {
  const ten = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

  it('uses the nearest-rank method', () => {
    expect(percentile(ten, 50)).toBe(5)
    expect(percentile(ten, 95)).toBe(10)
    expect(percentile(ten, 5)).toBe(1)
    expect(percentile([7], 5)).toBe(7)
  })

  it('does not change its input and handles an empty list', () => {
    const copy = [...ten]
    percentile(ten, 50)
    expect(ten).toEqual(copy)
    expect(percentile([], 50)).toBeNaN()
  })
})

describe('summarizeBenchmark', () => {
  it('summarises render performance and finds the slow second', () => {
    const samples = [...Array.from({ length: 9 }, () => sample()), sample({ renderFps: 20, frameMs: 50, worstFrameMs: 80 })]
    const s = summarizeBenchmark(samples)!
    expect(s.samples).toBe(10)
    expect(s.renderFps.mean).toBeCloseTo(56, 9)
    expect(s.renderFps.p5).toBe(20)
    expect(s.renderFps.min).toBe(20)
    expect(s.frameMs.p95).toBe(50)
    expect(s.frameMs.worst).toBe(80)
    expect(s.triangles).toBe(5000)
  })

  it('reports tracking only from seconds where it was running', () => {
    const none = summarizeBenchmark(Array.from({ length: 6 }, () => sample()))!
    expect(none.trackingFps).toBeNull()
    expect(none.inferenceMs).toBeNull()

    const some = summarizeBenchmark(
      Array.from({ length: 10 }, (_, i) => sample({ trackingFps: i === 0 ? 0 : 30, inferenceMs: i === 0 ? 0 : 12 })),
    )!
    expect(some.trackingFps).toEqual({ mean: 30, p5: 30 })
    expect(some.inferenceMs).toEqual({ mean: 12, p95: 12 })
  })

  it('measures resource growth between the first and last second', () => {
    const s = summarizeBenchmark([sample(), sample({ geometries: 41, textures: 5 }), sample({ geometries: 43, textures: 2, heapMB: 112 })])!
    expect(s.geometryGrowth).toBe(3)
    expect(s.textureGrowth).toBe(0)
    expect(s.heapGrowthMB).toBe(12)
  })

  it('has no heap figure when the browser does not report one', () => {
    expect(summarizeBenchmark([sample({ heapMB: null }), sample({ heapMB: null })])!.heapGrowthMB).toBeNull()
    expect(summarizeBenchmark([sample({ heapMB: 100 }), sample({ heapMB: null })])!.heapGrowthMB).toBeNull()
  })

  it('returns null for no samples', () => {
    expect(summarizeBenchmark([])).toBeNull()
  })
})

describe('BenchmarkRecorder', () => {
  const run = (valid: number, invalid: number) => {
    const r = new BenchmarkRecorder()
    for (let i = 0; i < valid; i++) r.add(sample())
    for (let i = 0; i < invalid; i++) r.add(null)
    return r.finish()
  }

  it('needs a handful of measurements', () => {
    const r = run(4, 0)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toMatch(/Not enough measurements \(4\)/)
  })

  it('tolerates up to 20% of seconds without a measurement, and no more', () => {
    expect(run(24, 6).ok).toBe(true)
    const r = run(23, 7)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toMatch(/paused or not measured for 7 of 30 seconds/)
  })

  it('counts zero, NaN and infinite frame rates as not measured', () => {
    const r = new BenchmarkRecorder()
    for (let i = 0; i < 24; i++) r.add(sample())
    r.add(sample({ renderFps: 0 }))
    r.add(sample({ renderFps: Number.NaN }))
    r.add(sample({ renderFps: Number.POSITIVE_INFINITY }))
    expect(r.tickCount).toBe(27)
    const out = r.finish()
    expect(out.ok && out.summary.samples).toBe(24)
  })
})

describe('evaluateBenchmark', () => {
  it('passes a healthy run', () => {
    const lines = evaluateBenchmark(good())
    expect(lines).toHaveLength(6)
    expect(benchmarkPassed(lines)).toBe(true)
    expect(lines.filter((l) => l.ok === null)).toHaveLength(1)
  })

  it('fails slow rendering, with the numbers in the message', () => {
    const lines = evaluateBenchmark(good({ renderFps: { mean: 20, p5: 10, min: 8 } }))
    expect(lines.filter((l) => l.ok === false)).toHaveLength(2)
    expect(lines[0].text).toContain('20.0 FPS')
    expect(benchmarkPassed(lines)).toBe(false)
  })

  it('fails slow hand tracking but not a missing one', () => {
    expect(benchmarkPassed(evaluateBenchmark(good({ trackingFps: { mean: BENCHMARK_TARGETS.trackingMeanFps - 1, p5: 10 } })))).toBe(false)
    const without = evaluateBenchmark(good({ trackingFps: null, inferenceMs: null }))
    expect(benchmarkPassed(without)).toBe(true)
    expect(without[2]).toMatchObject({ ok: null })
  })

  it('flags growing GPU resources as a possible leak', () => {
    const lines = evaluateBenchmark(good({ geometryGrowth: 5, textureGrowth: 3 }))
    expect(lines.filter((l) => l.ok === false && /leak/.test(l.text))).toHaveLength(2)
    expect(evaluateBenchmark(good({ geometryGrowth: 2, textureGrowth: -4 })).every((l) => l.ok !== false)).toBe(true)
    expect(evaluateBenchmark(good()).some((l) => /leak/.test(l.text))).toBe(false)
  })

  it('treats memory as information, not a pass or fail', () => {
    const lines = evaluateBenchmark(good({ heapGrowthMB: 400 }))
    expect(benchmarkPassed(lines)).toBe(true)
    expect(lines.at(-1)).toMatchObject({ ok: null })
    expect(evaluateBenchmark(good({ heapGrowthMB: null }))).toHaveLength(5)
  })
})

describe('formatMarkdownRow', () => {
  it('writes a row that fits the header, and removes characters that would break the table', () => {
    const summary = good({ renderFps: { mean: 56, p5: 20, min: 20 }, trackingFps: null, inferenceMs: null, triangles: 12345 })
    expect(formatMarkdownRow({ machine: 'RTX 3050 | 12 threads', quality: 'medium', parts: 41 }, summary)).toBe(
      '| RTX 3050 / 12 threads | medium | 56 (slowest 5%: 20) | — | — | 41 parts, 12,345 triangles |',
    )
    expect(MARKDOWN_HEADER.split('\n')[0].split('|')).toHaveLength(8)
  })

  it('includes tracking numbers when they exist', () => {
    const row = formatMarkdownRow({ machine: 'M', quality: 'low', parts: 1 }, good())
    expect(row).toContain('| 29 | 11.0 (p95 15.0) |')
  })
})