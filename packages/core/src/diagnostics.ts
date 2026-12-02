import type { LogEntry } from '@aether/shared'
import type { CameraStats, MemoryStats, RenderStatsSample, TrackingMetrics } from './monitor'
import type { SessionInfo } from './session'
import type { Settings } from './settings'

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info'
export type CameraPermission = 'granted' | 'prompt' | 'denied' | 'unsupported'

export interface CheckResult {
  id: string
  label: string
  status: CheckStatus
  detail: string
}

/** What the environment can tell us. The browser implementation lives in the app, so tests can fake it. */
export interface EnvProbe {
  isSecureContext(): boolean
  hasWebAssembly(): boolean
  hasMediaDevices(): boolean
  webgl2(): { ok: boolean; renderer: string | null }
  storagePersistent(): boolean
  cameraPermission(): Promise<CameraPermission>
  cameraCount(): Promise<number>
}

const res = (id: string, label: string, status: CheckStatus, detail: string): CheckResult => ({ id, label, status, detail })

/** Runs the startup checks one after another, reporting each as it completes. Never throws. */
export async function runSystemChecks(probe: EnvProbe, onResult?: (r: CheckResult) => void): Promise<CheckResult[]> {
  const results: CheckResult[] = []
  const attempt = async (id: string, label: string, fatal: boolean, run: () => CheckResult | Promise<CheckResult>) => {
    let r: CheckResult
    try {
      r = await run()
    } catch (err) {
      r = res(id, label, fatal ? 'fail' : 'warn', `Check failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    results.push(r)
    onResult?.(r)
  }
  const hasApi = (() => {
    try {
      return probe.hasMediaDevices()
    } catch {
      return false
    }
  })()

  await attempt('webgl', 'Graphics (WebGL 2)', true, () => {
    const g = probe.webgl2()
    return g.ok
      ? res('webgl', 'Graphics (WebGL 2)', 'pass', g.renderer ?? 'WebGL 2 available')
      : res('webgl', 'Graphics (WebGL 2)', 'fail', 'WebGL 2 is not available. Update your browser or graphics drivers; the 3D workspace cannot run without it.')
  })

  await attempt('wasm', 'WebAssembly', false, () =>
    probe.hasWebAssembly()
      ? res('wasm', 'WebAssembly', 'pass', 'Supported')
      : res('wasm', 'WebAssembly', 'warn', 'Not supported, so hand tracking cannot run. Mouse and keyboard still work.'),
  )

  await attempt('secure', 'Secure context', false, () =>
    probe.isSecureContext()
      ? res('secure', 'Secure context', 'pass', 'https or localhost')
      : res('secure', 'Secure context', 'warn', 'The camera is only available on https or localhost.'),
  )

  await attempt('camera-api', 'Camera API', false, () =>
    hasApi
      ? res('camera-api', 'Camera API', 'pass', 'Available')
      : res('camera-api', 'Camera API', 'warn', 'Not available in this browser or context. Mouse and keyboard only.'),
  )

  await attempt('camera-permission', 'Camera permission', false, async () => {
    if (!hasApi) return res('camera-permission', 'Camera permission', 'info', 'Skipped: no camera API.')
    switch (await probe.cameraPermission()) {
      case 'granted':
        return res('camera-permission', 'Camera permission', 'pass', 'Granted')
      case 'denied':
        return res('camera-permission', 'Camera permission', 'warn', "Blocked. Allow camera access in your browser's site settings, then check again.")
      case 'prompt':
        return res('camera-permission', 'Camera permission', 'info', 'Not requested yet. Your browser will ask when the camera starts.')
      default:
        return res('camera-permission', 'Camera permission', 'info', 'Cannot be read in this browser. It will ask when the camera starts.')
    }
  })

  await attempt('camera-devices', 'Camera', false, async () => {
    if (!hasApi) return res('camera-devices', 'Camera', 'info', 'Skipped: no camera API.')
    const n = await probe.cameraCount()
    return n > 0
      ? res('camera-devices', 'Camera', 'pass', `${n} camera${n === 1 ? '' : 's'} found`)
      : res('camera-devices', 'Camera', 'warn', 'No camera detected. Mouse and keyboard controls are still available.')
  })

  await attempt('storage', 'Settings storage', false, () =>
    probe.storagePersistent()
      ? res('storage', 'Settings storage', 'pass', 'Settings are saved between launches')
      : res('storage', 'Settings storage', 'warn', 'Browser storage is unavailable, so settings will not be saved between launches.'),
  )

  return results
}

export interface CheckSummary {
  /** False only when something essential (3D rendering) is missing. */
  canEnter: boolean
  cameraReady: boolean
  hasWarnings: boolean
}

export function summarizeChecks(results: readonly CheckResult[]): CheckSummary {
  const status = (id: string) => results.find((r) => r.id === id)?.status
  return {
    canEnter: !results.some((r) => r.status === 'fail'),
    cameraReady: status('camera-api') === 'pass' && status('camera-devices') === 'pass' && status('camera-permission') !== 'warn',
    hasWarnings: results.some((r) => r.status === 'warn'),
  }
}

export function formatUptime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`
  if (m > 0) return `${m}m ${pad(s)}s`
  return `${s}s`
}

export interface DiagnosticsInput {
  appVersion: string
  now: number
  session: Pick<SessionInfo, 'id' | 'startedAt' | 'launchCount'>
  environment: { userAgent: string; language: string; screen: string; devicePixelRatio: number; gpu: string | null }
  checks: readonly CheckResult[]
  settings: Settings
  render: RenderStatsSample
  tracking: TrackingMetrics
  camera: CameraStats | null
  memory: MemoryStats | null
  logs: readonly LogEntry[]
}

const LOG_LINES = 30

/** A plain-text report users can paste into a bug report. The camera device ID is masked. */
export function buildDiagnosticsReport(i: DiagnosticsInput): string {
  const lines: string[] = [`AETHER diagnostics (v${i.appVersion})`, `Generated: ${new Date(i.now).toISOString()}`]
  const section = (title: string) => lines.push('', `## ${title}`)

  section('Session')
  lines.push(`Session: ${i.session.id}`, `Launch #${i.session.launchCount}, up ${formatUptime(i.now - i.session.startedAt)}`)

  section('Environment')
  lines.push(
    `User agent: ${i.environment.userAgent}`,
    `Language: ${i.environment.language}`,
    `Screen: ${i.environment.screen} @ ${i.environment.devicePixelRatio}x`,
    `GPU: ${i.environment.gpu ?? 'unknown'}`,
  )

  section('System checks')
  for (const c of i.checks) lines.push(`[${c.status.toUpperCase()}] ${c.label}: ${c.detail}`)

  section('Performance')
  const r = i.render
  lines.push(
    `Render: ${r.fps.toFixed(1)} FPS, ${r.frameMs.toFixed(1)} ms/frame (worst ${r.worstFrameMs.toFixed(1)} ms), ${r.calls} draw calls, ${r.triangles} triangles, ${r.geometries} geometries, ${r.textures} textures`,
    `Hand tracking: ${i.tracking.fps.toFixed(1)} FPS, ${i.tracking.inferenceMs.toFixed(1)} ms inference, ${i.tracking.delegate ?? 'not running'}, ${i.tracking.hands} hand(s)`,
    i.camera
      ? `Camera: ${i.camera.label}, ${i.camera.width}x${i.camera.height}${i.camera.frameRate ? ` @ ${Math.round(i.camera.frameRate)} fps` : ''}`
      : 'Camera: off',
    i.memory ? `JS memory: ${i.memory.usedMB.toFixed(0)} / ${i.memory.limitMB.toFixed(0)} MB` : 'JS memory: not reported by this browser',
  )

  section('Settings')
  const masked = { ...i.settings, camera: { ...i.settings.camera, deviceId: i.settings.camera.deviceId ? '(set)' : null } }
  lines.push(JSON.stringify(masked, null, 2))

  const recent = i.logs.slice(-LOG_LINES)
  section(`Recent log (last ${recent.length})`)
  if (recent.length === 0) lines.push('(none)')
  for (const e of recent) {
    lines.push(`${new Date(e.time).toISOString().slice(11, 23)} ${e.level.toUpperCase().padEnd(5)} [${e.scope}] ${e.message}`)
  }
  return lines.join('\n')
}