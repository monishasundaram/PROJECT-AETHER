import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_SCENE_OBJECTS, type SceneSnapshot } from './snapshot'
import { useSceneStore } from './sceneStore'

const get = () => useSceneStore.getState()

beforeEach(() => get().resetScene())

const item = (modelId: string, over: Partial<SceneSnapshot['objects'][number]> = {}): SceneSnapshot['objects'][number] => ({
  modelId,
  position: [1, 0.85, 2],
  quaternion: [0, 0, 0, 1],
  scale: 1.5,
  exploded: false,
  explode: { mode: 'authored', axis: 'y', spread: 1 },
  ...over,
})
const snap = (...objects: SceneSnapshot['objects']): SceneSnapshot => ({ schemaVersion: 1, objects })

describe('loadScene', () => {
  it('replaces the scene with fresh sequential ids', () => {
    get().addModel('desktop-motherboard')
    get().loadScene(snap(item('induction-motor'), item('single-cylinder-engine')))
    expect(get().order).toEqual(['induction-motor#1', 'single-cylinder-engine#2'])
    expect(get().objects['induction-motor#1'].position).toEqual([1, 0.85, 2])
    expect(get().objects['induction-motor#1'].scale).toBe(1.5)
    expect(get().objects['induction-motor#1'].name).toBe('Induction motor')
    expect(Object.keys(get().views)).toEqual(get().order)
  })

  it('applies saved explode state per object', () => {
    get().loadScene(snap(item('induction-motor', { exploded: true, explode: { mode: 'radial', axis: 'z', spread: 2 } })))
    expect(get().views['induction-motor#1']).toEqual({
      exploded: true,
      config: { mode: 'radial', axis: 'z', spread: 2 },
    })
  })

  it('clears selection, inspection and any assembly in progress', () => {
    get().startAssembly('single-cylinder-engine#1')
    get().selectPart('single-cylinder-engine#1', 'piston')
    get().loadScene(snap(item('induction-motor')))
    const s = get()
    expect([s.selectedId, s.hoveredId, s.grabbedId, s.inspectingId, s.assemblingId, s.selectedPart, s.grabbedPart]).toEqual(
      [null, null, null, null, null, null, null],
    )
    expect(s.assemblies).toEqual({})
    expect(s.feedback).toBeNull()
  })

  it('makes the loaded transform the home position, so Reset returns to it', () => {
    get().loadScene(snap(item('induction-motor')))
    get().update('induction-motor#1', { position: [5, 1, 5], scale: 3 })
    get().resetObject('induction-motor#1')
    expect(get().objects['induction-motor#1'].position).toEqual([1, 0.85, 2])
    expect(get().objects['induction-motor#1'].scale).toBe(1.5)
  })

  it('does not share arrays with the snapshot', () => {
    const s = snap(item('induction-motor'))
    get().loadScene(s)
    expect(get().objects['induction-motor#1'].position).not.toBe(s.objects[0].position)
  })

  it('ignores unknown models defensively and accepts an empty scene', () => {
    get().loadScene(snap(item('nope'), item('induction-motor')))
    expect(get().order).toEqual(['induction-motor#1'])
    get().loadScene(snap())
    expect(get().order).toEqual([])
  })

  it('numbering continues correctly when adding after a load', () => {
    get().loadScene(snap(item('induction-motor'), item('induction-motor')))
    expect(get().addModel('desktop-motherboard')).toBe('desktop-motherboard#3')
  })
})

describe('scene size limit', () => {
  it('addModel refuses once the scene is full', () => {
    get().loadScene(snap(...Array.from({ length: MAX_SCENE_OBJECTS }, () => item('induction-motor'))))
    expect(get().order).toHaveLength(MAX_SCENE_OBJECTS)
    expect(get().addModel('induction-motor')).toBeNull()
    expect(get().order).toHaveLength(MAX_SCENE_OBJECTS)
  })
})