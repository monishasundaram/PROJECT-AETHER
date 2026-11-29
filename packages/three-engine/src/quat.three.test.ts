import { Euler, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { quatFromAxisAngle, quatFromEulerXYZ, quatMultiply, rotateVec } from '@aether/engineering'

describe('engineering quaternions agree with three.js', () => {
  const eulers: Array<[number, number, number]> = [
    [0, 0, Math.PI / 2],
    [0.3, -1.1, 0.7],
    [Math.PI / 2, 0.2, -2.4],
    [0, Math.PI / 2, 0],
  ]

  it.each(eulers)('Euler XYZ #%#', (x, y, z) => {
    const t = new Quaternion().setFromEuler(new Euler(x, y, z, 'XYZ'))
    const q = quatFromEulerXYZ([x, y, z])
    const sign = Math.sign(q[0] * t.x + q[1] * t.y + q[2] * t.z + q[3] * t.w) || 1 // q and -q are the same rotation
    expect(q[0]).toBeCloseTo(sign * t.x, 6)
    expect(q[1]).toBeCloseTo(sign * t.y, 6)
    expect(q[2]).toBeCloseTo(sign * t.z, 6)
    expect(q[3]).toBeCloseTo(sign * t.w, 6)
  })

  it('multiply and rotateVec match applyQuaternion', () => {
    const a = quatFromAxisAngle([0.2, 1, -0.4], 0.9)
    const b = quatFromAxisAngle([1, 0.1, 0.3], -1.4)
    const ta = new Quaternion(a[0], a[1], a[2], a[3])
    const tb = new Quaternion(b[0], b[1], b[2], b[3])

    const ours = rotateVec(quatMultiply(a, b), [0.7, -0.2, 1.3])
    const theirs = new Vector3(0.7, -0.2, 1.3).applyQuaternion(ta.clone().multiply(tb))
    expect(ours[0]).toBeCloseTo(theirs.x, 6)
    expect(ours[1]).toBeCloseTo(theirs.y, 6)
    expect(ours[2]).toBeCloseTo(theirs.z, 6)
  })
})