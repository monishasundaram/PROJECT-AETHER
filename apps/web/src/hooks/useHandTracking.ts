import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createLogger,
  type CameraStatus,
  type TrackedHand,
  type TrackerStatus,
  type TrackingStats,
} from '@aether/shared'
import { EMPTY_TRACKING, type Settings } from '@aether/core'
import { CameraError, CameraManager, HandTracker, SMOOTHING_PRESETS } from '@aether/vision'
import {
  DEFAULT_GESTURE_CONFIG,
  FrameRecorder,
  GestureEngine,
  PinchCalibrator,
  type GestureConfig,
  type GestureEvent,
  type GestureFrame,
  type InteractionState,
} from '@aether/gestures'
import { downloadJson } from '../lib/download'
import { drawHands } from '../lib/drawHands'
import { gestureBus } from '../lib/gestureBus'
import { gestureConfigFrom } from '../lib/gestureConfig'
import { monitorStore, settingsStore, useSettings } from '../lib/stores'

const log = createLogger('tracking')
const UI_UPDATE_MS = 200

/** Cumulative motion since the current interaction state began (debug aid). */
export interface GestureTotals {
  x: number
  y: number
  rotate: number
  zoom: number
  depth: number
}
const ZERO_TOTALS: GestureTotals = { x: 0, y: 0, rotate: 0, zoom: 0, depth: 0 }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function useHandTracking() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cameraRef = useRef<CameraManager | null>(null)
  const trackerRef = useRef<HandTracker | null>(null)
  const loopRef = useRef<{ stop: () => void } | null>(null)
  const startId = useRef(0)

  const gestureSettings = useSettings((s) => s.settings.gesture)
  const handEnabled = useSettings((s) => s.settings.input.hand)
  const deviceId = useSettings((s) => s.settings.camera.deviceId) ?? undefined

  const [engine] = useState(() => new GestureEngine(gestureConfigFrom(settingsStore.getState().settings.gesture)))
  const [recorder] = useState(() => new FrameRecorder())
  const [calibrator] = useState(() => new PinchCalibrator())
  const calibPhase = useRef<'open' | 'pinched' | null>(null)
  const pendingEvents = useRef<GestureEvent[]>([])

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle')
  const [trackerStatus, setTrackerStatus] = useState<TrackerStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [stats, setStats] = useState<TrackingStats>({ fps: 0, inferenceMs: 0, delegate: null })
  const [hands, setHands] = useState<TrackedHand[]>([])

  const [gesture, setGesture] = useState<GestureFrame | null>(null)
  const [events, setEvents] = useState<GestureEvent[]>([])
  const [totals, setTotals] = useState<GestureTotals>(ZERO_TOTALS)
  const [calibration, setCalibration] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)

  // Settings → engine / tracker. Engine config changes don't reset anything; smoothing restarts the filters.
  useEffect(() => {
    engine.setConfig(gestureConfigFrom(gestureSettings))
  }, [engine, gestureSettings])

  const smoothing = gestureSettings.smoothing
  useEffect(() => {
    trackerRef.current?.setSmoothing(SMOOTHING_PRESETS[smoothing])
  }, [smoothing])

  const config = useMemo<GestureConfig>(
    () => ({ ...DEFAULT_GESTURE_CONFIG, ...gestureConfigFrom(gestureSettings) }),
    [gestureSettings],
  )

  const runLoop = (video: HTMLVideoElement, tracker: HandTracker) => {
    let active = true
    let handle = 0
    let frames = 0
    let windowStart = performance.now()
    let lastUi = 0
    let fps = 0
    let lastState: InteractionState = 'idle'
    const runningTotals: GestureTotals = { ...ZERO_TOTALS }
    const useRvfc = typeof video.requestVideoFrameCallback === 'function'

    if (video.videoWidth > 0) {
      const aspect = video.videoWidth / video.videoHeight
      engine.setConfig({ aspect })
      gestureBus.aspect = aspect
    }
    const tick = () => {
      if (!active) return

      if (video.readyState >= 2 && video.videoWidth > 0) {
        const now = performance.now()
        try {
          const frame = tracker.detect(video, now)
          const g = engine.update(frame.hands, frame.timestamp)
          gestureBus.publish(g, frame.hands)

          if (recorder.isRecording) recorder.push(frame)

          const primaryHand = g.primary ? g.hands[g.primary] : undefined
          if (calibPhase.current && primaryHand) calibrator.add(calibPhase.current, primaryHand.pinchRatio)

          if (g.state !== lastState) {
            lastState = g.state
            Object.assign(runningTotals, ZERO_TOTALS)
          }
          runningTotals.x += g.motion.move.x
          runningTotals.y += g.motion.move.y
          runningTotals.rotate += g.motion.rotate
          runningTotals.zoom += g.motion.zoom
          runningTotals.depth += g.motion.depth
          if (g.events.length) pendingEvents.current.push(...g.events)

          const canvas = canvasRef.current
          const ctx = canvas?.getContext('2d')
          if (canvas && ctx) {
            if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth
            if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight
            if (settingsStore.getState().settings.ui.showSkeleton) {
              drawHands(ctx, frame.hands, canvas.width, canvas.height, { cursor: g.cursor, state: g.state })
            } else {
              ctx.clearRect(0, 0, canvas.width, canvas.height)
            }
          }

          frames++
          if (now - windowStart >= 1000) {
            fps = (frames * 1000) / (now - windowStart)
            frames = 0
            windowStart = now
          }
          if (now - lastUi >= UI_UPDATE_MS || g.events.length > 0) {
            lastUi = now
            setHands(frame.hands)
            setStats({ fps, inferenceMs: frame.inferenceMs, delegate: tracker.delegate })
            monitorStore
              .getState()
              .setTracking({ fps, inferenceMs: frame.inferenceMs, delegate: tracker.delegate, hands: frame.hands.length })
            setGesture(g)
            setTotals({ ...runningTotals })
            if (pendingEvents.current.length) {
              const flushed = pendingEvents.current.splice(0).reverse()
              setEvents((prev) => [...flushed, ...prev].slice(0, 10))
            }
          }
        } catch (err) {
          log.error('Tracking loop failed', err)
          setError(err instanceof Error ? err.message : String(err))
          setTrackerStatus('error')
          active = false
          return
        }
      }
      schedule()
    }

    const schedule = () => {
      handle = useRvfc ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
    }

    schedule()

    return {
      stop() {
        active = false
        if (useRvfc) video.cancelVideoFrameCallback(handle)
        else cancelAnimationFrame(handle)
      },
    }
  }

  const stop = useCallback(() => {
    startId.current++
    loopRef.current?.stop()
    loopRef.current = null
    cameraRef.current?.stop()
    trackerRef.current?.reset()
    // Emit end events (grab_end etc.) so the 3D scene doesn't keep a stuck grab.
    gestureBus.publish(engine.update([], performance.now()))
    engine.reset()
    calibPhase.current = null
    pendingEvents.current = []

    const canvas = canvasRef.current
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)

    setCameraStatus('idle')
    setTrackerStatus(trackerRef.current ? 'ready' : 'idle')
    setHands([])
    setGesture(null)
    setTotals(ZERO_TOTALS)
    setStats((s) => ({ ...s, fps: 0, inferenceMs: 0 }))
    monitorStore.getState().setTracking(EMPTY_TRACKING)
    monitorStore.getState().setCamera(null)
  }, [engine])

  const start = useCallback(
    async (requestedDeviceId?: string) => {
      const video = videoRef.current
      if (!video) return

      if (!settingsStore.getState().settings.input.hand) {
        setError('Hand input is turned off. Enable it in Settings → Input.')
        return
      }

      const id = ++startId.current
      loopRef.current?.stop()
      loopRef.current = null
      setError(null)
      setNotice(null)
      setCameraStatus('requesting')

      const camera = (cameraRef.current ??= new CameraManager())
      const wanted = requestedDeviceId ?? settingsStore.getState().settings.camera.deviceId ?? undefined

      const failCamera = (err: unknown) => {
        log.error('Camera start failed', err)
        setCameraStatus(err instanceof CameraError ? err.status : 'error')
        setError(err instanceof Error ? err.message : String(err))
      }

      try {
        await camera.start(video, wanted)
      } catch (err) {
        if (id !== startId.current) return
        if (err instanceof CameraError && err.status === 'not-found' && wanted) {
          // The saved camera is gone (unplugged or its id changed): fall back to the default one.
          log.warn('Saved camera not available; using the default camera')
          settingsStore.getState().update({ camera: { deviceId: null } })
          setNotice('The saved camera is not available, so the default camera is being used.')
          try {
            await camera.start(video, undefined)
          } catch (err2) {
            if (id === startId.current) failCamera(err2)
            return
          }
        } else {
          failCamera(err)
          return
        }
      }
      if (id !== startId.current) return

      setCameraStatus('active')
      monitorStore.getState().setCamera(camera.info())
      camera.listDevices().then(setDevices).catch((e) => log.warn('listDevices failed', e))

      const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0]
      track?.addEventListener('ended', () => {
        if (id !== startId.current) return
        log.warn('Camera track ended (device disconnected?)')
        stop()
        setError('The camera was disconnected. Reconnect it and press Start camera.')
        setCameraStatus('error')
      })

      try {
        if (!trackerRef.current) {
          setTrackerStatus('loading-model')
          const tracker = new HandTracker()
          tracker.setSmoothing(SMOOTHING_PRESETS[settingsStore.getState().settings.gesture.smoothing])
          await tracker.init()
          if (id !== startId.current) {
            tracker.dispose()
            return
          }
          trackerRef.current = tracker
        }
        setTrackerStatus('tracking')
        loopRef.current = runLoop(video, trackerRef.current)
      } catch (err) {
        if (id !== startId.current) return
        log.error('Tracker init failed', err)
        camera.stop()
        monitorStore.getState().setCamera(null)
        setCameraStatus('idle')
        setTrackerStatus('error')
        setError(`Hand tracking failed to start: ${err instanceof Error ? err.message : String(err)}`)
      }
    },
    // runLoop only uses stable refs, setters and module-level stores.
    [stop],
  )

  const startDefault = useCallback(() => start(), [start])

  const selectDevice = useCallback(
    (id: string) => {
      settingsStore.getState().update({ camera: { deviceId: id || null } })
      if (cameraStatus === 'active') void start(id || undefined)
    },
    [cameraStatus, start],
  )

  // Turning hand input off in Settings releases the camera.
  useEffect(() => {
    if (!handEnabled) stop()
  }, [handEnabled, stop])

  const updateConfig = useCallback((patch: Partial<GestureConfig>) => {
    const g: Partial<Settings['gesture']> = {}
    if (patch.sensitivity !== undefined) g.sensitivity = patch.sensitivity
    if (patch.dominantHand !== undefined) g.dominantHand = patch.dominantHand
    if (patch.pinchEnter !== undefined) g.pinchEnter = patch.pinchEnter
    if (patch.pinchExit !== undefined) g.pinchExit = patch.pinchExit
    if (patch.grabHoldMs !== undefined) g.grabHoldMs = patch.grabHoldMs
    settingsStore.getState().update({ gesture: g })
  }, [])

  const calibratePinch = useCallback(async () => {
    if (cameraStatus !== 'active' || trackerStatus !== 'tracking') {
      setCalibration('Start the camera first.')
      return
    }
    calibrator.reset()
    setCalibration('Hold your hand OPEN and still…')
    await wait(1000)
    calibPhase.current = 'open'
    await wait(2000)
    calibPhase.current = null

    setCalibration('Now PINCH thumb and index, and hold…')
    await wait(1000)
    calibPhase.current = 'pinched'
    await wait(2000)
    calibPhase.current = null

    const result = calibrator.result()
    if (!result) {
      setCalibration('Calibration failed: hand not tracked, or open and pinched looked too similar. Try again.')
      return
    }
    settingsStore.getState().update({ gesture: { pinchEnter: result.pinchEnter, pinchExit: result.pinchExit } })
    const saved = settingsStore.getState().settings.gesture
    setCalibration(`Calibrated and saved: enter ${saved.pinchEnter}, exit ${saved.pinchExit}`)
  }, [cameraStatus, trackerStatus, calibrator])

  const toggleRecording = useCallback(() => {
    if (recorder.isRecording) {
      const session = recorder.stop(engine.config.aspect)
      setRecording(false)
      if (session.frames.length > 0) {
        downloadJson(`aether-session-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, session)
      }
    } else {
      recorder.start()
      setRecording(true)
    }
  }, [recorder, engine])

  useEffect(
    () => () => {
      gestureBus.clear()
      startId.current++
      loopRef.current?.stop()
      cameraRef.current?.stop()
      trackerRef.current?.dispose()
      trackerRef.current = null
    },
    [],
  )

  return {
    videoRef,
    canvasRef,
    cameraStatus,
    trackerStatus,
    error,
    notice,
    devices,
    deviceId,
    stats,
    hands,
    start: startDefault,
    stop,
    selectDevice,
    gesture,
    events,
    totals,
    config,
    updateConfig,
    calibration,
    calibratePinch,
    recording,
    toggleRecording,
  }
}