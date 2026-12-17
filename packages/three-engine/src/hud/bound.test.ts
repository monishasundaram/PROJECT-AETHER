import { Box3, BoxGeometry, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { objectBounds, partsBounds } from './bounds'

const solid = (x = 0) => {
  const m = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial())
  m.position.x = x
  return m
}

describe('objectBounds', () => {
  it('measures solid meshes in world space, including the group\'s own transform', () => {
    const g = new Group()
    g.position.set(0, 1, 0)
    g.scale.setScalar(2)
    g.add(solid(3))
    const out = new Box3()
    expect(objectBounds(g, out)).toBe(true)
    expect(out.min.toArray()).toEqual([4, -1, -2])
    expect(out.max.toArray()).toEqual([8, 3, 2])
  })

  it('ignores overlays, hidden meshes and lines', () => {
    const g = new Group()
    g.add(solid(0))
    const ghost = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial({ depthTest: false }))
    ghost.position.x = 50
    const hidden = solid(80)
    hidden.visible = false
    const line = new Line(new BoxGeometry(2, 2, 2), new LineBasicMaterial())
    line.position.x = -60
    g.add(ghost, hidden, line)

    const out = new Box3()
    expect(objectBounds(g, out)).toBe(true)
    expect(out.min.x).toBe(-1)
    expect(out.max.x).toBe(1)
  })

  it('returns false for nothing solid, and forgets what was in the box before', () => {
    const out = new Box3().set(solid(5).position.clone(), solid(9).position.clone())
    const empty = new Group()
    expect(objectBounds(empty, out)).toBe(false)
    expect(out.isEmpty()).toBe(true)
  })
})

describe('partsBounds', () => {
  function build() {
    const group = new Group()
    const a = solid(0)
    a.userData.partId = 'a'
    const wrapper = new Group() // like the node that positions a part
    wrapper.position.y = 5
    wrapper.add(a)
    const b = new Group() // a part made of a group, like an imported one
    b.userData.partId = 'b'
    b.position.x = 10
    b.add(solid(0))
    group.add(wrapper, b)
    return group
  }

  it('measures one part, wherever it is in the tree', () => {
    const out = new Box3()
    expect(partsBounds(build(), new Set(['a']), out)).toBe(true)
    expect(out.min.toArray()).toEqual([-1, 4, -1])
    expect(out.max.toArray()).toEqual([1, 6, 1])
  })

  it('combines several parts', () => {
    const out = new Box3()
    expect(partsBounds(build(), new Set(['a', 'b']), out)).toBe(true)
    expect(out.min.x).toBe(-1)
    expect(out.max.x).toBe(11)
  })

  it('returns false for parts that are not there', () => {
    const out = new Box3()
    expect(partsBounds(build(), new Set(['zzz']), out)).toBe(false)
    expect(out.isEmpty()).toBe(true)
  })
})