import { Quaternion, Vector3, type Camera } from 'three'
import { LM, type Landmark, type TrackedHand } from '@aether/shared'
import { clamp, mapCursor, toNdc } from './math'

export interface HandPlacementConfig {
  /** Width / height of the camera image. */
  aspect: number
  /** Scene units per metre of real hand size. */
  handScale: number
  /** Palm length (wrist to middle knuckle, in frame heights) that maps to `refDistance`. */
  refPalm: number
  /** Distance from the camera, in scene units, of a hand whose palm length is `refPalm`. */
  refDistance: number
  minDistance: number
  maxDistance: number
  /**
   * Which way fingers extend in depth. If tilting your fingertips toward the camera makes the 3D hand tilt
   * away from you, change this to -1.
   */
  depthSign: 1 | -1
}

/** Tuning values. A palm about 0.2 frame-heights long is a hand roughly 55 cm from a laptop camera. */
export const DEFAULT_HAND_PLACEMENT: HandPlacementConfig = {
  aspect: 4 / 3,
  handScale: 14,
  refPalm: 0.2,
  refDistance: 9,
  minDistance: 3.5,
  maxDistance: 16,
  depthSign: 1,
}

export interface HandPose {
  /** 21 joint positions in world space. */
  joints: Vector3[]
  /** The knuckle point the cursor ring is also built from. It lies on the cursor's ray. */
  anchor: Vector3
  /** Distance from the camera along its forward axis, in scene units. */
  distance: number
}

export const createHandPose = (): HandPose => ({
  joints: Array.from({ length: 21 }, () => new Vector3()),
  anchor: new Vector3(),
  distance: 0,
})

/** Wrist to middle knuckle, in frame heights (x is scaled by the image aspect so it is comparable to y). */
export function palmLength(lm: readonly Landmark[], aspect: number): number {
  const a = lm[LM.WRIST]
  const b = lm[LM.MIDDLE_MCP]
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y)
}

/** A bigger-looking hand is closer to the camera. Maps apparent hand size to a distance in the scene. */
export function handDistance(palm: number, cfg: HandPlacementConfig): number {
  if (!(palm > 1e-4)) return cfg.maxDistance
  return clamp(cfg.refDistance * (cfg.refPalm / palm), cfg.minDistance, cfg.maxDistance)
}

/** 0 (open) to 1 (fully pinched) from the thumb-index gap, relative to palm length. */
export function pinchStrength(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0
  return clamp((0.6 - ratio) / 0.4, 0, 1)
}

const camPos = new Vector3()
const forward = new Vector3()
const dir = new Vector3()
const local = new Vector3()
const camQuat = new Quaternion()

/** The point on the ray through (ndcX, ndcY) that is `distance` in front of the camera, measured along its forward axis. */
function pointAtDepth(camera: Camera, ndcX: number, ndcY: number, distance: number, out: Vector3): boolean {
  camera.updateMatrixWorld()
  camera.getWorldPosition(camPos)
  camera.getWorldDirection(forward)
  dir.set(ndcX, ndcY, 0.5).unproject(camera).sub(camPos).normalize()
  const denominator = dir.dot(forward)
  if (denominator < 1e-6) return false
  out.copy(camPos).addScaledVector(dir, distance / denominator)
  return true
}

/**
 * Places a tracked hand in the scene. The hand's SHAPE comes from MediaPipe's metric world landmarks,
 * its POSITION from where it appears in the camera image (the same point the cursor uses), and its depth from its apparent size,
 * unless `distanceOverride` is given (the hand is then drawn at that distance instead, at the same screen position and apparent size).
 * Returns false when the hand has incomplete or invalid data. Reuses `out`, so it allocates nothing per frame.
 */
export function placeHand(
  hand: TrackedHand,
  camera: Camera,
  cfg: HandPlacementConfig,
  out: HandPose,
  distanceOverride?: number,
): boolean {
  const lm = hand.landmarks
  const w = hand.worldLandmarks
  if (lm.length < 21 || w.length < 21) return false

  const sizeDistance = handDistance(palmLength(lm, cfg.aspect), cfg)
  const distance =
    distanceOverride !== undefined && Number.isFinite(distanceOverride) && distanceOverride > 0 ? distanceOverride : sizeDistance
  // A hand put twice as far away is drawn twice as big, so it looks the same size on screen at any depth.
  const sizeScale = distance / sizeDistance

  const knuckleX = (lm[LM.INDEX_MCP].x + lm[LM.MIDDLE_MCP].x) / 2
  const knuckleY = (lm[LM.INDEX_MCP].y + lm[LM.MIDDLE_MCP].y) / 2
  const ndc = toNdc(mapCursor({ x: 1 - knuckleX, y: knuckleY })) // x is mirrored, like the preview
  if (!pointAtDepth(camera, ndc.x, ndc.y, distance, out.anchor)) return false

  const ox = (w[LM.INDEX_MCP].x + w[LM.MIDDLE_MCP].x) / 2
  const oy = (w[LM.INDEX_MCP].y + w[LM.MIDDLE_MCP].y) / 2
  const oz = (w[LM.INDEX_MCP].z + w[LM.MIDDLE_MCP].z) / 2

  camera.getWorldQuaternion(camQuat)
  let finite = Number.isFinite(out.anchor.x + out.anchor.y + out.anchor.z)
  for (let i = 0; i < 21; i++) {
    // World landmarks use image axes (x right, y down, z away from the camera). The scene is mirrored, y-up and z-toward-viewer.
    local
      .set(-(w[i].x - ox), -(w[i].y - oy), -(w[i].z - oz) * cfg.depthSign)
      .multiplyScalar(cfg.handScale * sizeScale)
      .applyQuaternion(camQuat)
    const joint = out.joints[i]
    joint.copy(out.anchor).add(local)
    if (!Number.isFinite(joint.x + joint.y + joint.z)) finite = false
  }
  out.distance = distance
  return finite
}

/**
 * Joint dots are sized as a fraction of their distance from the camera, so they look the same size on screen
 * at any depth: about 3.5 px (fingertips 5 px) radius on an 800 px tall view with a 50 degree lens.
 */
export const JOINT_RADIUS = 0.004
export const TIP_RADIUS = 0.006
const GLOW_RADIUS_MIN = 0.008
const GLOW_RADIUS_MAX = 0.022

export function jointRadius(distance: number, fingertip: boolean): number {
  return (fingertip ? TIP_RADIUS : JOINT_RADIUS) * distance
}

/** The pinch light grows from a small bead to a larger one as thumb and index close. */
export function glowRadius(distance: number, strength: number): number {
  return (GLOW_RADIUS_MIN + (GLOW_RADIUS_MAX - GLOW_RADIUS_MIN) * clamp(strength, 0, 1)) * distance
}