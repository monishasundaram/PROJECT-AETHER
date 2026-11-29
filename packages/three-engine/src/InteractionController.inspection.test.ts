import { PerspectiveCamera, Vector3 } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { GestureEvent, GestureFrame } from '@aether/gestures'
import { InteractionController, type InteractionContext, type PartHit } from './InteractionController'
import type { InspectionApi, SceneApi, SceneObjectData } from './types'

const obj: SceneObjectData = {
  id: 'm',
  name: 'Model',
  kind: 'model',
  modelId: 'single-cylinder-engine',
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

let selected: string | null
let hovered: string | null
let inspecting: string | null
let part: { o: string; p: string } | null
let hoveredPart: { o: string; p: string } | null
let exploded: Record<string, boolean>
let hit: PartHit | null
let controller: InteractionController
let ctx: InteractionContext

beforeEach(() => {
  selected = null
  hovered = null
  inspecting = null
  part = null
  hoveredPart = null
  exploded = {}
  hit = null

  const scene: SceneApi = {
    getObject: (id) => (id === 'm' ? obj : undefined),
    getSelected: () => selected,
    getHandMode: () => 'select',
    select: (id) => void (selected = id),
    hover: (id) => void (hovered = id),
    setGrabbed: () => {},
    update: () => {},
  }
  const inspection: InspectionApi = {
    getInspecting: () => inspecting,
    setInspecting: (id) => void (inspecting = id),
    selectPart: (o, p) => void (part = o && p ? { o, p } : null),
    hoverPart: (o, p) => void (hoveredPart = o && p ? { o, p } : null),
    setExploded: (id, v) => void (exploded[id] = v),
    hasModel: (id) => id === 'm',
  }
  controller = new InteractionController(scene, inspection)

  const camera = new PerspectiveCamera(50, 1.5, 0.1, 100)
  camera.position.set(0, 0, 8)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  ctx = { camera, target: new Vector3(), pick: () => 'm', pickPart: () => hit }
})

describe('inspection gestures', () => {
  it('double pinch toggles inspection mode for the selected model', () => {
    selected = 'm'
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start'), ev('double_pinch')] }), ctx)
    expect(inspecting).toBe('m')
    controller.process(frame({ state: 'pinching', events: [ev('double_pinch')] }), ctx)
    expect(inspecting).toBeNull()
  })

  it('double pinch with nothing selected does nothing', () => {
    ctx.pick = () => null
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start'), ev('double_pinch')] }), ctx)
    expect(inspecting).toBeNull()
  })

  it('explode and reassemble act on the inspected model, falling back to the selected one', () => {
    inspecting = 'm'
    controller.process(frame({ state: 'workspace', events: [ev('explode')] }), ctx)
    expect(exploded.m).toBe(true)
    controller.process(frame({ state: 'workspace', events: [ev('reassemble')] }), ctx)
    expect(exploded.m).toBe(false)

    inspecting = null
    selected = 'm'
    controller.process(frame({ state: 'workspace', events: [ev('explode')] }), ctx)
    expect(exploded.m).toBe(true)
  })

  it('explode with nothing selected or inspected does nothing', () => {
    controller.process(frame({ state: 'workspace', events: [ev('explode')] }), ctx)
    expect(exploded).toEqual({})
  })

  it('in inspection mode a pinch on a part selects the part and its model', () => {
    inspecting = 'm'
    hit = { objectId: 'm', partId: 'piston' }
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
    expect(selected).toBe('m')
    expect(part).toEqual({ o: 'm', p: 'piston' })
  })

  it('in inspection mode a tap on empty space clears the part, not the object', () => {
    inspecting = 'm'
    selected = 'm'
    part = { o: 'm', p: 'piston' }
    hit = null
    controller.process(frame({ state: 'pinching', events: [ev('pinch_start')] }), ctx)
    controller.process(frame({ state: 'workspace', events: [ev('pinch_end')] }), ctx)
    expect(part).toBeNull()
    expect(selected).toBe('m')
  })

  it('hovers parts while inspecting and clears hover otherwise', () => {
    inspecting = 'm'
    hit = { objectId: 'm', partId: 'head' }
    controller.process(frame({ state: 'workspace' }), ctx)
    expect(hoveredPart).toEqual({ o: 'm', p: 'head' })
    expect(hovered).toBe('m')

    inspecting = null
    controller.process(frame({ state: 'workspace' }), ctx)
    expect(hoveredPart).toBeNull()
  })
})