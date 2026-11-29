import { PerspectiveCamera, Vector3 } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { GestureEvent, GestureFrame } from '@aether/gestures'
import { InteractionController, type InteractionContext, type PartHit } from './InteractionController'
import type { AssemblyApi, InspectionApi, PartPoseView, Quat, SceneApi, SceneObjectData, Vec3 } from './types'

const obj: SceneObjectData = {
  id: 'm',
  name: 'Motor',
  kind: 'model',
  modelId: 'induction-motor',
  color: '#fff',
  position: [0, 0, 0],
  quaternion: [0, 0, 0, 1],
  scale: 1,
  home: { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: 1 },
}

const CENTER = { x: 0.5, y: 0.5 }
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

let assembling: string | null
let inspecting: string | null
let selectedPart: { objectId: string; partId: string } | null
let pose: PartPoseView
let allowDrag: boolean
let hit: PartHit | null
let calls: string[]
let moves: Array<{ position: Vec3; delta: Quat }>
let exploded: Record<string, boolean>
let controller: InteractionController
let ctx: InteractionContext

beforeEach(() => {
  assembling = 'm'
  inspecting = null
  selectedPart = null
  pose = { position: [0, 1, 0], delta: [0, 0, 0, 1], placed: false }
  allowDrag = true
  hit = null
  calls = []
  moves = []
  exploded = {}

  const scene: SceneApi = {
    getObject: (id) => (id === 'm' ? obj : undefined),
    getSelected: () => 'm',
    getHandMode: () => 'select',
    select: () => {},
    hover: () => {},
    setGrabbed: () => {},
    update: () => {},
  }
  const inspection: InspectionApi = {
    getInspecting: () => inspecting,
    setInspecting: (id) => void (inspecting = id),
    selectPart: (o, p) => void (selectedPart = o && p ? { objectId: o, partId: p } : null),
    hoverPart: () => {},
    setExploded: (id, v) => void (exploded[id] = v),
    hasModel: (id) => id === 'm',
  }
  const assembly: AssemblyApi = {
    getAssembling: () => assembling,
    getSelectedPart: () => selectedPart,
    getPartPose: () => pose,
    beginDrag: (o, p) => {
      calls.push(`begin:${o}:${p}`)
      return allowDrag
    },
    moveDrag: (_o, _p, position, delta) => {
      moves.push({ position, delta })
    },
    endDrag: (o, p) => {
      calls.push(`end:${o}:${p}`)
    },
  }
  controller = new InteractionController(scene, inspection, assembly)

  const camera = new PerspectiveCamera(50, 1.5, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  ctx = { camera, target: new Vector3(), pick: () => 'm', pickPart: () => hit }
})

const startGrab = () => {
  controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
  controller.process(frame({ state: 'grabbing', events: [ev('grab_start')] }), ctx)
  moves.length = 0 // the grab_start frame itself reports a zero-motion move; tests care about what follows
}

describe('assembly gestures', () => {
  it('a pinch on a part selects it', () => {
    hit = { objectId: 'm', partId: 'rotor_core' }
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
    expect(selectedPart).toEqual({ objectId: 'm', partId: 'rotor_core' })
  })

  it('a held pinch picks the part up, carries it with the cursor, and releases it on grab end', () => {
    hit = { objectId: 'm', partId: 'rotor_core' }
    startGrab()
    expect(calls).toEqual(['begin:m:rotor_core'])

    controller.process(frame({ state: 'grabbing', cursor: { x: 0.62, y: 0.5 } }), ctx)
    expect(moves).toHaveLength(1)
    expect(moves[0].position[0]).toBeGreaterThan(0.3)
    expect(moves[0].position[1]).toBeCloseTo(1, 6)
    expect(moves[0].position[2]).toBeCloseTo(0, 6)

    controller.process(frame({ state: 'workspace', events: [ev('grab_end'), ev('pinch_end')] }), ctx)
    expect(calls).toEqual(['begin:m:rotor_core', 'end:m:rotor_core'])
  })

  it('wrist roll rotates the carried part about the view axis', () => {
    hit = { objectId: 'm', partId: 'rotor_core' }
    startGrab()
    controller.process(
      frame({ state: 'grabbing', motion: { move: { x: 0, y: 0 }, depth: 0, rotate: 0.5, zoom: 0 } }),
      ctx,
    )
    expect(moves[0].delta[2]).toBeCloseTo(-Math.sin(0.25), 6) // the camera looks down -z
    expect(moves[0].delta[3]).toBeCloseTo(Math.cos(0.25), 6)
  })

  it('does nothing further when the part cannot be picked up', () => {
    allowDrag = false
    hit = { objectId: 'm', partId: 'shaft' }
    startGrab()
    controller.process(frame({ state: 'grabbing', cursor: { x: 0.7, y: 0.5 } }), ctx)
    controller.process(frame({ state: 'workspace', events: [ev('grab_end')] }), ctx)
    expect(moves).toEqual([])
    expect(calls).toEqual(['begin:m:shaft'])
  })

  it('remote-grabs the selected loose part when the pinch started on empty space', () => {
    selectedPart = { objectId: 'm', partId: 'shaft' }
    hit = null
    startGrab()
    expect(calls).toEqual(['begin:m:shaft'])
  })

  it('never remote-grabs an installed part', () => {
    selectedPart = { objectId: 'm', partId: 'shaft' }
    pose = { ...pose, placed: true }
    hit = null
    startGrab()
    expect(calls).toEqual([])
  })

  it('ignores explode and double pinch while assembling', () => {
    controller.process(frame({ state: 'workspace', events: [ev('explode'), ev('double_pinch')] }), ctx)
    expect(exploded).toEqual({})
    expect(inspecting).toBeNull()
  })
})