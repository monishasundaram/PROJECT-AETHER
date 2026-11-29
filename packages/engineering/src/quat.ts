import type { Vec3 } from './schema'

/** Unit quaternion [x, y, z, w]. Treated as immutable. */
export type Quat = [number, number, number, number]

export const identityQuat = (): Quat => [0, 0, 0, 1]

export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const len = Math.hypot(axis[0], axis[1], axis[2])
  if (len < 1e-12) return identityQuat()
  const s = Math.sin(angle / 2) / len
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

/** Euler angles in three.js 'XYZ' order → quaternion (same formula three.js uses). */
export function quatFromEulerXYZ(e: Vec3): Quat {
  const c1 = Math.cos(e[0] / 2)
  const c2 = Math.cos(e[1] / 2)
  const c3 = Math.cos(e[2] / 2)
  const s1 = Math.sin(e[0] / 2)
  const s2 = Math.sin(e[1] / 2)
  const s3 = Math.sin(e[2] / 2)
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ]
}

/** Hamilton product a·b: applies b first, then a. */
export function quatMultiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a
  const [bx, by, bz, bw] = b
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

export function quatNormalize(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3])
  return l < 1e-12 ? identityQuat() : [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}

/** Rotation angle in radians, 0..π. */
export function quatAngle(q: Quat): number {
  const n = quatNormalize(q)
  return 2 * Math.acos(Math.min(1, Math.abs(n[3])))
}

export function rotateVec(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q
  const tx = 2 * (qy * v[2] - qz * v[1])
  const ty = 2 * (qz * v[0] - qx * v[2])
  const tz = 2 * (qx * v[1] - qy * v[0])
  return [
    v[0] + qw * tx + (qy * tz - qz * ty),
    v[1] + qw * ty + (qz * tx - qx * tz),
    v[2] + qw * tz + (qx * ty - qy * tx),
  ]
}