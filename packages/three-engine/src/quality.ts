export type GraphicsQuality = 'low' | 'medium' | 'high'

export interface QualityProfile {
  /** [min, max] device pixel ratio. A lower cap means fewer pixels to shade. */
  dpr: [number, number]
  antialias: boolean
}

export const QUALITY_PROFILES: Record<GraphicsQuality, QualityProfile> = {
  low: { dpr: [1, 1], antialias: false },
  medium: { dpr: [1, 1.5], antialias: true },
  high: { dpr: [1, 2], antialias: true },
}