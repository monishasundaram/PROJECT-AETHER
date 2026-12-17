import { useCallback, useEffect, useRef, useState } from 'react'
import { Workspace, setCursorMargin, useSceneStore, type RenderStats } from '@aether/three-engine'
import { AssemblyPanel } from './components/AssemblyPanel'
import { CameraPreview } from './components/CameraPreview'
import { ErrorBoundary } from './components/ErrorBoundary'
import { GesturePanel } from './components/GesturePanel'
import { HelpOverlay } from './components/HelpOverlay'
import { InspectionPanel } from './components/InspectionPanel'
import { IntroScreen } from './components/IntroScreen'
import { MonitorPanel } from './components/MonitorPanel'
import { ObjectPanel } from './components/ObjectPanel'
import { SettingsPanel } from './components/SettingsPanel'
import { StatusChips } from './components/StatusChips'
import { StatusPanel } from './components/StatusPanel'
import { useHandTracking } from './hooks/useHandTracking'
import { useMonitorSampler } from './hooks/useMonitorSampler'
import { useSystemChecks } from './hooks/useSystemChecks'
import { gestureBus } from './lib/gestureBus'
import { monitorStore, settingsStore, useSettings } from './lib/stores'
import { SavedPanel } from './components/SavedPanel'
import { useAutoQuality } from './hooks/useAutoQuality'

type Tab = 'workspace' | 'inspect' | 'assembly' | 'saved' | 'settings' | 'monitor'
const TABS: ReadonlyArray<readonly [Tab, string]> = [
  ['workspace', 'Workspace'],
  ['inspect', 'Inspection'],
  ['assembly', 'Assembly'],
  ['saved', 'Saved'],
  ['settings', 'Settings'],
  ['monitor', 'Monitor'],
]

export function App() {
  const settings = useSettings((s) => s.settings)
  const checks = useSystemChecks()
  const t = useHandTracking()
  useMonitorSampler()

  const [entered, setEntered] = useState(() => !settingsStore.getState().settings.ui.showIntro)
  const [tab, setTab] = useState<Tab>('workspace')
  const inspecting = useSceneStore((s) => s.inspectingId)
  const assembling = useSceneStore((s) => s.assemblingId)
  const autoStarted = useRef(false)
  const qualityNotice = useAutoQuality(entered)

  // Keyboard or gesture mode changes bring the matching tab forward.
  useEffect(() => {
    if (inspecting) setTab('inspect')
  }, [inspecting])
  useEffect(() => {
    if (assembling) setTab('assembly')
  }, [assembling])

  // Settings → 3D workspace.
  useEffect(() => {
    useSceneStore.getState().setHandMode(settings.input.openPalmMode)
  }, [settings.input.openPalmMode])
  useEffect(() => {
    setCursorMargin(settings.input.cursorReach)
  }, [settings.input.cursorReach])

  // Optional camera auto-start, once per launch, after the startup checks.
  const { start } = t
  useEffect(() => {
    if (!entered || checks.running || autoStarted.current) return
    autoStarted.current = true
    const s = settingsStore.getState().settings
    if (s.camera.autoStart && s.input.hand && checks.summary.cameraReady) void start()
  }, [entered, checks.running, checks.summary.cameraReady, start])

  const onRenderStats = useCallback((s: RenderStats) => monitorStore.getState().setRender(s), [])

  const blocked = !checks.running && !checks.summary.canEnter
  if (!entered || blocked) return <IntroScreen checks={checks} onEnter={() => setEntered(true)} />

  return (
    <div className="app">
      <header>
        <span className="brand">AETHER</span>
        <nav className="tabs">
          {TABS.map(([id, label]) => (
            <button key={id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
        <StatusChips cameraStatus={t.cameraStatus} gestureState={t.gesture?.state ?? null} handEnabled={settings.input.hand} />
      </header>

      <main>
        <div className="stage">
          <ErrorBoundary label="The 3D workspace">
            <Workspace
              bus={gestureBus}
              quality={settings.graphics.quality}
              showGrid={settings.graphics.showGrid}
              showCursor={settings.ui.showCursor && settings.input.hand}
              showHands={settings.ui.showHands3d && settings.input.hand}
              handJoints={settings.ui.handJoints}
              handTouch={settings.ui.handTouch}
              showHud={settings.ui.showHud}
              rotation={settings.input.rotation}
              flickSpin={settings.input.flickSpin}
              mouseEnabled={settings.input.mouse}
              keyboardEnabled={settings.input.keyboard}
              onRenderStats={onRenderStats}
            />
          </ErrorBoundary>
          <HelpOverlay />
              {qualityNotice && (
            <div key={qualityNotice.seq} className="toast">
              {qualityNotice.text}
            </div>
          )}
          <div className={`float ${settings.ui.showPreview ? '' : 'float-hidden'}`}>
            <CameraPreview videoRef={t.videoRef} canvasRef={t.canvasRef} cameraStatus={t.cameraStatus} />
          </div>
        </div>

        <div className="dock">
          <ErrorBoundary key={tab} label="This panel">
            {tab === 'workspace' && (
              <>
                {t.notice && <div className="feedback info">{t.notice}</div>}
                <StatusPanel
                  cameraStatus={t.cameraStatus}
                  trackerStatus={t.trackerStatus}
                  stats={t.stats}
                  hands={t.hands}
                  error={t.error}
                  devices={t.devices}
                  deviceId={t.deviceId}
                  onSelectDevice={t.selectDevice}
                  onStart={t.start}
                  onStop={t.stop}
                />
                <ObjectPanel />
                <GesturePanel
                  gesture={t.gesture}
                  events={t.events}
                  totals={t.totals}
                  config={t.config}
                  onConfig={t.updateConfig}
                  calibration={t.calibration}
                  onCalibrate={t.calibratePinch}
                  recording={t.recording}
                  onToggleRecording={t.toggleRecording}
                />
              </>
            )}
            {tab === 'inspect' && <InspectionPanel />}
            {tab === 'assembly' && <AssemblyPanel />}
            {tab === 'saved' && <SavedPanel />}
            {tab === 'settings' && (
              <SettingsPanel
                devices={t.devices}
                calibration={t.calibration}
                onCalibrate={t.calibratePinch}
                onSelectDevice={t.selectDevice}
              />
            )}
            {tab === 'monitor' && <MonitorPanel checks={checks.results} cameraActive={t.cameraStatus === 'active'} />}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  )
}