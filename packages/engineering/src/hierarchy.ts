import { isPart, type ComponentDef, type LinkKind, type ModelDef, type PartDef } from './schema'

export interface ModelIndex {
  byId: Map<string, ComponentDef>
  /** parentId → child ids in definition order. */
  children: Map<string, string[]>
  parts: PartDef[]
  rootId: string
  /** id → [parent, grandparent, …, root]. */
  ancestors: Map<string, string[]>
}

const cache = new WeakMap<ModelDef, ModelIndex>()

/** Assumes a valid model (see validateModel). Memoized per model object. */
export function indexModel(model: ModelDef): ModelIndex {
  const hit = cache.get(model)
  if (hit) return hit

  const byId = new Map<string, ComponentDef>()
  const children = new Map<string, string[]>()
  let rootId = ''
  for (const c of model.components) {
    byId.set(c.id, c)
    if (c.parentId === null) rootId = c.id
    else {
      const list = children.get(c.parentId)
      if (list) list.push(c.id)
      else children.set(c.parentId, [c.id])
    }
  }

  const ancestors = new Map<string, string[]>()
  for (const c of model.components) {
    const chain: string[] = []
    let cur = c.parentId
    let guard = model.components.length
    while (cur !== null && guard-- > 0) {
      chain.push(cur)
      cur = byId.get(cur)?.parentId ?? null
    }
    ancestors.set(c.id, chain)
  }

  const index: ModelIndex = { byId, children, parts: model.components.filter(isPart), rootId, ancestors }
  cache.set(model, index)
  return index
}

/** True if `id` is `nodeId` or sits anywhere beneath it. */
export function isWithin(index: ModelIndex, id: string, nodeId: string): boolean {
  return id === nodeId || (index.ancestors.get(id)?.includes(nodeId) ?? false)
}

export function leafIdsWithin(index: ModelIndex, nodeId: string): string[] {
  return index.parts.filter((p) => isWithin(index, p.id, nodeId)).map((p) => p.id)
}

export interface Connection {
  /** The part inside the queried node. */
  self: string
  /** The part on the other end of the link. */
  other: string
  kind: LinkKind
  note?: string
}

/**
 * Connections that leave a node. For a part: its own links.
 * For an assembly: links that cross its boundary (internal links are excluded).
 */
export function connectionsOf(model: ModelDef, id: string): Connection[] {
  const inside = new Set(leafIdsWithin(indexModel(model), id))
  const out: Connection[] = []
  for (const l of model.links) {
    const aIn = inside.has(l.a)
    const bIn = inside.has(l.b)
    if (aIn === bIn) continue
    out.push(
      aIn
        ? { self: l.a, other: l.b, kind: l.kind, note: l.note }
        : { self: l.b, other: l.a, kind: l.kind, note: l.note },
    )
  }
  return out
}