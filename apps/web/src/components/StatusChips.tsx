import type { CameraStatus } from '@aether/shared'
import { useMonitor } from '../lib/stores'

const camTone = (s: CameraStatus) =>
  s === 'active' ? 'ok' : s === 'requesting' ? 'warn' : s === 'idle' ? 'off' : 'bad'

const fpsTone = (fps: number) => (fps === 0 ? 'off' : fps < 24 ? 'bad' : fps < 30 ? 'warn' : 'ok')

function Chip({ tone, label, value }: { tone: string; label: string; value: string }) {
  return (
    <span className="chip">
      <i className={`dot ${tone}`} />
      <span className="muted">{label}</span> {value}
    </span>
  )
}

interface Props {
  cameraStatus: CameraStatus
  gestureState: string | null
  handEnabled: boolean
}

export function StatusChips({ cameraStatus, gestureState, handEnabled }: Props) {
  const renderFps = useMonitor((s) => s.render.fps)
  const trackFps = useMonitor((s) => s.tracking.fps)

  return (
    <div className="chips">
      <Chip tone={handEnabled ? camTone(cameraStatus) : 'off'} label="Camera" value={handEnabled ? cameraStatus : 'disabled'} />
      <Chip tone={fpsTone(trackFps)} label="Tracking" value={trackFps ? `${trackFps.toFixed(0)} FPS` : 'off'} />
      <Chip tone={fpsTone(renderFps)} label="Render" value={renderFps ? `${renderFps.toFixed(0)} FPS` : '—'} />
      <Chip tone="off" label="Gesture" value={cameraStatus === 'active' && gestureState ? gestureState.replace('_', ' ') : 'mouse / keyboard'} />
    </div>
  )
}