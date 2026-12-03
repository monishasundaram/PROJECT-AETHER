import { useEffect, useState } from 'react'
import type { CameraAccess } from '@aether/shared'
import { desktop } from '../lib/desktop'
import type { CheckStatus } from '@aether/core'
import type { useSystemChecks } from '../hooks/useSystemChecks'
import { describeCameraRequestError } from '../lib/cameraErrors'
import { settingsStore, useSettings } from '../lib/stores'

const MARK: Record<CheckStatus, string> = { pass: '✓', warn: '!', fail: '✕', info: 'i' }

interface Props {
  checks: ReturnType<typeof useSystemChecks>
  onEnter: () => void
}

export function IntroScreen({ checks, onEnter }: Props) {
  const showIntro = useSettings((s) => s.settings.ui.showIntro)
  const [requesting, setRequesting] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)
  const { results, running, summary } = checks

    const [osCamera, setOsCamera] = useState<CameraAccess | null>(null)
  useEffect(() => {
    if (!desktop || checks.running) return
    let current = true
    desktop
      .getCameraAccess()
      .then((a) => current && setOsCamera(a))
      .catch(() => current && setOsCamera('unknown'))
    return () => {
      current = false
    }
  }, [checks.running])
  const osBlocked = osCamera === 'denied' || osCamera === 'restricted'

  const status = (id: string) => results.find((r) => r.id === id)?.status
  const canAskForCamera = !running && status('camera-api') === 'pass' && status('camera-permission') !== 'pass'

  async function requestCamera() {
    setRequesting(true)
    setRequestError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      stream.getTracks().forEach((t) => t.stop()) // this was only to obtain permission
    } catch (err) {
      setRequestError(describeCameraRequestError(err))
    } finally {
      setRequesting(false)
      void checks.rerun()
    }
  }

  return (
    <div className="intro">
      <div className="intro-card">
        <div className="intro-brand">AETHER</div>
        <div className="intro-sub">Advanced Environment for Technological Exploration &amp; Reality</div>

        <h2>System initialization</h2>
        <div className="checks">
          {results.map((r) => (
            <div key={r.id} className={`check ${r.status}`}>
              <span className="mark">{MARK[r.status]}</span>
              <div>
                <div>{r.label}</div>
                <div className="muted">{r.detail}</div>
              </div>
            </div>
          ))}
          {running && <div className="muted note">Running checks…</div>}
        </div>

        {!running && !summary.canEnter && (
          <div className="feedback error">AETHER cannot start on this device. See the failed check above, fix it, then press Check again.</div>
        )}
        {!running && summary.canEnter && summary.hasWarnings && (
          <div className="feedback warn">Some features are limited. You can still enter: mouse and keyboard controls always work.</div>
        )}

        {desktop && osBlocked && (
          <div className="feedback warn">
            {desktop.platform === 'win32'
              ? 'Windows is blocking camera access for desktop apps. In Settings → Privacy & security → Camera, turn on “Let desktop apps access your camera”.'
              : 'Your system settings are blocking camera access for this app.'}
            <div className="actions">
                            <button onClick={() => void desktop?.openCameraSettings()}>Open camera settings</button>
            </div>
          </div>
        )}
        
        {requestError && <div className="feedback error">{requestError}</div>}

        <div className="actions">
          <button disabled={running || !summary.canEnter} className="primary" onClick={onEnter}>
            Enter workspace
          </button>
          <button disabled={running || requesting} onClick={() => void checks.rerun()}>
            Check again
          </button>
        </div>
        {canAskForCamera && (
          <div className="actions">
            <button disabled={requesting} onClick={() => void requestCamera()}>
              {requesting ? 'Waiting for permission…' : 'Enable camera'}
            </button>
          </div>
        )}

        <label className="toggle intro-toggle">
          <input
            type="checkbox"
            checked={showIntro}
            onChange={(e) => settingsStore.getState().update({ ui: { showIntro: e.target.checked } })}
          />
          <span>Show this screen at launch</span>
        </label>
      </div>
    </div>
  )
}