import type { Material, Mesh, Object3D } from 'three'

export interface PartInstance {
  root: Object3D
  /** This instance's own materials, for the highlight and dimming code. */
  materials: Material[]
  /** Frees the instance's own materials. Geometry and textures belong to the asset and are not touched. */
  dispose(): void
}

/** A copy of a template for one part. Geometry is shared, materials are cloned so parts can be lit independently. */
export function instantiate(template: Object3D): PartInstance {
  const root = template.clone(true)
  const materials: Material[] = []
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => {
        const copy = m.clone()
        materials.push(copy)
        return copy
      })
    } else {
      const copy = mesh.material.clone()
      materials.push(copy)
      mesh.material = copy
    }
  })
  return { root, materials, dispose: () => materials.forEach((m) => m.dispose()) }
}