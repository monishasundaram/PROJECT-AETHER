import { indexModel } from '../hierarchy'
import type { ModelDef, PartDef } from '../schema'
import { boundingRadius, buildOrder, distance3, matePoint, portsCompatible, requiresOf, type AssemblySpec } from './spec'

/** How far a mating point may sit outside a part's bounding sphere before it's considered a typo. */
const SLACK = 0.15

/** Returns human-readable problems with an assembly spec. Empty = valid. */
export function validateAssemblySpec(model: ModelDef, spec: AssemblySpec): string[] {
  const errors: string[] = []
  const index = indexModel(model)
  const part = (id: string): PartDef | undefined => {
    const c = index.byId.get(id)
    return c && c.kind === 'part' ? c : undefined
  }

  if (spec.modelId !== model.id) errors.push(`Spec is for "${spec.modelId}", not "${model.id}"`)
  if (!part(spec.anchor)) errors.push(`Anchor "${spec.anchor}" is not a part of the model`)

  const seen = new Set<string>()
  for (const m of spec.mates) {
    if (seen.has(m.id)) errors.push(`Duplicate mate id "${m.id}"`)
    seen.add(m.id)

    const base = part(m.base.part)
    const fit = part(m.fit.part)
    if (!base) errors.push(`Mate "${m.id}" references unknown part "${m.base.part}"`)
    if (!fit) errors.push(`Mate "${m.id}" references unknown part "${m.fit.part}"`)
    if (m.base.part === m.fit.part) errors.push(`Mate "${m.id}" connects a part to itself`)
    if (!portsCompatible(m.base.port, m.fit.port)) {
      errors.push(`Mate "${m.id}": ${m.base.port} cannot mate with ${m.fit.port}`)
    }

    if (base && fit) {
      const at = matePoint(model, m)
      for (const p of [base, fit]) {
        if (distance3(at, p.position) > boundingRadius(p.shape) + SLACK) {
          errors.push(`Mate "${m.id}": mating point is not on "${p.id}"`)
        }
      }
    }
  }

  for (const [id, deps] of Object.entries(spec.after ?? {})) {
    if (!part(id)) errors.push(`"after" references unknown part "${id}"`)
    for (const d of deps) {
      if (!part(d)) errors.push(`"after" references unknown part "${d}"`)
      if (d === id) errors.push(`"${id}" cannot be installed after itself`)
    }
  }

  if (requiresOf(spec, spec.anchor).length > 0) errors.push(`Anchor "${spec.anchor}" must not depend on other parts`)
  for (const p of index.parts) {
    if (p.id !== spec.anchor && requiresOf(spec, p.id).length === 0) {
      errors.push(`Part "${p.id}" is not connected to the assembly`)
    }
  }
  if (buildOrder(model, spec) === null) {
    errors.push('The parts cannot be assembled in any order (circular or unsatisfiable dependencies)')
  }
  return errors
}