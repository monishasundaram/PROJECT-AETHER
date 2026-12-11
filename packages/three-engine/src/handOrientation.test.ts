import { Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { LM, type Landmark, type TrackedHand } from '@aether/shared'
import { OrientationFilter, applyDeadzone, computeHandFrame, relativeRotation, toWorldRotation } from './handOrientation'

type P = [number, number, number]

// Landmark positions as the scene shows them (camera space: x right, y up, z toward the viewer).
const RIGHT: Record<number, P> = {
  [LM.WRIST]: [0, -0.05, 0],
  [LM.INDEX_MCP]: [-0.02, 0.03, 0],
  [LM.MIDDLE_MCP]: [0, 0.04, 0],
  [LM.PINKY_MCP]: [0.03, 0.02, 0],
}
const LEFT: Record<number, P> = { ...RIGHT, [LM.INDEX_MCP]: [0.02, 0.03, 0], [LM.PINKY_MCP]: [-0.03, 0.02, 0] }

const rot = (axis: P, angle: number) => new Quaternion().setFromAxisAngle(new Vector3(...axis).normalize(), angle)
const sameTurn = (a: Quaternion, b: Quaternion) => expect(Math.abs(a.dot(b))).toBeCloseTo(1, 6)

/** A tracked hand whose world landmarks are the inverse of the display mapping, so it appears exactly at `points` rotated by `by`. */
function handAt(points: Record<number, P>, depthSign: 1 | -1, by = new Quaternion()): TrackedHand {
  const world: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
  for (const [i, p] of Object.entries(points)) {
    const c = new Vector3(...p).applyQuaternion(by)
    world[Number(i)] = { x: -c.x, y: -c.y, z: -c.z * depthSign }
  }
  return { id: 'Right', landmarks: [], worldLandmarks: world, confidence: 1, stale: false }
}

function frameOf(hand: TrackedHand, depthSign: 1 | -1): Quaternion {
  const q = new Quaternion()
  expect(computeHandFrame(hand, depthSign, q)).toBe(true)
  return q
}

const AXES: Array<[string, P, number]> = [
  ['x', [1, 0, 0], 0.6],
  ['y', [0, 1, 0], -0.5],
  ['z', [0, 0, 1], 1.0],
  ['a diagonal', [1, 2, -1], 0.9],
]

describe('computeHandFrame', () => {
  it.each([1, -1] as const)('gives the reference hand the identity orientation (depthSign %i)', (depthSign) => {
    sameTurn(frameOf(handAt(RIGHT, depthSign), depthSign), new Quaternion())
  })

  for (const depthSign of [1, -1] as const) {
    for (const [side, points] of [['right', RIGHT], ['left', LEFT]] as const) {
      it.each(AXES)(`follows the displayed hand turning about %s (${side} hand, depthSign ${depthSign})`, (_name, axis, angle) => {
        const r = rot(axis, angle)
        const start = frameOf(handAt(points, depthSign), depthSign)
        const now = frameOf(handAt(points, depthSign, r), depthSign)
        sameTurn(relativeRotation(start, now, new Quaternion()), r)
      })
    }
  }

  it('refuses hands without usable data', () => {
    const q = new Quaternion()
    expect(computeHandFrame({ ...handAt(RIGHT, 1), worldLandmarks: [] }, 1, q)).toBe(false)
    expect(computeHandFrame(handAt({}, 1), 1, q)).toBe(false) // every joint at the same point
    const flat = { [LM.WRIST]: [0, 0, 0], [LM.MIDDLE_MCP]: [0, 0.05, 0], [LM.INDEX_MCP]: [0, 0.03, 0], [LM.PINKY_MCP]: [0, 0.01, 0] } as Record<number, P>
    expect(computeHandFrame(handAt(flat, 1), 1, q)).toBe(false) // palm width collapsed onto its length
    const bad = handAt(RIGHT, 1)
    bad.worldLandmarks[LM.WRIST] = { x: Number.NaN, y: 0, z: 0 }
    expect(computeHandFrame(bad, 1, q)).toBe(false)
  })
})

describe('relativeRotation', () => {
  it('is now × start⁻¹ and leaves its inputs alone', () => {
    const start = rot([0, 1, 0], 0.3)
    const now = rot([0, 1, 0], 0.8)
    const before = [start.clone(), now.clone()]
    sameTurn(relativeRotation(start, now, new Quaternion()), rot([0, 1, 0], 0.5))
    expect(start.equals(before[0])).toBe(true)
    expect(now.equals(before[1])).toBe(true)
  })
})

describe('applyDeadzone', () => {
  const DZ = 0.14
  const angleOf = (q: Quaternion) => 2 * Math.atan2(Math.hypot(q.x, q.y, q.z), Math.abs(q.w))

  it('ignores small turns', () => {
    expect(angleOf(applyDeadzone(rot([0, 0, 1], 0.1), DZ, 1, new Quaternion()))).toBeCloseTo(0, 9)
    expect(angleOf(applyDeadzone(new Quaternion(), DZ, 1, new Quaternion()))).toBeCloseTo(0, 9)
  })

  it('removes the dead zone from larger turns, so there is no jump', () => {
    expect(angleOf(applyDeadzone(rot([0, 0, 1], DZ + 0.001), DZ, 1, new Quaternion()))).toBeCloseTo(0.001, 6)
    expect(angleOf(applyDeadzone(rot([1, 0, 0], 0.5), DZ, 1, new Quaternion()))).toBeCloseTo(0.5 - DZ, 6)
  })

  it('keeps the axis and direction, and applies the gain', () => {
    const q = applyDeadzone(rot([0, -1, 0], 0.5), DZ, 2, new Quaternion())
    expect(angleOf(q)).toBeCloseTo((0.5 - DZ) * 2, 6)
    expect(q.y).toBeLessThan(0)
    expect(Math.abs(q.x) + Math.abs(q.z)).toBeCloseTo(0, 9)
  })

  it('treats q and -q as the same turn', () => {
    const q = rot([0, 0, 1], 0.5)
    const negated = new Quaternion(-q.x, -q.y, -q.z, -q.w)
    const a = applyDeadzone(q, DZ, 1, new Quaternion())
    const b = applyDeadzone(negated, DZ, 1, new Quaternion())
    expect(Math.abs(a.dot(b))).toBeCloseTo(1, 9)
  })
})

describe('toWorldRotation', () => {
  it('leaves a turn alone when the camera is not rotated', () => {
    const dq = rot([0, 0, 1], 0.4)
    sameTurn(toWorldRotation(dq, new Quaternion(), new Quaternion()), dq)
  })

  it('turns about the camera\'s own axes: a roll becomes a turn about the viewing direction', () => {
    const camera = rot([0, 1, 0], Math.PI / 2) // looking along -x, so the camera\'s z axis is world +x
    sameTurn(toWorldRotation(rot([0, 0, 1], 0.4), camera, new Quaternion()), rot([1, 0, 0], 0.4))
  })
})

describe('OrientationFilter', () => {
  const target = rot([0, 1, 0], 1)

  it('passes the first sample through', () => {
    const out = new Quaternion()
    new OrientationFilter().update(target, 0, out)
    expect(out.angleTo(target)).toBeCloseTo(0, 9)
  })

  it('moves toward a new orientation without overshooting, and arrives', () => {
    const f = new OrientationFilter()
    const out = new Quaternion()
    f.update(new Quaternion(), 0, out)
    let last = out.angleTo(target)
    for (let i = 1; i <= 60; i++) {
      f.update(target, i * 33, out)
      const remaining = out.angleTo(target)
      expect(remaining).toBeLessThanOrEqual(last + 1e-9)
      last = remaining
    }
    expect(last).toBeLessThan(1e-3)
  })

  it('responds the same way at any frame rate', () => {
    const one = new Quaternion()
    const two = new Quaternion()
    const a = new OrientationFilter()
    const b = new OrientationFilter()
    a.update(new Quaternion(), 0, one)
    b.update(new Quaternion(), 0, two)
    a.update(target, 40, one)
    b.update(target, 20, two)
    b.update(target, 40, two)
    expect(one.angleTo(two)).toBeCloseTo(0, 6)
  })

  it('starts over after tracking was lost or the clock went backwards', () => {
    const f = new OrientationFilter()
    const out = new Quaternion()
    f.update(new Quaternion(), 1000, out)
    f.update(target, 2000, out)
    expect(out.angleTo(target)).toBeCloseTo(0, 9)
    f.update(new Quaternion(), 1500, out)
    expect(out.angleTo(new Quaternion())).toBeCloseTo(0, 9)
    f.update(target, 1520, out)
    f.reset()
    f.update(new Quaternion(), 1540, out)
    expect(out.angleTo(new Quaternion())).toBeCloseTo(0, 9)
  })

  it('takes the short way round for a quaternion and its negative', () => {
    const q = rot([0, 1, 0], 0.2)
    const negative = new Quaternion(-q.x, -q.y, -q.z, -q.w)
    const f = new OrientationFilter()
    const out = new Quaternion()
    f.update(q, 0, out)
    f.update(negative, 33, out)
    expect(out.angleTo(q)).toBeCloseTo(0, 6)
  })
})