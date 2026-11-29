import { describe, expect, it } from 'vitest'
import { identityQuat, quatAngle, quatFromAxisAngle, quatFromEulerXYZ, quatMultiply, quatNormalize, rotateVec } from './quat'
import type { Vec3 } from './schema'

const close = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))

describe('quaternions', () => {
  it('identity leaves vectors unchanged', () => {
    close(rotateVec(identityQuat(), [1, 2, 3]), [1, 2, 3])
  })

  it('90° about Z turns X into Y', () => {
    close(rotateVec(quatFromAxisAngle([0, 0, 1], Math.PI / 2), [1, 0, 0]), [0, 1, 0])
  })

  it('multiply applies the right operand first', () => {
    const a = quatFromAxisAngle([0, 0, 1], Math.PI / 2)
    const b = quatFromAxisAngle([1, 0, 0], Math.PI / 2)
    const v: Vec3 = [0, 1, 0]
    close(rotateVec(quatMultiply(a, b), v), rotateVec(a, rotateVec(b, v)))
  })

  it('reports rotation angle regardless of sign', () => {
    const q = quatFromAxisAngle([0, 1, 0], 1.2)
    expect(quatAngle(q)).toBeCloseTo(1.2, 6)
    expect(quatAngle([-q[0], -q[1], -q[2], -q[3]])).toBeCloseTo(1.2, 6)
    expect(quatAngle(identityQuat())).toBeCloseTo(0, 9)
  })

  it('Euler XYZ matches the equivalent axis-angle for a single axis', () => {
    close(quatFromEulerXYZ([0, 0, Math.PI / 2]), quatFromAxisAngle([0, 0, 1], Math.PI / 2))
  })

  it('normalizes', () => {
    close(quatNormalize([0, 0, 0, 2]), [0, 0, 0, 1])
  })
})