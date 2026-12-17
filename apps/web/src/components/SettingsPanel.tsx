
import {
  LIMITS,
  type Hand,
  type HandRotation,
  type OpenPalmMode,
  type Quality,
  type SettingsSection,
  type Smoothing,
} from '@aether/core'
import { settingsStore, useSettings } from '../lib/stores'
import { Select, Slider, Toggle } from './controls'

const QUALITY: ReadonlyArray<readonly [Quality, string]> = [
  ['low', 'Low (integrated graphics)'],
  ['medium', 'Medium'],
  ['high', 'High'],
]

const SMOOTHING: ReadonlyArray<readonly [Smoothing, string]> = [
  ['smooth', 'Smooth (steadier, more lag)'],
  ['balanced', 'Balanced'],
  ['responsive', 'Responsive (faster, more jitter)'],
]

const HANDS: ReadonlyArray<readonly [Hand, string]> = [
  ['Right', 'Right'],
  ['Left', 'Left'],
]

const PALM: ReadonlyArray<readonly [OpenPalmMode, string]> = [
  ['select', 'Point, select & grab'],
  ['orbit', 'Orbit the camera'],
]

const ROTATION: ReadonlyArray<readonly [HandRotation, string]> = [
  ['full', 'Full wrist (turns the way your hand turns)'],
  ['roll', 'Roll only (steadier)'],
]

function Head({
  title,
  section,
}: {
  title: string
  section: SettingsSection
}) {
  return (
    <div className="head">
      <h2>{title}</h2>
      <button
        className="link"
        onClick={() => settingsStore.getState().reset(section)}
      >
        Reset
      </button>
    </div>
  )
}

interface Props {
  devices: MediaDeviceInfo[]
  calibration: string | null
  onCalibrate: () => void
  onSelectDevice: (id: string) => void
}

export function SettingsPanel(p: Props) {
  const s = useSettings((st) => st.settings)
  const persistent = useSettings((st) => st.persistent)
  const saveError = useSettings((st) => st.saveError)
  const update = settingsStore.getState().update

  const saved = s.camera.deviceId
  const percent = (v: number) => `${Math.round(v * 100)}%`

  return (
    <aside className="panel">
      <h2>Settings</h2>

      {!persistent && (
        <div className="banner">
          Browser storage is unavailable, so settings last for this session only.
        </div>
      )}

      {saveError && (
        <div className="feedback error">
          Could not save settings: {saveError}
        </div>
      )}

      <Head title="Camera" section="camera" />

      <label className="field">
        <span>Camera device</span>
        <select
          value={saved ?? ''}
          onChange={(e) => p.onSelectDevice(e.target.value)}
        >
          <option value="">Default camera</option>

          {saved && !p.devices.some((d) => d.deviceId === saved) && (
            <option value={saved}>Saved camera</option>
          )}

          {p.devices.map((d, i) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Camera ${i + 1}`}
            </option>
          ))}
        </select>
      </label>

      {p.devices.length === 0 && (
        <div className="muted note">
          Camera names appear after the camera has been started once.
        </div>
      )}

      <Toggle
        label="Start the camera when the workspace opens"
        checked={s.camera.autoStart}
        onChange={(v) => update({ camera: { autoStart: v } })}
      />

      <Head title="Gestures" section="gesture" />

      <Slider
        label="Pinch sensitivity"
        value={s.gesture.sensitivity}
        min={LIMITS.sensitivity[0]}
        max={LIMITS.sensitivity[1]}
        step={0.05}
        onChange={(v) => update({ gesture: { sensitivity: v } })}
      />

      <Select
        label="Dominant hand"
        value={s.gesture.dominantHand}
        options={HANDS}
        onChange={(v) => update({ gesture: { dominantHand: v } })}
      />

      <Slider
        label="Hold time before a grab"
        value={s.gesture.grabHoldMs}
        min={LIMITS.grabHoldMs[0]}
        max={LIMITS.grabHoldMs[1]}
        step={10}
        format={(v) => `${v} ms`}
        onChange={(v) => update({ gesture: { grabHoldMs: v } })}
      />

      <Select
        label="Tracking smoothing"
        value={s.gesture.smoothing}
        options={SMOOTHING}
        onChange={(v) => update({ gesture: { smoothing: v } })}
      />

      <h2>Tracking calibration</h2>

      <Slider
        label="Pinch closes below"
        value={s.gesture.pinchEnter}
        min={LIMITS.pinchEnter[0]}
        max={LIMITS.pinchEnter[1]}
        step={0.01}
        onChange={(v) => update({ gesture: { pinchEnter: v } })}
      />

      <Slider
        label="Pinch opens above"
        value={s.gesture.pinchExit}
        min={LIMITS.pinchExit[0]}
        max={LIMITS.pinchExit[1]}
        step={0.01}
        onChange={(v) => update({ gesture: { pinchExit: v } })}
      />

      <div className="actions">
        <button onClick={p.onCalibrate}>Calibrate pinch</button>
      </div>

      {p.calibration && (
        <div className="muted note">{p.calibration}</div>
      )}

      <Head title="Graphics" section="graphics" />

      <Select
        label="Quality"
        value={s.graphics.quality}
        options={QUALITY}
        onChange={(v) => update({ graphics: { quality: v } })}
      />

      <div className="muted note">
        Changing quality reloads the 3D view. Your scene is kept.
      </div>

      <Toggle
        label="Lower quality automatically if the frame rate stays low"
        checked={s.graphics.autoQuality}
        onChange={(v) => update({ graphics: { autoQuality: v } })}
      />

      <Toggle
        label="Show floor grid"
        checked={s.graphics.showGrid}
        onChange={(v) => update({ graphics: { showGrid: v } })}
      />

      <Head title="Input" section="input" />

      <Toggle
        label="Hand tracking (camera)"
        checked={s.input.hand}
        onChange={(v) => update({ input: { hand: v } })}
      />

      <Toggle
        label="Mouse"
        checked={s.input.mouse}
        onChange={(v) => update({ input: { mouse: v } })}
      />

      <Toggle
        label="Keyboard"
        checked={s.input.keyboard}
        onChange={(v) => update({ input: { keyboard: v } })}
        hint="At least one input method stays on."
      />

      <Slider
        label="Cursor edge reach"
        value={s.input.cursorReach}
        min={LIMITS.cursorReach[0]}
        max={LIMITS.cursorReach[1]}
        step={0.01}
        format={percent}
        onChange={(v) => update({ input: { cursorReach: v } })}
      />

      <Select
        label="Open-palm mode"
        value={s.input.openPalmMode}
        options={PALM}
        onChange={(v) => update({ input: { openPalmMode: v } })}
      />

      <Select
        label="Rotating a held object"
        value={s.input.rotation}
        options={ROTATION}
        onChange={(v) => update({ input: { rotation: v } })}
      />

      <Toggle
        label="Flick to spin"
        checked={s.input.flickSpin}
        onChange={(v) => update({ input: { flickSpin: v } })}
      />

      <Head title="Interface" section="ui" />

      <Toggle
        label="Show the start screen at launch"
        checked={s.ui.showIntro}
        onChange={(v) => update({ ui: { showIntro: v } })}
      />

      <Toggle
        label="Camera preview"
        checked={s.ui.showPreview}
        onChange={(v) => update({ ui: { showPreview: v } })}
      />

      <Toggle
        label="Hand skeleton overlay"
        checked={s.ui.showSkeleton}
        onChange={(v) => update({ ui: { showSkeleton: v } })}
      />

      <Toggle
        label="Hand cursor in the 3D view"
        checked={s.ui.showCursor}
        onChange={(v) => update({ ui: { showCursor: v } })}
      />

      <Toggle
        label="3D hand model in the scene"
        checked={s.ui.showHands3d}
        onChange={(v) => update({ ui: { showHands3d: v } })}
      />

        <Toggle 
        label="Dots on the joints of the 3D hand" 
        checked={s.ui.handJoints} 
        onChange={(v) => update({ ui: { handJoints: v } })} />

      <Toggle
        label="Hand rests on what it points at (depth lock and contact ring)"
        checked={s.ui.handTouch}
        onChange={(v) => update({ ui: { handTouch: v } })}
      />

        <Toggle label="Targeting brackets and labels (HUD)" 
        checked={s.ui.showHud}
        onChange={(v) => update({ ui: { showHud: v } })} 
        />

      <Toggle
        label="Control hints"
        checked={s.ui.showHelp}
        onChange={(v) => update({ ui: { showHelp: v } })}
      />

      <div className="actions">
        <button onClick={() => settingsStore.getState().reset()}>
          Reset all settings
        </button>
      </div>
    </aside>
  )
}
