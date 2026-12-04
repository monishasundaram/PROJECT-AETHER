import { describe, expect, it } from 'vitest'
import { identityQuat, quatFromAxisAngle, quatFromEulerXYZ } from '../quat'
import { IDENTITY, compose, decompose, eulerXYZFromRotation, multiply, transformPoint } from './matrix'

const close = (a: readonly number[], b: readonly number[], digits = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits))

describe('matrix helpers', () => {
  it('identity leaves points alone', () => {
    close(transformPoint(IDENTITY, [1, 2, 3]), [1, 2, 3])
  })

  it('compose applies scale, then rotation, then translation', () => {
    const m = compose([10, 0, 0], quatFromAxisAngle([0, 0, 1], Math.PI / 2), [2, 2, 2])
    close(transformPoint(m, [1, 0, 0]), [10, 2, 0])
  })

  it('multiply applies the right-hand matrix first', () => {
    const t = compose([1, 0, 0], identityQuat(), [1, 1, 1])
    const s = compose([0, 0, 0], identityQuat(), [2, 2, 2])
    close(transformPoint(multiply(t, s), [1, 1, 1]), [3, 2, 2])
    close(transformPoint(multiply(s, t), [1, 1, 1]), [4, 2, 2])
  })

  it('decompose recovers what compose put in', () => {
    const euler: [number, number, number] = [0.3, -0.4, 0.5]
    const m = compose([1, -2, 3], quatFromEulerXYZ(euler), [2, 3, 4])
    const d = decompose(m)
    close(d.translation, [1, -2, 3])
    close(d.scale, [2, 3, 4])
    close(eulerXYZFromRotation(d.rotation), euler)
  })

  it('keeps a mirrored scale as a negative sign and still recovers the rotation', () => {
    const euler: [number, number, number] = [0.2, 0.1, -0.7]
    const d = decompose(compose([0, 0, 0], quatFromEulerXYZ(euler), [-1.5, 2, 2]))
    close(d.scale, [-1.5, 2, 2])
    close(eulerXYZFromRotation(d.rotation), euler)
  })

  it('stays finite at the gimbal-lock pole and for zero scale', () => {
    const pole = decompose(compose([0, 0, 0], quatFromEulerXYZ([0.2, Math.PI / 2, 0]), [1, 1, 1]))
    const e = eulerXYZFromRotation(pole.rotation)
    expect(e.every(Number.isFinite)).toBe(true)
    expect(e[1]).toBeCloseTo(Math.PI / 2, 5)

    const flat = decompose(compose([0, 0, 0], identityQuat(), [0, 1, 1]))
    expect(flat.rotation.every(Number.isFinite)).toBe(true)
    expect(flat.scale[0]).toBe(0)
  })
})