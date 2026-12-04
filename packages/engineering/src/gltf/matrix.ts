import type { Quat } from '../quat'
import type { Vec3 } from '../schema'

/** A 4x4 matrix as 16 numbers in column-major order: the layout glTF and Three.js both use. */
export type Mat4 = readonly number[]

export const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** a × b: applies b first, then a. */
export function multiply(a: Mat4, b: Mat4): number[] {
  const out = new Array<number>(16).fill(0)
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k]
      out[c * 4 + r] = sum
    }
  }
  return out
}

/** translation × rotation × scale (the same order Three.js and glTF use). */
export function compose(t: Vec3, q: Quat, s: Vec3): number[] {
  const [x, y, z, w] = q
  const x2 = x + x
  const y2 = y + y
  const z2 = z + z
  const xx = x * x2
  const xy = x * y2
  const xz = x * z2
  const yy = y * y2
  const yz = y * z2
  const zz = z * z2
  const wx = w * x2
  const wy = w * y2
  const wz = w * z2
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ]
}

/** Applies a matrix to a point. Affine only: the bottom row is assumed to be 0 0 0 1. */
export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ]
}

export interface Decomposed {
  translation: Vec3
  /** Rotation as 9 numbers (3x3, column-major), with scale removed. */
  rotation: number[]
  /** A negative x means the matrix mirrors the model. */
  scale: Vec3
}

function determinant3(m: Mat4): number {
  const cx = m[5] * m[10] - m[6] * m[9]
  const cy = m[6] * m[8] - m[4] * m[10]
  const cz = m[4] * m[9] - m[5] * m[8]
  return m[0] * cx + m[1] * cy + m[2] * cz
}

/** Splits a matrix into translation, rotation and scale. Shear is ignored. */
export function decompose(m: Mat4): Decomposed {
  let sx = Math.hypot(m[0], m[1], m[2])
  const sy = Math.hypot(m[4], m[5], m[6])
  const sz = Math.hypot(m[8], m[9], m[10])
  if (determinant3(m) < 0) sx = -sx
  const ix = sx !== 0 ? 1 / sx : 0
  const iy = sy !== 0 ? 1 / sy : 0
  const iz = sz !== 0 ? 1 / sz : 0
  return {
    translation: [m[12], m[13], m[14]],
    rotation: [m[0] * ix, m[1] * ix, m[2] * ix, m[4] * iy, m[5] * iy, m[6] * iy, m[8] * iz, m[9] * iz, m[10] * iz],
    scale: [sx, sy, sz],
  }
}

/** Euler angles (XYZ order, radians) from a 3x3 rotation: the same convention as Three.js. */
export function eulerXYZFromRotation(r: readonly number[]): Vec3 {
  const m11 = r[0]
  const m22 = r[4]
  const m32 = r[5]
  const m12 = r[3]
  const m13 = r[6]
  const m23 = r[7]
  const m33 = r[8]
  const y = Math.asin(Math.min(1, Math.max(-1, m13)))
  if (Math.abs(m13) < 0.9999999) return [Math.atan2(-m23, m33), y, Math.atan2(-m12, m11)]
  return [Math.atan2(m32, m22), y, 0]
}