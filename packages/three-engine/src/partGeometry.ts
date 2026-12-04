import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three'
import type { PartShape } from '@aether/engineering'

function buildTube(outerRadius: number, innerRadius: number, height: number): BufferGeometry {
  const ring = new Shape()
  ring.absarc(0, 0, outerRadius, 0, Math.PI * 2, false)
  const hole = new Path()
  hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true)
  ring.holes.push(hole)

  const geometry = new ExtrudeGeometry(ring, { depth: height, bevelEnabled: false, curveSegments: 40, steps: 1 })
  geometry.translate(0, 0, -height / 2) // center on the extrusion axis
  geometry.rotateX(-Math.PI / 2) // extrusion axis Z → Y, matching cylinders
  return geometry
}

/** One geometry per part. Callers own it and must dispose it. */
export function buildPartGeometry(shape: PartShape): BufferGeometry {
  switch (shape.type) {
    case 'box':
      return new BoxGeometry(shape.size[0], shape.size[1], shape.size[2])
    case 'cylinder':
      return new CylinderGeometry(shape.radius, shape.radius, shape.height, 32)
    case 'tube':
      return buildTube(shape.outerRadius, shape.innerRadius, shape.height)
    case 'sphere':
      return new SphereGeometry(shape.radius, 32, 24)
    case 'torus':
      return new TorusGeometry(shape.radius, shape.tube, 16, 48)
      case 'asset':
      // The real mesh is rendered from the loaded file. This box is only a placeholder of the same size.
      return new BoxGeometry(Math.max(shape.size[0], 1e-3), Math.max(shape.size[1], 1e-3), Math.max(shape.size[2], 1e-3))
  }
}