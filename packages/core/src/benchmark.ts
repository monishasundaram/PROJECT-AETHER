/** One second of measurements. */
export interface BenchmarkSample {
  renderFps: number
  frameMs: number
  worstFrameMs: number
  trackingFps: number
  inferenceMs: number
  triangles: number
  geometries: number
  textures: number
  heapMB: number | null
}

export interface BenchmarkSummary {
  samples: number
  renderFps: { mean: number; p5: number; min: number }
  frameMs: { mean: number; p95: number; worst: number }
  /** Null when hand tracking was not running during the run. */
  trackingFps: { mean: number; p5: number } | null
  inferenceMs: { mean: number; p95: number } | null
  triangles: number
  geometryGrowth: number
  textureGrowth: number
  heapGrowthMB: number | null
}

export const BENCHMARK_TARGETS = {
  renderMeanFps: 30,
  renderP5Fps: 24,
  trackingMeanFps: 24,
  maxResourceGrowth: 2,
} as const

export const MIN_VALID_SAMPLES = 5
export const MAX_SKIPPED_FRACTION = 0.2

const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length

/** Nearest-rank percentile. NaN for an empty list. Does not modify the input. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return Number.NaN
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil((p / 100) * sorted.length)
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))]
}

export function summarizeBenchmark(samples: readonly BenchmarkSample[]): BenchmarkSummary | null {
  if (samples.length === 0) return null
  const fps = samples.map((s) => s.renderFps)
  const frame = samples.map((s) => s.frameMs)
  const tracked = samples.filter((s) => s.trackingFps > 0)
  const trackingFps = tracked.map((s) => s.trackingFps)
  const inference = tracked.map((s) => s.inferenceMs)
  const heap = samples.map((s) => s.heapMB).filter((v): v is number => v !== null)
  const first = samples[0]
  const last = samples[samples.length - 1]

  return {
    samples: samples.length,
    renderFps: { mean: mean(fps), p5: percentile(fps, 5), min: Math.min(...fps) },
    frameMs: { mean: mean(frame), p95: percentile(frame, 95), worst: Math.max(...samples.map((s) => s.worstFrameMs)) },
    trackingFps: tracked.length > 0 ? { mean: mean(trackingFps), p5: percentile(trackingFps, 5) } : null,
    inferenceMs: tracked.length > 0 ? { mean: mean(inference), p95: percentile(inference, 95) } : null,
    triangles: last.triangles,
    geometryGrowth: last.geometries - first.geometries,
    textureGrowth: last.textures - first.textures,
    heapGrowthMB: heap.length >= 2 ? heap[heap.length - 1] - heap[0] : null,
  }
}

export type BenchmarkOutcome = { ok: true; summary: BenchmarkSummary } | { ok: false; reason: string }

/** Collects one entry per second. A null entry means "nothing was measured that second". */
export class BenchmarkRecorder {
  private samples: BenchmarkSample[] = []
  private ticks = 0

  add(sample: BenchmarkSample | null): void {
    this.ticks++
    if (sample && Number.isFinite(sample.renderFps) && sample.renderFps > 0) this.samples.push(sample)
  }

  get tickCount(): number {
    return this.ticks
  }

  finish(): BenchmarkOutcome {
    const skipped = this.ticks - this.samples.length
    if (this.samples.length < MIN_VALID_SAMPLES) {
      return { ok: false, reason: `Not enough measurements (${this.samples.length}). Keep the 3D view visible while the benchmark runs.` }
    }
    if (skipped / this.ticks > MAX_SKIPPED_FRACTION) {
      return {
        ok: false,
        reason: `Rendering was paused or not measured for ${skipped} of ${this.ticks} seconds (a hidden or minimised window?). Keep AETHER visible and try again.`,
      }
    }
    const summary = summarizeBenchmark(this.samples)
    return summary ? { ok: true, summary } : { ok: false, reason: 'No measurements were collected.' }
  }
}

export interface VerdictLine {
  /** true = meets the target, false = misses it, null = information only. */
  ok: boolean | null
  text: string
}

function signed(n: number, digits = 0): string {
  const rounded = Number(n.toFixed(digits))
  const text = rounded.toFixed(digits)
  return rounded > 0 ? `+${text}` : text
}

export function evaluateBenchmark(s: BenchmarkSummary): VerdictLine[] {
  const t = BENCHMARK_TARGETS
  const lines: VerdictLine[] = [
    { ok: s.renderFps.mean >= t.renderMeanFps, text: `Rendering averaged ${s.renderFps.mean.toFixed(1)} FPS (target ${t.renderMeanFps} or more).` },
    {
      ok: s.renderFps.p5 >= t.renderP5Fps,
      text: `The slowest 5% of seconds ran at ${s.renderFps.p5.toFixed(1)} FPS or less (target ${t.renderP5Fps} or more).`,
    },
  ]
  if (s.trackingFps) {
    lines.push({
      ok: s.trackingFps.mean >= t.trackingMeanFps,
      text: `Hand tracking averaged ${s.trackingFps.mean.toFixed(1)} FPS (target ${t.trackingMeanFps} or more).`,
    })
  } else {
    lines.push({ ok: null, text: 'Hand tracking was not running, so it was not measured. Start the camera first to include it.' })
  }
  const geometry = s.geometryGrowth <= t.maxResourceGrowth
  lines.push({ ok: geometry, text: `GPU geometries changed by ${signed(s.geometryGrowth)} during the run.${geometry ? '' : ' That may be a resource leak.'}` })
  const textures = s.textureGrowth <= t.maxResourceGrowth
  lines.push({ ok: textures, text: `GPU textures changed by ${signed(s.textureGrowth)} during the run.${textures ? '' : ' That may be a resource leak.'}` })
  if (s.heapGrowthMB !== null) {
    lines.push({
      ok: null,
      text: `JavaScript memory changed by ${signed(s.heapGrowthMB)} MB. Small swings are normal garbage collection; a steady climb over several minutes is not.`,
    })
  }
  return lines
}

export const benchmarkPassed = (lines: readonly VerdictLine[]): boolean => lines.every((l) => l.ok !== false)

export interface BenchmarkInfo {
  machine: string
  quality: string
  parts: number
}

export const MARKDOWN_HEADER =
  '| Machine | Quality | Render FPS | Tracking FPS | Inference (ms) | Scene |\n| --- | --- | --- | --- | --- | --- |'

const cell = (text: string): string => text.replace(/\|/g, '/').replace(/\s+/g, ' ').trim()

/** One row for the README performance table. */
export function formatMarkdownRow(info: BenchmarkInfo, s: BenchmarkSummary): string {
  const render = `${s.renderFps.mean.toFixed(0)} (slowest 5%: ${s.renderFps.p5.toFixed(0)})`
  const tracking = s.trackingFps ? s.trackingFps.mean.toFixed(0) : '—'
  const inference = s.inferenceMs ? `${s.inferenceMs.mean.toFixed(1)} (p95 ${s.inferenceMs.p95.toFixed(1)})` : '—'
  const scene = `${info.parts} parts, ${Math.round(s.triangles).toLocaleString('en-US')} triangles`
  return `| ${cell(info.machine)} | ${cell(info.quality)} | ${render} | ${tracking} | ${inference} | ${scene} |`
}