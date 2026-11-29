import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { beginGrab, clampPartPosition, dragPartPosition, modelAxis, modelToWorld, worldToModel, type ObjectTransform } from './math'
import { Vector3 } from 'three'

const camera = () => {
  const c = new PerspectiveCamera(50, 1.5, 0.1, 100)
  c.position.set(0, 0, 8)
  c.lookAt(0, 0, 0)
  c.updateMatrixWorld()
  return c
}

const close = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6))

describe('model ↔ world', () => {
  const t: ObjectTransform = {
    position: [2, 0.8, -1],
    quaternion: [0, Math.SQRT1_2, 0, Math.SQRT1_2], // 90° about Y
    scale: 2,
  }

  it('round-trips a point', () => {
    const p: [number, number, number] = [0.3, -0.7, 1.1]
    close(worldToModel(t, modelToWorld(t, p)), p)
  })

  it('applies scale, rotation, then translation', () => {
    close(modelToWorld(t, [1, 0, 0]), [2, 0.8, -3]) // x → -z after a 90° Y turn, scaled by 2
  })

  it('maps a world direction into model axes', () => {
    close(modelAxis(t, new Vector3(0, 0, -1)), [1, 0, 0])
  })
})

describe('part dragging', () => {
  const identity: ObjectTransform = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: 1 }

  it('keeps the part under the cursor and moves it with the cursor', () => {
    const cam = camera()
    const session = beginGrab(cam, { x: 0, y: 0 }, [0, 1, 0], 'p')!
    close(dragPartPosition(cam, { x: 0, y: 0 }, session, identity)!, [0, 1, 0])
    const moved = dragPartPosition(cam, { x: 0.5, y: 0 }, session, identity)!
    expect(moved[0]).toBeGreaterThan(1)
    expect(moved[1]).toBeCloseTo(1, 6)
  })

  it('never lets a part sink below the floor', () => {
    const cam = camera()
    const session = beginGrab(cam, { x: 0, y: 0 }, [0, 1, 0], 'p')!
    const low = dragPartPosition(cam, { x: 0, y: -0.9 }, session, identity)!
    expect(low[1]).toBeGreaterThanOrEqual(0.1 - 1e-9)
  })

  it('clamps to the workspace', () => {
    expect(clampPartPosition([99, -99, -99])).toEqual([9, -4, -9])
  })
})