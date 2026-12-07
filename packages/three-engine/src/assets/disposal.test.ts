import { BoxGeometry, DataTexture, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { collectResources, disposeObjects, disposeUnshared } from './disposal'

function meshWith(material: MeshStandardMaterial, geometry = new BoxGeometry()) {
  const group = new Group()
  group.add(new Mesh(geometry, material))
  return { group, geometry, material }
}
const texture = () => new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)

const spyOn = (target: { addEventListener: (type: 'dispose', fn: () => void) => void }) => {
  const fn = vi.fn()
  target.addEventListener('dispose', fn)
  return fn
}

describe('disposal', () => {
  it('collects each geometry, material and texture once', () => {
    const shared = new MeshStandardMaterial({ map: texture() })
    const a = meshWith(shared)
    const b = meshWith(shared)
    const r = collectResources([a.group, b.group])
    expect(r.geometries.size).toBe(2)
    expect(r.materials.size).toBe(1)
    expect(r.textures.size).toBe(1)
  })

  it('frees geometry, materials and their textures', () => {
    const map = texture()
    const m = meshWith(new MeshStandardMaterial({ map }))
    const g = spyOn(m.geometry)
    const mat = spyOn(m.material)
    const tex = spyOn(map)
    disposeObjects([m.group])
    expect([g, mat, tex].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  })

  it('disposeUnshared frees what only the unused roots use, and spares anything the kept roots share', () => {
    const shared = new MeshStandardMaterial({ map: texture() })
    const kept = meshWith(shared)
    const unused = meshWith(shared)
    const onlyHere = meshWith(new MeshStandardMaterial())
    const sharedSpy = spyOn(shared)
    const unusedGeometry = spyOn(unused.geometry)
    const ownMaterial = spyOn(onlyHere.material)
    const keptGeometry = spyOn(kept.geometry)

    disposeUnshared([unused.group, onlyHere.group], [kept.group])

    expect(unusedGeometry).toHaveBeenCalledTimes(1)
    expect(ownMaterial).toHaveBeenCalledTimes(1)
    expect(sharedSpy).not.toHaveBeenCalled()
    expect(keptGeometry).not.toHaveBeenCalled()
  })
})