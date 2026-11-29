import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { buildPartGeometry } from './partGeometry'

function size(g: BufferGeometry): [number, number, number] {
  g.computeBoundingBox()
  const b = g.boundingBox!
  return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]
}

describe('buildPartGeometry', () => {
  it('builds a tube with its axis along Y and the requested dimensions', () => {
    const [x, y, z] = size(buildPartGeometry({ type: 'tube', outerRadius: 0.6, innerRadius: 0.3, height: 0.5 }))
    expect(x).toBeCloseTo(1.2, 3)
    expect(y).toBeCloseTo(0.5, 3)
    expect(z).toBeCloseTo(1.2, 3)
  })

  it('centers the tube on the origin', () => {
    const g = buildPartGeometry({ type: 'tube', outerRadius: 1, innerRadius: 0.5, height: 2 })
    g.computeBoundingBox()
    expect(g.boundingBox!.min.y).toBeCloseTo(-1, 3)
    expect(g.boundingBox!.max.y).toBeCloseTo(1, 3)
  })

  it('has a real hole: vertices exist on the inner wall', () => {
    const g = buildPartGeometry({ type: 'tube', outerRadius: 1, innerRadius: 0.5, height: 1 })
    const pos = g.getAttribute('position')
    let innerVertices = 0
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(Math.hypot(pos.getX(i), pos.getZ(i)) - 0.5) < 1e-6) innerVertices++
    }
    expect(innerVertices).toBeGreaterThan(50)
  })

  it('builds the other primitives with the requested dimensions', () => {
    expect(size(buildPartGeometry({ type: 'box', size: [1, 2, 3] }))).toEqual([1, 2, 3])
    const [, cy] = size(buildPartGeometry({ type: 'cylinder', radius: 0.5, height: 2 }))
    expect(cy).toBeCloseTo(2, 6)
    const [sx] = size(buildPartGeometry({ type: 'sphere', radius: 0.5 }))
    expect(sx).toBeCloseTo(1, 3)
    const [tx] = size(buildPartGeometry({ type: 'torus', radius: 1, tube: 0.25 }))
    expect(tx).toBeCloseTo(2.5, 3)
  })
})