import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { matrix, quatFromEulerXYZ } from '@aether/engineering'

const close = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))

describe('glTF matrix maths agrees with Three.js', () => {
  const t: [number, number, number] = [1, -2, 3]
  const e: [number, number, number] = [0.3, -0.4, 0.5]
  const s: [number, number, number] = [2, 3, 4]
  const q = new Quaternion().setFromEuler(new Euler(e[0], e[1], e[2], 'XYZ'))
  const reference = new Matrix4().compose(new Vector3(...t), q, new Vector3(...s))

  it('compose produces the same matrix', () => {
    close(matrix.compose(t, quatFromEulerXYZ(e), s), reference.elements)
  })

  it('multiply produces the same product', () => {
    const other = new Matrix4().compose(new Vector3(5, 0, 1), new Quaternion().setFromEuler(new Euler(0.1, 0.2, 0.3, 'XYZ')), new Vector3(1, 2, 1))
    const ours = matrix.multiply(reference.elements, other.elements)
    close(ours, reference.clone().multiply(other).elements)
  })

  it('decompose and euler extraction match, including for mirrored scale', () => {
    for (const scale of [s, [-2, 3, 4] as [number, number, number]]) {
      const m = new Matrix4().compose(new Vector3(...t), q, new Vector3(...scale))
      const p = new Vector3()
      const rotation = new Quaternion()
      const sc = new Vector3()
      m.decompose(p, rotation, sc)

      const ours = matrix.decompose(m.elements)
      close(ours.translation, p.toArray())
      close(ours.scale, sc.toArray())
      close(matrix.eulerXYZFromRotation(ours.rotation), new Euler().setFromQuaternion(rotation, 'XYZ').toArray() as number[])
    }
  })
})