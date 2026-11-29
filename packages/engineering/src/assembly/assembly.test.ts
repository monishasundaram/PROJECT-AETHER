import { describe, expect, it } from 'vitest'
import { getModel, MODELS } from '../models'
import { indexModel } from '../hierarchy'
import { quatFromAxisAngle } from '../quat'
import type { PartDef } from '../schema'
import { buildOrder, requiresOf } from './spec'
import { getAssemblySpec } from './specs'
import { createAssembly, detachPart, homePose, placePart, setPose, type PartPose } from './state'
import {
  checkDetach,
  describeDetach,
  describePlacement,
  evaluatePlacement,
  nextInstallable,
  verifyAssembly,
} from './rules'
import { validateAssemblySpec } from './validate'

const specFor = (id: string) => {
  const s = getAssemblySpec(id)
  if (!s) throw new Error(`No assembly spec for ${id}`)
  return s
}

describe.each(MODELS)('assembly of $id', (model) => {
  const spec = specFor(model.id)

  it('has a valid spec', () => {
    expect(validateAssemblySpec(model, spec)).toEqual([])
  })

  it('can be built part by part, every part snapping in, ending complete and verified', () => {
    const order = buildOrder(model, spec)
    expect(order).not.toBeNull()
    expect(order).toHaveLength(indexModel(model).parts.length - 1)

    let state = createAssembly(model, spec, 'scatter')
    for (const id of order ?? []) {
      const part = indexModel(model).byId.get(id) as PartDef
      state = setPose(state, id, homePose(part))
      expect(evaluatePlacement(model, spec, state, id).kind, id).toBe('snap')
      state = placePart(model, state, id)
    }
    const report = verifyAssembly(model, spec, state)
    expect(report.complete).toBe(true)
    expect(report.progress).toBe(1)
    expect(report.connectedMates).toBe(report.totalMates)
  })

  it('starts with only the anchor installed and every other part clear of every seat', () => {
    const state = createAssembly(model, spec, 'scatter')
    for (const p of indexModel(model).parts) {
      if (p.id === spec.anchor) expect(state.placed[p.id]).toBe(true)
      else {
        expect(state.placed[p.id], p.id).toBe(false)
        expect(evaluatePlacement(model, spec, state, p.id).kind, p.id).toBe('free')
      }
    }
    expect(verifyAssembly(model, spec, state).complete).toBe(false)
  })

  it('"assembled" mode is a complete, valid assembly', () => {
    expect(verifyAssembly(model, spec, createAssembly(model, spec, 'assembled')).complete).toBe(true)
  })
})

describe('placement rules (induction motor)', () => {
  const motor = getModel('induction-motor')!
  const spec = specFor('induction-motor')
  const at = (x: number, y: number, z: number): PartPose => ({ position: [x, y, z], delta: [0, 0, 0, 1] })
  const home = (id: string) => homePose(indexModel(motor).byId.get(id) as PartDef)

  function stateWith(placed: string[], poses: Record<string, PartPose> = {}) {
    let s = createAssembly(motor, spec, 'scatter')
    for (const id of placed) s = placePart(motor, s, id)
    for (const [id, pose] of Object.entries(poses)) s = setPose(s, id, pose)
    return s
  }

  it('snaps a part at its seat when its requirements are installed', () => {
    const s = stateWith(['stator_core', 'shaft'], { rotor_core: home('rotor_core') })
    expect(evaluatePlacement(motor, spec, s, 'rotor_core').kind).toBe('snap')
  })

  it('reports installation order when a required part is missing', () => {
    const s = stateWith([], { rotor_core: home('rotor_core') })
    const r = evaluatePlacement(motor, spec, s, 'rotor_core')
    expect(r).toMatchObject({ kind: 'order', missing: ['shaft'] })
    expect(describePlacement(r, motor, 'rotor_core')?.text).toMatch(/Install Shaft before the Rotor core/)
  })

  it('reports a misaligned part when it is at its seat but rotated', () => {
    const s = stateWith(['stator_core', 'shaft', 'cap_front'], {
      bearing_front: { ...home('bearing_front'), delta: quatFromAxisAngle([0, 0, 1], Math.PI / 2) },
    })
    expect(evaluatePlacement(motor, spec, s, 'bearing_front').kind).toBe('misaligned')
  })

  it('does not care how a round part is spun about its own axis', () => {
    const s = stateWith(['stator_core', 'shaft', 'cap_front'], {
      bearing_front: { ...home('bearing_front'), delta: quatFromAxisAngle([1, 0, 0], 1.3) }, // about its own axis (X)
    })
    expect(evaluatePlacement(motor, spec, s, 'bearing_front').kind).toBe('snap')
  })

  it('rejects the right kind of part at the wrong seat', () => {
    const s = stateWith(['stator_core', 'shaft', 'cap_front', 'cap_rear'], { bearing_front: at(-0.875, 0, 0) })
    const r = evaluatePlacement(motor, spec, s, 'bearing_front')
    expect(r).toMatchObject({ kind: 'wrong-location', belongsTo: 'bearing_rear' })
    expect(describePlacement(r, motor, 'bearing_front')?.text).toMatch(/This seat is for the Rear bearing/)
  })

  it('rejects a part whose attachment point cannot mate with the seat it is brought to', () => {
    const s = stateWith(['stator_core', 'shaft'], { terminal_box: at(-1.5, 0.1, 0) })
    const r = evaluatePlacement(motor, spec, s, 'terminal_box')
    expect(r).toMatchObject({ kind: 'incompatible', port: 'flat', other: 'shaft', otherPort: 'spigot' })
    expect(describePlacement(r, motor, 'terminal_box')?.text).toMatch(/cannot connect to Shaft/)
  })

  it('treats a part in open space as free, and an installed part as placed', () => {
    const s = stateWith([], { bearing_front: at(0, 3, 3) })
    expect(evaluatePlacement(motor, spec, s, 'bearing_front').kind).toBe('free')
    expect(describePlacement({ kind: 'free', posError: 3, angleError: 0 }, motor, 'bearing_front')).toBeNull()
    expect(evaluatePlacement(motor, spec, s, 'housing').kind).toBe('placed')
  })
})

describe('removing parts and verification (induction motor)', () => {
  const motor = getModel('induction-motor')!
  const spec = specFor('induction-motor')
  const built = (ids: string[]) => ids.reduce((s, id) => placePart(motor, s, id), createAssembly(motor, spec, 'scatter'))

  it('blocks removal while other installed parts depend on the part', () => {
    const s = built(['stator_core', 'shaft', 'rotor_core'])
    const blocked = checkDetach(motor, spec, s, 'shaft')
    expect(blocked).toEqual({ ok: false, reason: 'dependents', blockers: ['rotor_core'] })
    expect(describeDetach(blocked, motor, 'shaft')?.text).toMatch(/Remove Rotor core before taking out the Shaft/)
    expect(checkDetach(motor, spec, s, 'rotor_core')).toEqual({ ok: true })
  })

  it('never lets the anchor leave', () => {
    expect(checkDetach(motor, spec, built([]), 'housing')).toEqual({ ok: false, reason: 'anchor' })
  })

  it('detaching clears the installed flag but keeps the pose', () => {
    const s = built(['stator_core'])
    const next = detachPart(s, 'stator_core')
    expect(next.placed.stator_core).toBe(false)
    expect(next.poses.stator_core).toBe(s.poses.stator_core)
  })

  it('flags a part installed without its requirements', () => {
    const report = verifyAssembly(motor, spec, built(['rotor_core']))
    expect(report.complete).toBe(false)
    expect(report.violations.join()).toMatch(/Rotor core is installed but Shaft is missing/)
  })

  it('flags an installed part that is not at its seat', () => {
    let s = built(['stator_core'])
    s = setPose(s, 'stator_core', { position: [1, 0, 0], delta: [0, 0, 0, 1] })
    expect(verifyAssembly(motor, spec, s).violations.join()).toMatch(/not at its seat/)
  })

  it('lists what can be fitted next', () => {
    expect(nextInstallable(motor, spec, built([])).sort()).toEqual(['feet', 'stator_core', 'terminal_box'])
    expect(nextInstallable(motor, spec, built(['stator_core'])).sort()).toEqual(
      ['feet', 'shaft', 'terminal_box', 'winding_front', 'winding_rear'].sort(),
    )
  })

  it('derives requirements from mates and explicit "after" rules', () => {
    expect(requiresOf(spec, 'bearing_rear').sort()).toEqual(['cap_rear', 'shaft'])
    expect(requiresOf(spec, 'fan').sort()).toEqual(['bearing_rear', 'shaft'])
    expect(requiresOf(spec, 'shaft')).toEqual(['stator_core'])
  })
})

describe('spec validation catches mistakes', () => {
  const motor = getModel('induction-motor')!
  const clone = () => JSON.parse(JSON.stringify(specFor('induction-motor'))) as ReturnType<typeof specFor>

  it('incompatible port types', () => {
    const s = clone()
    s.mates[0].fit.port = 'bore'
    expect(validateAssemblySpec(motor, s).join()).toMatch(/cannot mate/)
  })

  it('a part with no requirement', () => {
    const s = clone()
    delete s.after?.shaft
    expect(validateAssemblySpec(motor, s).join()).toMatch(/"shaft" is not connected/)
  })

  it('circular dependencies', () => {
    const s = clone()
    s.after = { ...s.after, stator_core: ['rotor_core'] }
    expect(validateAssemblySpec(motor, s).join()).toMatch(/cannot be assembled in any order/)
  })

  it('a mating point that is not on the parts', () => {
    const s = clone()
    s.mates[0].at = [9, 9, 9]
    expect(validateAssemblySpec(motor, s).join()).toMatch(/mating point is not on/)
  })

  it('unknown parts and a dependent anchor', () => {
    const s = clone()
    s.mates.push({ id: 'ghost', base: { part: 'ghost', port: 'flat' }, fit: { part: 'feet', port: 'flat' }, kind: 'bolted' })
    s.after = { ...s.after, housing: ['feet'] }
    const text = validateAssemblySpec(motor, s).join()
    expect(text).toMatch(/unknown part "ghost"/)
    expect(text).toMatch(/Anchor "housing" must not depend/)
  })
})