import { beforeEach, describe, expect, it } from 'vitest'
import { useSceneStore } from './sceneStore'
import type { Quat, Vec3 } from './types'

const get = () => useSceneStore.getState()
const ENGINE = 'single-cylinder-engine#1'
const ID: Quat = [0, 0, 0, 1]

beforeEach(() => get().resetScene())

describe('assembly session', () => {
  it('starts with only the anchor installed and the other parts loose', () => {
    get().startAssembly(ENGINE)
    const asm = get().assemblies[ENGINE]
    expect(get().assemblingId).toBe(ENGINE)
    expect(asm.placed.crankcase).toBe(true)
    expect(asm.placed.sump).toBe(false)
    expect(get().feedback?.tone).toBe('info')
  })

  it('installs a part carried to its seat, then reports progress', () => {
    get().startAssembly(ENGINE)
    expect(get().beginPartDrag(ENGINE, 'sump')).toBe(true)
    expect(get().grabbedPart).toEqual({ objectId: ENGINE, partId: 'sump' })

    get().movePart(ENGINE, 'sump', [0, -0.65, 0], ID)
    get().endPartDrag(ENGINE, 'sump')

    expect(get().assemblies[ENGINE].placed.sump).toBe(true)
    expect(get().grabbedPart).toBeNull()
    expect(get().feedback?.tone).toBe('ok')
    expect(get().feedback?.text).toMatch(/Oil sump installed \(2\/12 parts\)/)
  })

  it('leaves a part where it was dropped when it is not at its seat', () => {
    get().startAssembly(ENGINE)
    get().beginPartDrag(ENGINE, 'sump')
    const away: Vec3 = [0, 2, 3]
    get().movePart(ENGINE, 'sump', away, ID)
    get().endPartDrag(ENGINE, 'sump')
    expect(get().assemblies[ENGINE].placed.sump).toBe(false)
    expect(get().assemblies[ENGINE].poses.sump.position).toEqual(away)
  })

  it('enforces installation order with a clear message', () => {
    get().startAssembly(ENGINE)
    get().beginPartDrag(ENGINE, 'head')
    get().movePart(ENGINE, 'head', [0, 1.1, 0], ID) // exactly at its seat, but the barrel isn't installed
    get().endPartDrag(ENGINE, 'head')
    expect(get().assemblies[ENGINE].placed.head).toBe(false)
    expect(get().feedback?.tone).toBe('warn')
    expect(get().feedback?.text).toMatch(/Install Cylinder barrel before the Cylinder head/)
  })

  it('only moves loose parts', () => {
    get().startAssembly(ENGINE)
    const before = get().assemblies[ENGINE]
    get().movePart(ENGINE, 'crankcase', [5, 5, 5], ID)
    expect(get().assemblies[ENGINE]).toBe(before)
  })

  it('keeps the installed-parts object stable while a part is carried (no re-render storm)', () => {
    get().startAssembly(ENGINE)
    get().beginPartDrag(ENGINE, 'sump')
    const placed = get().assemblies[ENGINE].placed
    get().movePart(ENGINE, 'sump', [1, 1, 1], ID)
    expect(get().assemblies[ENGINE].placed).toBe(placed)
  })
})

describe('taking parts out', () => {
  it('refuses to remove the anchor or a part others depend on, and allows a free one', () => {
    get().startAssembly(ENGINE)
    get().completeAssembly(ENGINE)
    expect(get().feedback?.tone).toBe('ok')

    expect(get().beginPartDrag(ENGINE, 'crankcase')).toBe(false)
    expect(get().beginPartDrag(ENGINE, 'barrel')).toBe(false)
    expect(get().feedback?.tone).toBe('warn')
    expect(get().feedback?.text).toMatch(/Remove .* before taking out the Cylinder barrel/)

    expect(get().beginPartDrag(ENGINE, 'valve_cover')).toBe(true)
    expect(get().assemblies[ENGINE].placed.valve_cover).toBe(false)
  })

  it('keyboard-style commit installs a part at its seat and explains when it is not there', () => {
    get().startAssembly(ENGINE)
    get().releasePart(ENGINE, 'sump')
    get().movePart(ENGINE, 'sump', [0, 3, 3], ID)
    get().commitPart(ENGINE, 'sump')
    expect(get().feedback?.text).toMatch(/Move the part onto its outline/)
    get().movePart(ENGINE, 'sump', [0, -0.65, 0], ID)
    get().commitPart(ENGINE, 'sump')
    expect(get().assemblies[ENGINE].placed.sump).toBe(true)
  })
})

describe('leaving assembly mode', () => {
  it('stopAssembly discards the session', () => {
    get().startAssembly(ENGINE)
    get().stopAssembly()
    expect(get().assemblingId).toBeNull()
    expect(get().assemblies[ENGINE]).toBeUndefined()
  })

  it('selecting another object, inspecting, or removing the object ends it', () => {
    const motor = get().addModel('induction-motor')!

    get().startAssembly(ENGINE)
    get().select(motor)
    expect(get().assemblingId).toBeNull()

    get().startAssembly(ENGINE)
    get().setInspecting(ENGINE)
    expect(get().assemblingId).toBeNull()
    expect(get().inspectingId).toBe(ENGINE)

    get().startAssembly(ENGINE)
    expect(get().inspectingId).toBeNull() // modes are exclusive
    get().removeObject(ENGINE)
    expect(get().assemblingId).toBeNull()
    expect(Object.keys(get().assemblies)).toEqual([])
  })

  it('cannot start on an object without an assembly spec', () => {
    get().startAssembly('nope')
    expect(get().assemblingId).toBeNull()
  })
})