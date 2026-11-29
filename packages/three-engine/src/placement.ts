import type { Vec3 } from './types'

/** [x, z] positions on the floor. Front row first. */
const SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [-6, 0],
  [6, 0],
  [0, -6],
  [-6, -6],
  [6, -6],
]
const MIN_GAP = 4

/** First floor slot not already occupied. Falls back to the center when all are busy. */
export function nextFreePosition(existing: Vec3[], restY: number): Vec3 {
  for (const [x, z] of SLOTS) {
    if (!existing.some((p) => Math.hypot(p[0] - x, p[2] - z) < MIN_GAP)) return [x, restY, z]
  }
  return [0, restY, 0]
}