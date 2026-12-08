import { useState } from 'react'
import { MARKDOWN_HEADER, benchmarkPassed, evaluateBenchmark, formatMarkdownRow, type BenchmarkSummary } from '@aether/core'
import { useBenchmark } from '../hooks/useBenchmark'
import { downloadText } from '../lib/download'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
    </div>
  )
}

const MARK = { true: '✓', false: '✕', null: 'i' } as const
const TONE = { true: 'pass', false: 'fail', null: 'info' } as const

export function BenchmarkPanel({ gpu }: { gpu: string | null }) {
  const { state, start, cancel } = useBenchmark()
  const [message, setMessage] = useState<string | null>(null)
  const running = state.phase === 'running'

  async function copyRow(summary: BenchmarkSummary, quality: string, parts: number) {
    const machine = `${gpu ? gpu.slice(0, 60) : 'unknown GPU'} / ${navigator.hardwareConcurrency || '?'} threads`
    const text = `${MARKDOWN_HEADER}\n${formatMarkdownRow({ machine, quality, parts }, summary)}\n`
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Copied. Paste it into the README performance table.')
    } catch {
      downloadText('aether-benchmark.md', text)
      setMessage('Clipboard blocked, so the row was downloaded instead.')
    }
  }

  return (
    <>
      <h2>Benchmark</h2>
      <div className="muted note">
        For comparable numbers: add the three sample models, explode them, start the camera, then run. Leave the scene and the
        window alone while it runs.
      </div>
      <div className="actions">
        <button disabled={running} onClick={() => { setMessage(null); start(30) }}>
          Benchmark (30 s)
        </button>
        <button disabled={running} onClick={() => { setMessage(null); start(300) }}>
          Soak test (5 min)
        </button>
      </div>

      {state.phase === 'running' && (
        <>
          <div className="progress-line mono">
            <span>
              {state.elapsed} / {state.total} s
            </span>
            <button className="link" onClick={cancel}>
              Cancel
            </button>
          </div>
          <div className="bar">
            <i style={{ width: `${(state.elapsed / state.total) * 100}%` }} />
          </div>
        </>
      )}

      {state.phase === 'failed' && <div className="feedback error">{state.reason}</div>}

      {state.phase === 'done' && (
        <>
          {(() => {
            const s = state.summary
            const lines = evaluateBenchmark(s)
            return (
              <>
                <div className={`feedback ${benchmarkPassed(lines) ? 'ok' : 'warn'}`}>
                  {benchmarkPassed(lines) ? 'Meets the targets on this machine.' : 'Misses at least one target on this machine.'} (
                  {state.total} s run, {state.scene.parts} parts, quality {state.quality})
                </div>
                <div className="checks">
                  {lines.map((l) => (
                    <div key={l.text} className={`check ${TONE[String(l.ok) as keyof typeof TONE]}`}>
                      <span className="mark">{MARK[String(l.ok) as keyof typeof MARK]}</span>
                      <div className="muted">{l.text}</div>
                    </div>
                  ))}
                </div>
                <Row label="Render FPS (mean / slowest 5% / min)" value={`${s.renderFps.mean.toFixed(0)} / ${s.renderFps.p5.toFixed(0)} / ${s.renderFps.min.toFixed(0)}`} />
                <Row label="Frame time (mean / p95 / worst ms)" value={`${s.frameMs.mean.toFixed(1)} / ${s.frameMs.p95.toFixed(1)} / ${s.frameMs.worst.toFixed(0)}`} />
                <Row label="Tracking FPS" value={s.trackingFps ? `${s.trackingFps.mean.toFixed(0)} (slowest 5%: ${s.trackingFps.p5.toFixed(0)})` : 'not running'} />
                <Row label="Inference ms (mean / p95)" value={s.inferenceMs ? `${s.inferenceMs.mean.toFixed(1)} / ${s.inferenceMs.p95.toFixed(1)}` : 'not running'} />
                <Row label="Triangles" value={Math.round(s.triangles).toLocaleString('en-US')} />
                <div className="actions">
                  <button onClick={() => void copyRow(s, state.quality, state.scene.parts)}>Copy as README row</button>
                </div>
              </>
            )
          })()}
        </>
      )}
      {message && <div className="muted note">{message}</div>}
    </>
  )
}