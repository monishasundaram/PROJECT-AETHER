import { PerspectiveCamera, Vector3 } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { GestureEvent, GestureFrame } from '@aether/gestures'
import { GAIN, InteractionController, type InteractionContext } from './InteractionController'
import type { SceneApi, SceneObjectData } from './types'

const CENTER = { x: 0.5, y: 0.5 }
const object: SceneObjectData = {
  id: 'a',
  name: 'A',
  kind: 'box',
  color: '#fff',
  position: [0, 0, 0],
  quaternion: [0, 0, 0, 1],
  scale: 1,
  home: { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: 1 },
}

const frame = (p: Partial<GestureFrame> = {}): GestureFrame => ({
  t: 0,
  state: 'idle',
  primary: 'Right',
  cursor: CENTER,
  motion: { move: { x: 0, y: 0 }, depth: 0, rotate: 0, zoom: 0 },
  events: [],
  hands: {},
  ...p,
})
const ev = (type: GestureEvent['type']): GestureEvent => ({ type, t: 0, cursor: CENTER })

let selected: string | null
let picked: string | null
let controller: InteractionController
let ctx: InteractionContext

beforeEach(() => {
  selected = null
  picked = 'a'
  const scene: SceneApi = {
    getObject: (id) => (id === 'a' ? object : undefined),
    getSelected: () => selected,
    getHandMode: () => 'select',
    select: (id) => void (selected = id),
    hover: () => {},
    setGrabbed: () => {},
    update: () => {},
  }
  controller = new InteractionController(scene)
  const camera = new PerspectiveCamera(50, 1.5, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  ctx = { camera, target: new Vector3(), pick: () => picked }
})

describe('grabDistance', () => {
  it('is null until something is grabbed, then the distance of the grab plane, then null again', () => {
    expect(controller.grabDistance()).toBeNull()

    controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
    expect(controller.grabDistance()).toBeNull() // selected, not yet held

    controller.process(frame({ state: 'grabbing', events: [ev('grab_start')] }), ctx)
    expect(controller.grabDistance()).toBeCloseTo(8, 6)

    controller.process(frame({ state: 'workspace', events: [ev('grab_end'), ev('pinch_end')] }), ctx)
    expect(controller.grabDistance()).toBeNull()
  })

  it('follows the hand moving nearer or farther while the object is held', () => {
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
    controller.process(frame({ state: 'grabbing', events: [ev('grab_start')] }), ctx)
    controller.process(frame({ state: 'grabbing', motion: { move: { x: 0, y: 0 }, depth: 0.2, rotate: 0, zoom: 0 } }), ctx)
    expect(controller.grabDistance()).toBeCloseTo(8 * Math.exp(-0.2 * GAIN.depth), 6)
  })

  it('stays null when there was nothing to grab', () => {
    picked = null
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
    controller.process(frame({ state: 'grabbing', events: [ev('grab_start')] }), ctx)
    expect(controller.grabDistance()).toBeNull()
  })
})