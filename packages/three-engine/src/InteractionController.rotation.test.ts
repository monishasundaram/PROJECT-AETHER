import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { GestureEvent, GestureFrame } from '@aether/gestures'
import { InteractionController, ROTATE_DEADZONE, type InteractionContext } from './InteractionController'
import type { AssemblyApi, PartPoseView, Quat, SceneApi, SceneObjectData } from './types'

const IDENTITY: Quat = [0, 0, 0, 1]
const CENTER = { x: 0.5, y: 0.5 }

const makeObject = (quaternion: Quat = IDENTITY): SceneObjectData => ({
  id: 'a',
  name: 'A',
  kind: 'box',
  color: '#fff',
  position: [0, 0, 0],
  quaternion,
  scale: 1,
  home: { position: [0, 0, 0], quaternion: IDENTITY, scale: 1 },
})

const frame = (t: number, p: Partial<GestureFrame> = {}): GestureFrame => ({
  t,
  state: 'grabbing',
  primary: 'Right',
  cursor: CENTER,
  motion: { move: { x: 0, y: 0 }, depth: 0, rotate: 0, zoom: 0 },
  events: [],
  hands: {},
  ...p,
})
const ev = (type: GestureEvent['type'], t: number): GestureEvent => ({ type, t, cursor: CENTER })

const rot = (axis: [number, number, number], angle: number) => new Quaternion().setFromAxisAngle(new Vector3(...axis).normalize(), angle)
const angleOf = (q: Quat) => 2 * Math.atan2(Math.hypot(q[0], q[1], q[2]), Math.abs(q[3]))
const turnBetween = (a: Quat, b: Quat) => {
  const d = new Quaternion(...b).multiply(new Quaternion(...a).invert())
  return 2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w))
}

function lookingFrom(x: number, z: number) {
  const c = new PerspectiveCamera(50, 1.5, 0.1, 100)
  c.position.set(x, 0, z)
  c.lookAt(0, 0, 0)
  c.updateMatrixWorld()
  return c
}

let object: SceneObjectData | undefined
let controller: InteractionController
let ctx: InteractionContext

const makeScene = (): SceneApi => ({
  getObject: (id) => (id === 'a' ? object : undefined),
  getSelected: () => null,
  getHandMode: () => 'select',
  select: () => {},
  hover: () => {},
  setGrabbed: () => {},
  update: (id, patch) => {
    if (id === 'a' && object) object = { ...object, ...patch }
  },
})

const quaternion = (): Quat => (object as SceneObjectData).quaternion

beforeEach(() => {
  object = makeObject()
  controller = new InteractionController(makeScene())
  ctx = { camera: lookingFrom(0, 8), target: new Vector3(), pick: () => 'a', handFrame: null }
})

function grabWith(hand: Quaternion | null, t = 0) {
  ctx.handFrame = hand
  controller.process(frame(t, { state: 'pinching', events: [ev('pinch_start', t)] }), ctx)
  controller.process(frame(t, { events: [ev('grab_start', t)] }), ctx)
}

function hold(t: number, hand: Quaternion | null, rotate = 0) {
  ctx.handFrame = hand
  controller.process(frame(t, { motion: { move: { x: 0, y: 0 }, depth: 0, rotate, zoom: 0 } }), ctx)
}

function release(t: number) {
  controller.process(frame(t, { state: 'workspace', events: [ev('grab_end', t), ev('pinch_end', t)] }), ctx)
}

describe('turning a held object with the wrist', () => {
  it.each([
    ['x', [1, 0, 0]],
    ['y', [0, 1, 0]],
    ['z', [0, 0, 1]],
  ] as const)('follows a turn about the %s axis, after the dead zone', (_name, axis) => {
    grabWith(new Quaternion())
    hold(33, rot([...axis], 0.5))
    expect(angleOf(quaternion())).toBeCloseTo(0.5 - ROTATE_DEADZONE, 6)
    const index = axis.findIndex((v) => v === 1)
    expect(quaternion()[index]).toBeGreaterThan(0)
  })

  it('ignores small tremors', () => {
    grabWith(new Quaternion())
    hold(33, rot([0, 1, 0], 0.05))
    expect(angleOf(quaternion())).toBeCloseTo(0, 9)
  })

  it('turns relative to where the grab began, not to the hand\'s absolute angle', () => {
    grabWith(rot([0, 1, 0], 1))
    hold(33, rot([0, 1, 0], 1))
    expect(angleOf(quaternion())).toBeCloseTo(0, 9)
    hold(66, rot([0, 1, 0], 1.5))
    expect(angleOf(quaternion())).toBeCloseTo(0.5 - ROTATE_DEADZONE, 6)
  })

  it('starts from the object\'s own orientation', () => {
    object = makeObject([0, Math.SQRT1_2, 0, Math.SQRT1_2]) // already turned 90 degrees about y
    grabWith(new Quaternion())
    hold(33, rot([0, 1, 0], 0.5))
    expect(angleOf(quaternion())).toBeCloseTo(Math.PI / 2 + 0.5 - ROTATE_DEADZONE, 6)
  })

  it('turns about the camera\'s own axes when the view has been orbited', () => {
    ctx.camera = lookingFrom(8, 0) // the camera\'s z axis is now world +x
    grabWith(new Quaternion())
    hold(33, rot([0, 0, 1], 0.5))
    const a = 0.5 - ROTATE_DEADZONE
    expect(quaternion()[0]).toBeCloseTo(Math.sin(a / 2), 6)
    expect(Math.abs(quaternion()[1])).toBeCloseTo(0, 6)
    expect(Math.abs(quaternion()[2])).toBeCloseTo(0, 6)
  })

  it('falls back to wrist roll when the hand\'s orientation is not available', () => {
    grabWith(null)
    hold(33, null, 0.5)
    expect(quaternion()[2]).toBeCloseTo(-Math.sin(0.25), 6)
  })

  it('does nothing when the hand orientation drops out mid-grab, and resumes when it returns', () => {
    grabWith(new Quaternion())
    hold(33, rot([0, 1, 0], 0.5))
    const turned = [...quaternion()]
    hold(66, null, 0.5)
    expect(quaternion()).toEqual(turned)
    hold(99, rot([0, 1, 0], 0.5))
    expect(angleOf(quaternion())).toBeCloseTo(0.5 - ROTATE_DEADZONE, 6)
  })

  it('"roll" mode keeps the old behaviour and ignores the hand\'s orientation', () => {
    controller.rotationMode = 'roll'
    grabWith(new Quaternion())
    hold(33, rot([0, 1, 0], 0.8))
    expect(angleOf(quaternion())).toBeCloseTo(0, 9)
    hold(66, rot([0, 1, 0], 0.8), 0.5)
    expect(quaternion()[2]).toBeCloseTo(-Math.sin(0.25), 6)
  })
})

describe('carrying a part (assembly)', () => {
  let pose: PartPoseView

  function carry(objectQuaternion: Quat) {
    object = makeObject(objectQuaternion)
    pose = { position: [0, 1, 0], delta: IDENTITY, placed: false }
    const assembly: AssemblyApi = {
      getAssembling: () => 'a',
      getSelectedPart: () => null,
      getPartPose: () => pose,
      beginDrag: () => true,
      moveDrag: (_o, _p, position, delta) => {
        pose = { ...pose, position, delta }
      },
      endDrag: () => {},
    }
    controller = new InteractionController(makeScene(), undefined, assembly)
    ctx = { camera: lookingFrom(0, 8), target: new Vector3(), pick: () => 'a', pickPart: () => ({ objectId: 'a', partId: 'rotor' }), handFrame: null }
    grabWith(new Quaternion())
  }

  it('turns the part with the wrist', () => {
    carry(IDENTITY)
    hold(33, rot([0, 0, 1], 0.5))
    const a = 0.5 - ROTATE_DEADZONE
    expect(pose.delta[2]).toBeCloseTo(Math.sin(a / 2), 6)
    expect(pose.delta[3]).toBeCloseTo(Math.cos(a / 2), 6)
  })

  it('expresses the turn in the model\'s own frame when the model itself is rotated', () => {
    carry([0, Math.SQRT1_2, 0, Math.SQRT1_2]) // the model is turned 90 degrees about y
    hold(33, rot([0, 0, 1], 0.5)) // a turn toward the viewer is a turn about the model's -x axis
    const a = 0.5 - ROTATE_DEADZONE
    expect(pose.delta[0]).toBeCloseTo(-Math.sin(a / 2), 6)
    expect(Math.abs(pose.delta[2])).toBeCloseTo(0, 6)
  })

  it('never makes a part spin freely when it is let go', () => {
    carry(IDENTITY)
    for (let k = 1; k <= 10; k++) hold(k * 33, rot([0, 1, 0], k * 0.3))
    release(396)
    expect(controller.spinningId()).toBeNull()
  })
})

describe('flick to spin', () => {
  /** Turns the held object about y by `perFrame` radians every 33 ms, for `frames` frames, then lets go. */
  function flick(perFrame: number, frames: number) {
    grabWith(new Quaternion())
    for (let k = 1; k <= frames; k++) hold(k * 33, rot([0, 1, 0], k * perFrame))
    release((frames + 2) * 33)
  }

  it('keeps a quickly turned object spinning, then slows it to a stop', () => {
    flick(0.3, 10)
    expect(controller.spinningId()).toBe('a')

    const before = [...quaternion()] as Quat
    controller.tick(0.033)
    expect(turnBetween(before, quaternion())).toBeCloseTo(0.3, 2)
    expect(quaternion()[1]).toBeGreaterThan(0) // keeps turning the same way (checked on the y component below)

    let total = 0
    let previous = turnBetween(before, quaternion())
    for (let i = 0; i < 400 && controller.spinningId(); i++) {
      const was = [...quaternion()] as Quat
      controller.tick(0.033)
      const step = turnBetween(was, quaternion())
      expect(step).toBeLessThanOrEqual(previous + 1e-6)
      previous = step
      total += step
    }
    expect(controller.spinningId()).toBeNull()
    expect(total).toBeGreaterThan(3.5)
    expect(total).toBeLessThan(5)
  })

  it('does not spin after a slow turn, or when the hand paused before letting go', () => {
    flick(0.02, 20)
    expect(controller.spinningId()).toBeNull()

    object = makeObject()
    controller = new InteractionController(makeScene())
    grabWith(new Quaternion())
    for (let k = 1; k <= 6; k++) hold(k * 33, rot([0, 1, 0], k * 0.3))
    for (let k = 7; k <= 14; k++) hold(k * 33, rot([0, 1, 0], 1.8)) // held still for a quarter second
    release(16 * 33)
    expect(controller.spinningId()).toBeNull()
  })

  it('ignores the twitch of the fingers opening at the moment of release', () => {
    grabWith(new Quaternion())
    for (let k = 1; k <= 10; k++) hold(k * 33, rot([0, 1, 0], 0.5))
    hold(363, rot([0, 1, 0], 1.5))
    release(396)
    expect(controller.spinningId()).toBeNull()
  })

  it('can be switched off', () => {
    controller.flickSpin = false
    flick(0.3, 10)
    expect(controller.spinningId()).toBeNull()
  })

  it('stops when the spinning object is touched, grabbed again, changed elsewhere, or removed', () => {
    flick(0.3, 10)
    controller.process(frame(500, { state: 'pinching', events: [ev('pinch_start', 500)] }), ctx)
    expect(controller.spinningId()).toBeNull()

    object = makeObject()
    flick(0.3, 10)
    expect(controller.spinningId()).toBe('a')
    controller.tick(0.033)
    object = { ...(object as SceneObjectData), quaternion: IDENTITY } // reset by something else
    controller.tick(0.033)
    expect(controller.spinningId()).toBeNull()

    object = makeObject()
    flick(0.3, 10)
    grabWith(new Quaternion(), 900)
    expect(controller.spinningId()).toBeNull()

    object = makeObject()
    flick(0.3, 10)
    object = undefined
    controller.tick(0.033)
    expect(controller.spinningId()).toBeNull()
  })

  it('reset clears a spin in progress', () => {
    flick(0.3, 10)
    controller.reset()
    expect(controller.spinningId()).toBeNull()
  })
})