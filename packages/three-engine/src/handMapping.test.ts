import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { HAND_CONNECTIONS, type Landmark, type TrackedHand } from '@aether/shared'
import { DEFAULT_HAND_PLACEMENT, createHandPose, handDistance, palmLength, pinchStrength, placeHand } from './handMapping'
import { mapCursor, toNdc } from './math'

const cfg = DEFAULT_HAND_PLACEMENT

const camera = (x = 0, z = 10) => {
  const c = new PerspectiveCamera(50, 1.5, 0.1, 100)
  c.position.set(x, 0, z)
  c.lookAt(0, 0, 0)
  c.updateMatrixWorld()
  return c
}

interface HandOptions {
  palm?: number
  centreX?: number
  world?: Record<number, [number, number, number]>
  stale?: boolean
}

function makeHand(o: HandOptions = {}): TrackedHand {
  const palm = o.palm ?? 0.2
  const cx = o.centreX ?? 0.5
  const landmarks: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: 0.6, z: 0 }))
  landmarks[0] = { x: cx, y: 0.6 + palm, z: 0 } // wrist
  landmarks[5] = { x: cx + 0.05, y: 0.6, z: 0 } // index knuckle
  landmarks[9] = { x: cx, y: 0.6, z: 0 } // middle knuckle
  const worldLandmarks: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
  worldLandmarks[0] = { x: 0, y: 0.05, z: 0 }
  worldLandmarks[5] = { x: 0.02, y: -0.03, z: 0 }
  worldLandmarks[9] = { x: 0, y: -0.03, z: 0 }
  for (const [i, v] of Object.entries(o.world ?? {})) worldLandmarks[Number(i)] = { x: v[0], y: v[1], z: v[2] }
  return { id: 'Right', landmarks, worldLandmarks, confidence: 0.9, stale: o.stale ?? false }
}

describe('palmLength and handDistance', () => {
  it('measures the palm in frame heights, accounting for the image aspect', () => {
    expect(palmLength(makeHand({ palm: 0.2 }).landmarks, 4 / 3)).toBeCloseTo(0.2, 9)
    const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
    lm[0] = { x: 0.2, y: 0.5, z: 0 }
    lm[9] = { x: 0.5, y: 0.5, z: 0 }
    expect(palmLength(lm, 2)).toBeCloseTo(0.6, 9)
  })

  it('puts a reference-sized hand at the reference distance, bigger hands nearer', () => {
    expect(handDistance(0.2, cfg)).toBeCloseTo(9, 9)
    expect(handDistance(0.4, cfg)).toBeCloseTo(4.5, 9)
    expect(handDistance(0.3, cfg)).toBeLessThan(handDistance(0.2, cfg))
  })

  it('stays within the allowed range and copes with nonsense', () => {
    expect(handDistance(0.1, cfg)).toBe(16)
    expect(handDistance(1, cfg)).toBe(3.5)
    expect(handDistance(0, cfg)).toBe(16)
    expect(handDistance(Number.NaN, cfg)).toBe(16)
  })
})

describe('placeHand', () => {
  it('puts the knuckle point on the cursor ray, at the distance given by the hand size', () => {
    const cam = camera()
    const pose = createHandPose()
    expect(placeHand(makeHand(), cam, cfg, pose)).toBe(true)

    const expected = toNdc(mapCursor({ x: 1 - 0.525, y: 0.6 })) // the knuckles are at x 0.525, mirrored like the cursor
    const projected = pose.anchor.clone().project(cam)
    expect(projected.x).toBeCloseTo(expected.x, 5)
    expect(projected.y).toBeCloseTo(expected.y, 5)
    expect(cam.position.z - pose.anchor.z).toBeCloseTo(9, 5)
    expect(pose.distance).toBeCloseTo(9, 9)
  })

  it('moves a bigger-looking hand nearer to the camera', () => {
    const near = createHandPose()
    const far = createHandPose()
    placeHand(makeHand({ palm: 0.3 }), camera(), cfg, near)
    placeHand(makeHand({ palm: 0.15 }), camera(), cfg, far)
    expect(near.distance).toBeLessThan(far.distance)
    expect(near.anchor.z).toBeGreaterThan(far.anchor.z) // the camera is at +z
  })

  it('mirrors left and right like the preview, keeps up as up, and puts nearer fingers nearer', () => {
    const pose = createHandPose()
    const hand = makeHand({
      world: {
        8: [0.05, -0.03, 0], // 4 cm to the right in the image
        12: [0.01, -0.13, 0], // 10 cm up in the image
        16: [0.01, -0.03, -0.05], // 5 cm closer to the camera
      },
    })
    placeHand(hand, camera(), cfg, pose)
    const rel = (i: number) => pose.joints[i].clone().sub(pose.anchor)
    expect(rel(8).x).toBeCloseTo(-0.56, 5)
    expect(rel(8).y).toBeCloseTo(0, 5)
    expect(rel(12).y).toBeCloseTo(1.4, 5)
    expect(rel(16).z).toBeCloseTo(0.7, 5)
  })

  it('flips the depth direction with depthSign', () => {
    const hand = makeHand({ world: { 16: [0.01, -0.03, -0.05] } })
    const pose = createHandPose()
    placeHand(hand, camera(), { ...cfg, depthSign: -1 }, pose)
    expect(pose.joints[16].clone().sub(pose.anchor).z).toBeCloseTo(-0.7, 5)
  })

  it('keeps the hand attached to the screen when the view is orbited', () => {
    const pose = createHandPose()
    placeHand(makeHand({ world: { 8: [0.05, -0.03, 0] } }), camera(10, 0), cfg, pose)
    const rel = pose.joints[8].clone().sub(pose.anchor)
    expect(rel.x).toBeCloseTo(0, 5)
    expect(rel.y).toBeCloseTo(0, 5)
    expect(rel.z).toBeCloseTo(0.56, 5) // "screen left" is world +z when looking along -x
  })

  it('refuses incomplete or invalid hands', () => {
    const pose = createHandPose()
    expect(placeHand({ ...makeHand(), landmarks: [] }, camera(), cfg, pose)).toBe(false)
    expect(placeHand({ ...makeHand(), worldLandmarks: [] }, camera(), cfg, pose)).toBe(false)
    expect(placeHand(makeHand({ world: { 8: [Number.NaN, 0, 0] } }), camera(), cfg, pose)).toBe(false)
  })

  it('reuses the pose it is given instead of allocating new vectors', () => {
    const pose = createHandPose()
    const joints = pose.joints
    const first = joints[8]
    placeHand(makeHand(), camera(), cfg, pose)
    placeHand(makeHand({ world: { 8: [0.1, 0, 0] } }), camera(), cfg, pose)
    expect(pose.joints).toBe(joints)
    expect(pose.joints[8]).toBe(first)
  })
})

describe('pinchStrength', () => {
  it('goes from 0 (open) to 1 (pinched)', () => {
    expect(pinchStrength(0.9)).toBe(0)
    expect(pinchStrength(0.6)).toBe(0)
    expect(pinchStrength(0.4)).toBeCloseTo(0.5, 9)
    expect(pinchStrength(0.2)).toBeCloseTo(1, 9)
    expect(pinchStrength(-1)).toBe(1) // clamped, so exactly 1
    expect(pinchStrength(Number.NaN)).toBe(0)
  })
})

describe('HAND_CONNECTIONS', () => {
  it('lists each of the 21 landmarks\' bones once', () => {
    expect(HAND_CONNECTIONS).toHaveLength(21)
    expect(new Set(HAND_CONNECTIONS.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`)).size).toBe(21)
    for (const [a, b] of HAND_CONNECTIONS) {
      expect(a).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThanOrEqual(20)
    }
  })
})

describe('placeHand with a distance override', () => {
  const sample = makeHand({ world: { 8: [0.05, -0.03, 0] } })

  it('draws the hand at the given distance, on the same screen position', () => {
    const cam = camera()
    const natural = createHandPose()
    const locked = createHandPose()
    placeHand(sample, cam, cfg, natural)
    expect(placeHand(sample, cam, cfg, locked, 5)).toBe(true)

    expect(natural.distance).toBeCloseTo(9, 9)
    expect(locked.distance).toBe(5)
    expect(cam.position.z - locked.anchor.z).toBeCloseTo(5, 5)

    const a = natural.anchor.clone().project(cam)
    const b = locked.anchor.clone().project(cam)
    expect(b.x).toBeCloseTo(a.x, 5)
    expect(b.y).toBeCloseTo(a.y, 5)
  })

  it('scales the hand with its distance, so it looks the same size on screen', () => {
    const cam = camera()
    const natural = createHandPose()
    const locked = createHandPose()
    placeHand(sample, cam, cfg, natural)
    placeHand(sample, cam, cfg, locked, 5)
    const rel = (p: ReturnType<typeof createHandPose>) => p.joints[8].clone().sub(p.anchor)
    expect(rel(locked).x).toBeCloseTo((rel(natural).x * 5) / 9, 6)
    expect(rel(locked).length()).toBeCloseTo((rel(natural).length() * 5) / 9, 6)
  })

  it('ignores an override that is not a usable distance', () => {
    const cam = camera()
    for (const bad of [Number.NaN, 0, -3, Number.POSITIVE_INFINITY]) {
      const pose = createHandPose()
      expect(placeHand(sample, cam, cfg, pose, bad)).toBe(true)
      expect(pose.distance).toBeCloseTo(9, 9)
    }
  })
})