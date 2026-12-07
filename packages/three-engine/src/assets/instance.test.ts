import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { instantiate } from './instance'

function template() {
  const geometry = new BoxGeometry()
  const material = new MeshStandardMaterial({ color: '#ff0000', metalness: 0.7 })
  const group = new Group()
  group.add(new Mesh(geometry, material))
  return { group, geometry, material }
}

describe('instantiate', () => {
  it('shares geometry but gives each instance its own materials', () => {
    const t = template()
    const a = instantiate(t.group)
    const b = instantiate(t.group)
    const meshA = a.root.children[0] as Mesh
    const meshB = b.root.children[0] as Mesh

    expect(a.root).not.toBe(t.group)
    expect(meshA.geometry).toBe(t.geometry)
    expect(meshA.material).not.toBe(t.material)
    expect(meshA.material).not.toBe(meshB.material)
    expect((meshA.material as MeshStandardMaterial).color.getHexString()).toBe('ff0000')
    expect((meshA.material as MeshStandardMaterial).metalness).toBe(0.7)
    expect(a.materials).toEqual([meshA.material])
  })

  it('changing one instance leaves the template and the others alone', () => {
    const t = template()
    const a = instantiate(t.group)
    const b = instantiate(t.group)
    ;(a.materials[0] as MeshStandardMaterial).emissiveIntensity = 0.9
    expect(t.material.emissiveIntensity).toBe(1)
    expect((b.materials[0] as MeshStandardMaterial).emissiveIntensity).toBe(1)
  })

  it('dispose frees only the instance materials', () => {
    const t = template()
    const instance = instantiate(t.group)
    const geometry = vi.fn()
    const templateMaterial = vi.fn()
    const ownMaterial = vi.fn()
    t.geometry.addEventListener('dispose', geometry)
    t.material.addEventListener('dispose', templateMaterial)
    instance.materials[0].addEventListener('dispose', ownMaterial)

    instance.dispose()
    expect(ownMaterial).toHaveBeenCalledTimes(1)
    expect(geometry).not.toHaveBeenCalled()
    expect(templateMaterial).not.toHaveBeenCalled()
  })

  it('handles a template with several meshes', () => {
    const group = new Group()
    group.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()), new Mesh(new BoxGeometry(), new MeshStandardMaterial()))
    expect(instantiate(group).materials).toHaveLength(2)
  })
})