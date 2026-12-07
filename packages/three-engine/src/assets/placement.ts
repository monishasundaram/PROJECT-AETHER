import type { AssetShape, Vec3 } from '@aether/engineering'

export interface AssetPlacement {
  /** Position of the loaded mesh inside its part group. */
  position: Vec3
  /** Scale of the loaded mesh. A negative component means a mirrored part. */
  scale: Vec3
}

const neg = (n: number): number => (n === 0 ? 0 : -n) // avoids -0

/**
 * A part group sits at the part's position (the centre of its bounding box) with the part's rotation.
 * The mesh inside is scaled, then shifted so the centre of its bounding box lands on the group's origin.
 */
export function assetPlacement(shape: AssetShape): AssetPlacement {
  const [sx, sy, sz] = shape.scale
  const [cx, cy, cz] = shape.center
  return { scale: [sx, sy, sz], position: [neg(sx * cx), neg(sy * cy), neg(sz * cz)] }
}