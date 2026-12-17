export const SETTINGS_VERSION = 1

export type Quality = 'low' | 'medium' | 'high'
export type Smoothing = 'smooth' | 'balanced' | 'responsive'
export type Hand = 'Left' | 'Right'
export type OpenPalmMode = 'select' | 'orbit'

export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high']
export const SMOOTHINGS: readonly Smoothing[] = ['smooth', 'balanced', 'responsive']
export const HANDS: readonly Hand[] = ['Left', 'Right']
export const OPEN_PALM_MODES: readonly OpenPalmMode[] = ['select', 'orbit']
export type HandRotation = 'full' | 'roll'
export const HAND_ROTATIONS: readonly HandRotation[] = ['full', 'roll']

export interface Settings {
  version: typeof SETTINGS_VERSION
  camera: {
    /** Preferred camera. null = browser default. */
    deviceId: string | null
    autoStart: boolean
  }
  gesture: {
    sensitivity: number
    dominantHand: Hand
    pinchEnter: number
    pinchExit: number
    grabHoldMs: number
    smoothing: Smoothing
  }
    graphics: {
    quality: Quality
    showGrid: boolean
    /** Steps quality down automatically if the frame rate stays low. */
    autoQuality: boolean
  }
  input: {
    hand: boolean
    mouse: boolean
    keyboard: boolean
    /** Fraction of the camera frame (each edge) that is "dead", so screen edges are reachable. */
    cursorReach: number
    openPalmMode: OpenPalmMode
    rotation: HandRotation
    flickSpin: boolean
  }
  ui: {
    showIntro: boolean
    showPreview: boolean
    showSkeleton: boolean
    showCursor: boolean
    showHands3d: boolean
    handJoints: boolean
    handTouch: boolean
    showHud: boolean
    showHelp: boolean
  }
}

export type SettingsSection = Exclude<keyof Settings, 'version'>
export type SettingsPatch = { [K in SettingsSection]?: Partial<Settings[K]> }

export const LIMITS = {
  sensitivity: [0.5, 1.5],
  pinchEnter: [0.1, 0.6],
  pinchExit: [0.15, 0.8],
  grabHoldMs: [100, 800],
  cursorReach: [0, 0.25],
} as const satisfies Record<string, readonly [number, number]>

/** Pinch exit must stay at least this far above pinch enter, or pinches would flicker. */
export const MIN_PINCH_GAP = 0.05

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  camera: { deviceId: null, autoStart: false },
  gesture: { sensitivity: 1, dominantHand: 'Right', pinchEnter: 0.28, pinchExit: 0.4, grabHoldMs: 250, smoothing: 'balanced' },
  graphics: { quality: 'medium', showGrid: true, autoQuality: true },    input: { hand: true, mouse: true, keyboard: true, cursorReach: 0.12, openPalmMode: 'select', rotation: 'full', flickSpin: true },
  ui: { showIntro: true, showPreview: true, showSkeleton: true, showCursor: true, showHands3d: true, handJoints: true, handTouch: true, showHud: true, showHelp: true },}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly unknown[]).includes(v) ? (v as T) : fallback
const num = (v: unknown, [min, max]: readonly [number, number], fallback: number, decimals: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback
  const f = 10 ** decimals
  return Math.round(Math.min(max, Math.max(min, v)) * f) / f
}

/** Turns anything (saved JSON, a patch, garbage) into valid settings. Never throws. */
export function sanitizeSettings(input: unknown): Settings {
  const d = DEFAULT_SETTINGS
  const root = isRecord(input) ? input : {}
  const cam = isRecord(root.camera) ? root.camera : {}
  const g = isRecord(root.gesture) ? root.gesture : {}
  const gfx = isRecord(root.graphics) ? root.graphics : {}
  const inp = isRecord(root.input) ? root.input : {}
  const ui = isRecord(root.ui) ? root.ui : {}

  const pinchEnter = num(g.pinchEnter, LIMITS.pinchEnter, d.gesture.pinchEnter, 3)
  let pinchExit = num(g.pinchExit, LIMITS.pinchExit, d.gesture.pinchExit, 3)
  const minExit = Math.round((pinchEnter + MIN_PINCH_GAP) * 1000) / 1000
  if (pinchExit < minExit) pinchExit = Math.min(LIMITS.pinchExit[1], minExit)

  const hand = bool(inp.hand, d.input.hand)
  let mouse = bool(inp.mouse, d.input.mouse)
  const keyboard = bool(inp.keyboard, d.input.keyboard)
  if (!hand && !mouse && !keyboard) mouse = true // never leave the user with no way to interact

  return {
    version: SETTINGS_VERSION,
    camera: {
      deviceId: typeof cam.deviceId === 'string' && cam.deviceId.length > 0 && cam.deviceId.length <= 512 ? cam.deviceId : null,
      autoStart: bool(cam.autoStart, d.camera.autoStart),
    },
    gesture: {
      sensitivity: num(g.sensitivity, LIMITS.sensitivity, d.gesture.sensitivity, 2),
      dominantHand: pick(g.dominantHand, HANDS, d.gesture.dominantHand),
      pinchEnter,
      pinchExit,
      grabHoldMs: num(g.grabHoldMs, LIMITS.grabHoldMs, d.gesture.grabHoldMs, 0),
      smoothing: pick(g.smoothing, SMOOTHINGS, d.gesture.smoothing),
    },
    graphics: {
      quality: pick(gfx.quality, QUALITIES, d.graphics.quality),
      showGrid: bool(gfx.showGrid, d.graphics.showGrid),
      autoQuality: bool(gfx.autoQuality, d.graphics.autoQuality),
    },
    input: {
      hand,
      mouse,
      keyboard,
      cursorReach: num(inp.cursorReach, LIMITS.cursorReach, d.input.cursorReach, 2),
      openPalmMode: pick(inp.openPalmMode, OPEN_PALM_MODES, d.input.openPalmMode),
      rotation: pick(inp.rotation, HAND_ROTATIONS, d.input.rotation),
      flickSpin: bool(inp.flickSpin, d.input.flickSpin),
    },
    ui: {
      showIntro: bool(ui.showIntro, d.ui.showIntro),
      showPreview: bool(ui.showPreview, d.ui.showPreview),
      showSkeleton: bool(ui.showSkeleton, d.ui.showSkeleton),
      showCursor: bool(ui.showCursor, d.ui.showCursor),
      showHands3d: bool(ui.showHands3d, d.ui.showHands3d),
      handJoints: bool(ui.handJoints, d.ui.handJoints),
      handTouch: bool(ui.handTouch, d.ui.handTouch),
      showHud: bool(ui.showHud, d.ui.showHud),
      showHelp: bool(ui.showHelp, d.ui.showHelp),
    },
  }
}

export function parseStoredSettings(raw: string | null): Settings {
  if (raw === null) return DEFAULT_SETTINGS
  try {
    return sanitizeSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_SETTINGS
  }
}

const same = <T extends object>(a: T, b: T): boolean => {
  const ka = Object.keys(a) as Array<keyof T>
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}

/**
 * Reuses `prev`'s section objects when nothing in them changed, so subscribers to an
 * untouched section aren't notified (and engines aren't reconfigured) by unrelated edits.
 */
export function stabilize(prev: Settings, next: Settings): Settings {
  const camera = same(prev.camera, next.camera) ? prev.camera : next.camera
  const gesture = same(prev.gesture, next.gesture) ? prev.gesture : next.gesture
  const graphics = same(prev.graphics, next.graphics) ? prev.graphics : next.graphics
  const input = same(prev.input, next.input) ? prev.input : next.input
  const ui = same(prev.ui, next.ui) ? prev.ui : next.ui
  if (
    camera === prev.camera &&
    gesture === prev.gesture &&
    graphics === prev.graphics &&
    input === prev.input &&
    ui === prev.ui
  ) {
    return prev
  }
  return { version: SETTINGS_VERSION, camera, gesture, graphics, input, ui }
}

export function applyPatch(current: Settings, patch: SettingsPatch): Settings {
  return stabilize(
    current,
    sanitizeSettings({
      ...current,
      camera: { ...current.camera, ...patch.camera },
      gesture: { ...current.gesture, ...patch.gesture },
      graphics: { ...current.graphics, ...patch.graphics },
      input: { ...current.input, ...patch.input },
      ui: { ...current.ui, ...patch.ui },
    }),
  )
}

export function resetSection(current: Settings, section: SettingsSection): Settings {
  const next = Object.assign({}, current, { [section]: DEFAULT_SETTINGS[section] }) as Settings
  return stabilize(current, next)
}