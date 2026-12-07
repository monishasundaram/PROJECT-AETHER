import { Texture, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three'

export interface Resources {
  geometries: Set<BufferGeometry>
  materials: Set<Material>
  textures: Set<Texture>
}

/** Every geometry, material and texture used by the meshes under these roots, each listed once. */
export function collectResources(roots: Iterable<Object3D>): Resources {
  const r: Resources = { geometries: new Set(), materials: new Set(), textures: new Set() }
  for (const root of roots) {
    root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      r.geometries.add(mesh.geometry)
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        r.materials.add(m)
        for (const value of Object.values(m)) if (value instanceof Texture) r.textures.add(value)
      }
    })
  }
  return r
}

export function disposeResources(r: Resources): void {
  r.geometries.forEach((g) => g.dispose())
  r.materials.forEach((m) => m.dispose())
  r.textures.forEach((t) => {
    const image: unknown = t.image
    t.dispose()
    // Decoded images from the loader are ImageBitmaps; closing them frees their memory right away.
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close()
  })
}

export function disposeObjects(roots: Iterable<Object3D>): void {
  disposeResources(collectResources(roots))
}

/** Frees what only `unused` uses. Anything also used by `kept` (a shared material, say) is left alone. */
export function disposeUnshared(unused: Iterable<Object3D>, kept: Iterable<Object3D>): void {
  const keep = collectResources(kept)
  const drop = collectResources(unused)
  keep.geometries.forEach((g) => drop.geometries.delete(g))
  keep.materials.forEach((m) => drop.materials.delete(m))
  keep.textures.forEach((t) => drop.textures.delete(t))
  disposeResources(drop)
}