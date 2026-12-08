import { useMemo, useState } from 'react'
import { assessPerformance, buildDiagnosticsReport, formatUptime, type CheckResult, type CheckStatus } from '@aether/core'
import { logBuffer } from '@aether/shared'
import { downloadText } from '../lib/download'
import { APP_VERSION, monitorStore, session, useLogs, useMonitor, useSettings } from '../lib/stores'
import { desktop } from '../lib/desktop'
import { BenchmarkPanel } from './BenchmarkPanel'

const MARK: Record<CheckStatus, string> = { pass: '✓', warn: '!', fail: '✕', info: 'i' }

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="row">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
    </div>
  )
}

function Spark({ label, values, max, unit }: { label: string; values: number[]; max: number; unit: string }) {
  const w = 120
  const h = 28
  const step = values.length > 1 ? w / (values.length - 1) : w
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 1 - (Math.min(v, max) / max) * (h - 2)).toFixed(1)}`).join(' ')
  const last = values.at(-1) ?? 0
  return (
    <div className="spark">
      <div className="row">
        <span className="label">{label}</span>
        <span className="value">
          {last.toFixed(0)} {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        {values.length > 1 && <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" />}
      </svg>
    </div>
  )
}

interface Props {
  checks: readonly CheckResult[]
  cameraActive: boolean
}

export function MonitorPanel({ checks, cameraActive }: Props) {
  const render = useMonitor((s) => s.render)
  const tracking = useMonitor((s) => s.tracking)
  const camera = useMonitor((s) => s.camera)
  const memory = useMonitor((s) => s.memory)
  const history = useMonitor((s) => s.history)
  const settings = useSettings((s) => s.settings)
  const logs = useLogs()
  const [message, setMessage] = useState<string | null>(null)

  const advice = useMemo(
    () => assessPerformance({ render, tracking, cameraActive, quality: settings.graphics.quality, memory }),
    [render, tracking, cameraActive, settings.graphics.quality, memory],
  )
  const buildReport = () =>
    buildDiagnosticsReport({
      appVersion: APP_VERSION,
      now: Date.now(),
      session,
      environment: {
        userAgent: navigator.userAgent,
        language: navigator.language,
        screen: `${screen.width}x${screen.height}`,
        devicePixelRatio: window.devicePixelRatio,
        gpu: checks.find((c) => c.id === 'webgl' && c.status === 'pass')?.detail ?? null,
      },
      checks,
      settings,
      render,
      tracking,
      camera,
      memory,
      logs,
    })

  async function copy() {
    const text = buildReport()
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Diagnostics copied to the clipboard.')
    } catch {
      downloadText('aether-diagnostics.txt', text)
      setMessage('Clipboard blocked, so the report was downloaded instead.')
    }
  }

  const recent = logs.slice(-40).reverse()

  return (
    <aside className="panel">
      <h2>System monitor</h2>
      <Stat label="Session" value={`up ${formatUptime(Date.now() - session.startedAt)} · launch #${session.launchCount}`} />
      <Stat label="Runtime" value={desktop ? `Desktop ${desktop.appVersion} · Electron ${desktop.versions.electron}` : 'Browser'} />

      {advice.map((a) => (
        <div key={a.text} className={`feedback ${a.tone === 'error' ? 'error' : 'warn'}`}>
          {a.text}
        </div>
      ))}

      <h2>History (last 2 minutes)</h2>
      <Spark label="Render" values={history.map((h) => h.renderFps)} max={60} unit="FPS" />
      <Spark label="Hand tracking" values={history.map((h) => h.trackingFps)} max={40} unit="FPS" />
      <Spark label="Frame time" values={history.map((h) => h.frameMs)} max={50} unit="ms" />

      <h2>Rendering</h2>
      <Stat label="Frame" value={render.fps ? `${render.frameMs.toFixed(1)} ms (worst ${render.worstFrameMs.toFixed(0)})` : '—'} />
      <Stat label="Draw calls" value={String(render.calls)} />
      <Stat label="Triangles" value={render.triangles.toLocaleString()} />
      <Stat label="GPU geometries / textures" value={`${render.geometries} / ${render.textures}`} />

      <h2>Hand tracking</h2>
      <Stat label="Inference" value={tracking.inferenceMs ? `${tracking.inferenceMs.toFixed(1)} ms` : '—'} />
      <Stat label="Delegate" value={tracking.delegate ?? '—'} />
      <Stat label="Hands" value={String(tracking.hands)} />
      <Stat
        label="Camera"
        value={camera ? `${camera.width}×${camera.height}${camera.frameRate ? ` @ ${Math.round(camera.frameRate)}` : ''}` : 'off'}
      />
      <Stat label="JS memory" value={memory ? `${memory.usedMB.toFixed(0)} / ${memory.limitMB.toFixed(0)} MB` : 'not reported'} />
            <BenchmarkPanel gpu={checks.find((c) => c.id === 'webgl' && c.status === 'pass')?.detail ?? null} />

      <h2>Startup checks</h2>
      <div className="checks">
        {checks.map((r) => (
          <div key={r.id} className={`check ${r.status}`}>
            <span className="mark">{MARK[r.status]}</span>
            <div>
              <div>{r.label}</div>
              <div className="muted">{r.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <h2>Log</h2>
      <div className="log mono">
        {recent.length === 0 && <span className="muted">empty</span>}
        {recent.map((e) => (
          <div key={e.id} className={`log-${e.level}`}>
            {new Date(e.time).toISOString().slice(11, 19)} [{e.scope}] {e.message}
          </div>
        ))}
      </div>

      <div className="actions">
        <button onClick={() => void copy()}>Copy diagnostics</button>
        <button onClick={() => downloadText('aether-diagnostics.txt', buildReport())}>Download</button>
      </div>
      <div className="actions">
        <button onClick={() => logBuffer.clear()}>Clear log</button>
        <button onClick={() => monitorStore.getState().clearHistory()}>Clear history</button>
      </div>
      {message && <div className="muted note">{message}</div>}
    </aside>
  )
}