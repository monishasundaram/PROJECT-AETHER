import type { ModelDef, PartDef, PartShape } from './schema'

const finite = (v: readonly number[]) => v.every(Number.isFinite)

function validateShape(id: string, s: PartShape): string[] {
  const bad = (msg: string) => [`Part "${id}": ${msg}`]
  switch (s.type) {
    case 'box':
      return s.size.every((n) => n > 0) && finite(s.size) ? [] : bad('box size must be positive')
    case 'cylinder':
      return s.radius > 0 && s.height > 0 ? [] : bad('cylinder radius and height must be positive')
    case 'tube':
      return s.innerRadius > 0 && s.outerRadius > s.innerRadius && s.height > 0
        ? []
        : bad('tube needs 0 < innerRadius < outerRadius and height > 0')
    case 'sphere':
      return s.radius > 0 ? [] : bad('sphere radius must be positive')
    case 'torus':
      return s.radius > 0 && s.tube > 0 ? [] : bad('torus radius and tube must be positive')
    case 'asset':
      return s.assetId.length > 0 &&
        Number.isInteger(s.meshIndex) &&
        s.meshIndex >= 0 &&
        finite(s.center) &&
        finite(s.scale) &&
        s.scale.every((n) => n !== 0) &&
        finite(s.size) &&
        s.size.every((n) => n >= 0)
        ? []
        : bad('asset parts need an asset id, a mesh index, finite non-zero scale and non-negative size')
  }
}

function validatePart(p: PartDef): string[] {
  const errors = validateShape(p.id, p.shape)
  if (!finite(p.position)) errors.push(`Part "${p.id}": position must be finite`)
  if (p.rotation && !finite(p.rotation)) errors.push(`Part "${p.id}": rotation must be finite`)
  if (!finite(p.explode.direction) || !(p.explode.distance >= 0)) {
    errors.push(`Part "${p.id}": explode needs a finite direction and distance >= 0`)
  }
  if (p.opacity !== undefined && !(p.opacity > 0 && p.opacity <= 1)) {
    errors.push(`Part "${p.id}": opacity must be in (0, 1]`)
  }
  return errors
}

/** Returns a list of human-readable problems. Empty = valid. */
export function validateModel(model: ModelDef): string[] {
  const errors: string[] = []

  const ids = new Set<string>()
  for (const c of model.components) {
    if (ids.has(c.id)) errors.push(`Duplicate component id "${c.id}"`)
    ids.add(c.id)
  }

  const roots = model.components.filter((c) => c.parentId === null)
  if (roots.length !== 1) errors.push(`Expected exactly one root component, found ${roots.length}`)

  const byId = new Map(model.components.map((c) => [c.id, c]))
  for (const c of model.components) {
    if (c.parentId !== null) {
      const parent = byId.get(c.parentId)
      if (!parent) errors.push(`"${c.id}" has unknown parent "${c.parentId}"`)
      else if (parent.kind !== 'assembly') errors.push(`"${c.id}" has a part as its parent ("${c.parentId}")`)
    }

    let cur: string | null = c.parentId
    let steps = 0
    while (cur !== null && steps <= model.components.length) {
      cur = byId.get(cur)?.parentId ?? null
      steps++
    }
    if (steps > model.components.length) errors.push(`Hierarchy cycle involving "${c.id}"`)

    if (c.kind === 'part') errors.push(...validatePart(c))
    else if (!model.components.some((o) => o.parentId === c.id)) errors.push(`Assembly "${c.id}" has no children`)
  }

  const seen = new Set<string>()
  for (const l of model.links) {
    if (byId.get(l.a)?.kind !== 'part') errors.push(`Link references unknown part "${l.a}"`)
    if (byId.get(l.b)?.kind !== 'part') errors.push(`Link references unknown part "${l.b}"`)
    if (l.a === l.b) errors.push(`Link connects "${l.a}" to itself`)
    const key = [l.a, l.b].sort().join('|')
    if (seen.has(key)) errors.push(`Duplicate link between "${l.a}" and "${l.b}"`)
    seen.add(key)
  }

  return errors
}