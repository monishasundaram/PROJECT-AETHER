export const GLB_LIMITS = {
  maxFileBytes: 40 * 1024 * 1024,
  maxNodes: 2000,
  maxDepth: 32,
  maxParts: 120,
  maxTriangles: 250_000,
} as const

/** Imported models are scaled so their largest side is this many units. */
export const TARGET_MODEL_SIZE = 3