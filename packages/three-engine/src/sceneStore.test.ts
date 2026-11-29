import { beforeEach, describe, expect, it } from 'vitest'
import { useSceneStore } from './sceneStore'

const get = () => useSceneStore.getState()
const ENGINE = 'single-cylinder-engine#1'

beforeEach(() => get().resetScene())

describe('scene store', () => {
  it('starts with a single engine instance resting on the floor', () => {
    expect(get().order).toEqual([ENGINE])
    const o = get().objects[ENGINE]
    expect(o.kind).toBe('model')
    expect(o.modelId).toBe('single-cylinder-engine')
    expect(o.position).toEqual([0, 0.8, 0])
  })

  it('adds models at free positions and rejects unknown models', () => {
    const id = get().addModel('induction-motor')!
    expect(get().order).toEqual([ENGINE, id])
    expect(get().objects[id].position[0]).toBe(-6)
    expect(get().views[id].exploded).toBe(false)
    expect(get().addModel('nope')).toBeNull()
  })

  it('updates a transform and resets it to home', () => {
    get().update(ENGINE, { position: [5, 1, 1], scale: 2 })
    expect(get().objects[ENGINE].position).toEqual([5, 1, 1])
    get().resetObject(ENGINE)
    expect(get().objects[ENGINE].position).toEqual([0, 0.8, 0])
    expect(get().objects[ENGINE].scale).toBe(1)
  })

  it('toggles explode per object, and reset restores the assembly', () => {
    const other = get().addModel('desktop-motherboard')!
    get().toggleExploded(ENGINE)
    expect(get().views[ENGINE].exploded).toBe(true)
    expect(get().views[other].exploded).toBe(false)
    get().resetObject(ENGINE)
    expect(get().views[ENGINE].exploded).toBe(false)
    get().setExploded(other, true)
    get().resetAll()
    expect(get().views[other].exploded).toBe(false)
  })

  it('keeps explode config per object and clamps spread', () => {
    get().setExplodeConfig(ENGINE, { mode: 'radial', spread: 99 })
    expect(get().views[ENGINE].config.mode).toBe('radial')
    expect(get().views[ENGINE].config.spread).toBe(2.5)
    get().setExplodeConfig(ENGINE, { spread: 0 })
    expect(get().views[ENGINE].config.spread).toBe(0.25)
  })

  it('selectNext cycles through objects', () => {
    const b = get().addModel('induction-motor')!
    get().selectNext()
    expect(get().selectedId).toBe(ENGINE)
    get().selectNext()
    expect(get().selectedId).toBe(b)
    get().selectNext()
    expect(get().selectedId).toBe(ENGINE)
  })

  it('ignores updates to unknown ids', () => {
    const before = get().objects
    get().update('nope', { scale: 3 })
    expect(get().objects).toBe(before)
  })
})

describe('inspection state', () => {
  it('selecting a part stores it, and clears when another object is selected', () => {
    const b = get().addModel('induction-motor')!
    get().select(ENGINE)
    get().selectPart(ENGINE, 'piston')
    expect(get().selectedPart).toEqual({ objectId: ENGINE, partId: 'piston' })
    get().select(b)
    expect(get().selectedPart).toBeNull()
  })

  it('inspection follows the selection and exits when the selection is cleared', () => {
    const b = get().addModel('induction-motor')!
    get().select(ENGINE)
    get().setInspecting(ENGINE)
    expect(get().inspectingId).toBe(ENGINE)
    get().select(b)
    expect(get().inspectingId).toBe(b)
    get().select(null)
    expect(get().inspectingId).toBeNull()
  })

  it('entering or leaving inspection clears part selection', () => {
    get().select(ENGINE)
    get().selectPart(ENGINE, 'piston')
    get().setInspecting(ENGINE)
    expect(get().selectedPart).toBeNull()
    get().selectPart(ENGINE, 'piston')
    get().setInspecting(null)
    expect(get().selectedPart).toBeNull()
  })

  it('removing the inspected object clears every reference to it', () => {
    get().select(ENGINE)
    get().setInspecting(ENGINE)
    get().selectPart(ENGINE, 'head')
    get().hoverPart(ENGINE, 'head')
    get().removeObject(ENGINE)
    const s = get()
    expect(s.order).toEqual([])
    expect(s.objects[ENGINE]).toBeUndefined()
    expect(s.views[ENGINE]).toBeUndefined()
    expect([s.selectedId, s.inspectingId, s.selectedPart, s.hoveredPart]).toEqual([null, null, null, null])
  })

  it('refuses to inspect an unknown object', () => {
    get().setInspecting('nope')
    expect(get().inspectingId).toBeNull()
  })
})