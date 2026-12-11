import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Quaternion, Vector3 } from 'three'
import { InteractionController, type RotationMode } from './InteractionController'
import type { GestureBus } from './gestureBus'
import { DEFAULT_HAND_PLACEMENT } from './handMapping'
import { OrientationFilter, computeHandFrame } from './handOrientation'
import { mapCursor, toNdc } from './math'
import { pickObject, pickPart, pickSurface } from './picking'
import { assemblyApi, inspectionApi, sceneApi } from './sceneStore'

export const CAMERA_TARGET = new Vector3(0, 1, 0)

/** How often the surface under the cursor is looked up (seconds). Hovering is checked more often elsewhere. */
const REACH_INTERVAL = 0.05

interface Props {
  bus: GestureBus
  /** Work out what the hand points at, so the 3D hand can rest on it. Costs one ray test about 20 times a second. */
  reach?: boolean
  /** 'full': a held object turns with your wrist in every direction. 'roll': only like a steering wheel. */
  rotation?: RotationMode
  /** An object let go in a fast turn keeps spinning until friction stops it. */
  flickSpin?: boolean
}

/** Drains queued gesture frames each render frame and applies them to the scene. */
export function GestureDriver({ bus, reach = true, rotation = 'full', flickSpin = true }: Props) {
  const controller = useMemo(() => new InteractionController(sceneApi, inspectionApi, assemblyApi), [])
  const orientation = useMemo(() => ({ filter: new OrientationFilter(), raw: new Quaternion(), smooth: new Quaternion() }), [])
  const lastRay = useRef(-1)

  useEffect(() => {
    controller.rotationMode = rotation
    controller.flickSpin = flickSpin
    if (!flickSpin) controller.stopSpin()
  }, [controller, rotation, flickSpin])

  useFrame(({ camera, scene, clock }, delta) => {
    // The hand's orientation, smoothed. Only needed while turning by wrist.
    let handFrame: Quaternion | null = null
    if (rotation === 'full') {
      const id = bus.latest?.primary
      const hand = id ? bus.latestHands.find((h) => h.id === id && !h.stale) : undefined
      if (hand && computeHandFrame(hand, DEFAULT_HAND_PLACEMENT.depthSign, orientation.raw)) {
        handFrame = orientation.filter.update(orientation.raw, clock.elapsedTime * 1000, orientation.smooth)
      } else {
        orientation.filter.reset()
      }
    }

    const frames = bus.drain()
    if (frames.length > 0) {
      const ctx = {
        camera,
        target: CAMERA_TARGET,
        handFrame,
        pick: (ndc: { x: number; y: number }) => pickObject(camera, scene, ndc),
        pickPart: (ndc: { x: number; y: number }) => pickPart(camera, scene, ndc),
      }
      for (const frame of frames) controller.process(frame, ctx)
    }
    controller.tick(delta)

    if (!reach) {
      bus.reach = null
      return
    }
    const latest = bus.latest
    const cursor = latest?.cursor
    if (!latest || !cursor || bus.latestHands.length === 0 || latest.state === 'two_hand') {
      bus.reach = null
      return
    }

    const held = controller.grabDistance()
    if (held !== null) {
      bus.reach = { distance: held, grabbing: true, surface: null }
      return
    }

    const now = clock.elapsedTime
    const wasHolding = bus.reach?.grabbing ?? false
    if (!wasHolding && now - lastRay.current < REACH_INTERVAL) return
    lastRay.current = now

    const hit = pickSurface(camera, scene, toNdc(mapCursor(cursor)))
    bus.reach = hit
      ? {
          distance: hit.distance,
          grabbing: false,
          surface: { point: [hit.point.x, hit.point.y, hit.point.z], normal: [hit.normal.x, hit.normal.y, hit.normal.z] },
        }
      : null
  })

  return null
}