import { Matrix4, Quaternion, Vector3 } from 'three'
import { LM, type TrackedHand } from '@aether/shared'

/** How quickly the hand's orientation catches up with the camera's measurements (milliseconds). */
export const ORIENTATION_TAU_MS = 70

const wrist = new Vector3()
const indexMcp = new Vector3()
const middleMcp = new Vector3()
const pinkyMcp = new Vector3()
const ax = new Vector3()
const ay = new Vector3()
const az = new Vector3()
const basis = new Matrix4()
const axis = new Vector3()
const inverse = new Quaternion()

/** A world landmark as the scene shows it: mirrored like the preview, y up, z toward the viewer, in the camera's own frame. */
function displayed(l: { x: number; y: number; z: number }, depthSign: 1 | -1, out: Vector3): Vector3 {
  return out.set(-l.x, -l.y, -l.z * depthSign)
}

/**
 * The hand's orientation in camera space, from three palm landmarks: wrist, knuckles and pinky knuckle.
 * "Up" runs wrist to middle knuckle, "across" runs index knuckle to pinky knuckle. Returns false for degenerate or invalid data.
 */
export function computeHandFrame(hand: TrackedHand, depthSign: 1 | -1, out: Quaternion): boolean {
  const w = hand.worldLandmarks
  if (w.length < 21) return false
  displayed(w[LM.WRIST], depthSign, wrist)
  displayed(w[LM.INDEX_MCP], depthSign, indexMcp)
  displayed(w[LM.MIDDLE_MCP], depthSign, middleMcp)
  displayed(w[LM.PINKY_MCP], depthSign, pinkyMcp)

  ay.copy(middleMcp).sub(wrist)
  ax.copy(pinkyMcp).sub(indexMcp)
  if (ay.lengthSq() < 1e-10) return false
  ay.normalize()
  ax.addScaledVector(ay, -ax.dot(ay)) // make "across" perpendicular to "up"
  if (ax.lengthSq() < 1e-10) return false
  ax.normalize()
  az.crossVectors(ax, ay)
  basis.makeBasis(ax, ay, az)
  out.setFromRotationMatrix(basis)
  return Number.isFinite(out.x + out.y + out.z + out.w)
}

/** The rotation that takes `start` to `now` (both in the same space): now × start⁻¹. */
export function relativeRotation(start: Quaternion, now: Quaternion, out: Quaternion): Quaternion {
  return out.copy(start).invert().premultiply(now)
}

/**
 * Ignores turns smaller than the dead zone, and removes the dead zone from larger ones so there is no jump
 * when a turn crosses it. `gain` scales what is left.
 */
export function applyDeadzone(q: Quaternion, deadzoneRad: number, gain: number, out: Quaternion): Quaternion {
  let { x, y, z, w } = q
  if (w < 0) {
    x = -x
    y = -y
    z = -z
    w = -w // the same rotation, the short way round
  }
  const s = Math.sqrt(x * x + y * y + z * z)
  if (s < 1e-9) return out.identity()
  const angle = 2 * Math.atan2(s, w)
  const turned = angle - deadzoneRad
  if (!(turned > 0)) return out.identity()
  return out.setFromAxisAngle(axis.set(x / s, y / s, z / s), turned * gain)
}

/** Re-expresses a rotation made in camera space as the same turn in world space: C · q · C⁻¹. */
export function toWorldRotation(inCamera: Quaternion, cameraQuaternion: Quaternion, out: Quaternion): Quaternion {
  out.copy(cameraQuaternion).multiply(inCamera)
  return out.multiply(inverse.copy(cameraQuaternion).invert())
}

/** Smooths an orientation over time. The response does not depend on the frame rate. */
export class OrientationFilter {
  private readonly state = new Quaternion()
  private ready = false
  private lastT = 0

  constructor(
    private readonly tauMs = ORIENTATION_TAU_MS,
    /** A longer silence than this (tracking was lost) starts over instead of gliding from an old pose. */
    private readonly gapMs = 250,
  ) {}

  update(raw: Quaternion, tMs: number, out: Quaternion): Quaternion {
    const dt = tMs - this.lastT
    if (!this.ready || dt < 0 || dt > this.gapMs) {
      this.state.copy(raw)
      this.ready = true
    } else if (dt > 0) {
      this.state.slerp(raw, 1 - Math.exp(-dt / this.tauMs))
    }
    this.lastT = tMs
    return out.copy(this.state)
  }

  reset(): void {
    this.ready = false
  }
}