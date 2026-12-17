import { Box3, type Material, type Mesh, type Object3D } from 'three'

const tmp = new Box3()

/** Overlays (ghost outlines, markers) draw without depth testing. They are not part of the object. */
const isSolid = (m: Material | Material[]): boolean => (Array.isArray(m) ? m.every((x) => x.depthTest !== false) : m.depthTest !== false)

/** Adds the world-space bounds of every visible solid mesh under `root` to `into`. Returns whether anything was added. */
export function expandBySolids(root: Object3D, into: Box3): boolean {
  let added = false
  root.traverseVisible((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh || !isSolid(mesh.material)) return
    const geometry = mesh.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) return
    tmp.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
    into.union(tmp)
    added = true
  })
  return added
}

/** The bounds of a whole scene object. `out` is overwritten. Returns false when there is nothing solid to measure. */
export function objectBounds(group: Object3D, out: Box3): boolean {
  group.updateWorldMatrix(true, true) // the renderer updates matrices after we run, so do it now
  out.makeEmpty()
  return expandBySolids(group, out)
}

/** The bounds of the parts with these ids (found through the `partId` each part carries). `out` is overwritten. */
export function partsBounds(group: Object3D, ids: ReadonlySet<string>, out: Box3): boolean {
  group.updateWorldMatrix(true, true)
  out.makeEmpty()
  let found = false
  const visit = (o: Object3D): void => {
    const id: unknown = o.userData.partId
    if (typeof id === 'string' && ids.has(id)) {
      if (expandBySolids(o, out)) found = true
      return
    }
    for (const child of o.children) visit(child)
  }
  visit(group)
  return found
}