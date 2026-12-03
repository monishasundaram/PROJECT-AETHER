import type { Quality } from './settings'

export interface AutoQualityConfig {
  /** Render FPS below this counts as "struggling". */
  lowFps: number
  /** Consecutive one-second samples below lowFps before stepping down. */
  lowSeconds: number
  /** Samples to ignore at the start and after each change, while the scene settles. */
  warmupSeconds: number
}

export const DEFAULT_AUTO_QUALITY: AutoQualityConfig = { lowFps: 22, lowSeconds: 8, warmupSeconds: 5 }

const ORDER: readonly Quality[] = ['low', 'medium', 'high']

/** One step down, or null when already at the lowest. */
export function lowerQuality(q: Quality): Quality | null {
  const i = ORDER.indexOf(q)
  return i > 0 ? ORDER[i - 1] : null
}

export class AutoQuality {
  private streak = 0
  private warmup = 0

  constructor(private readonly config: AutoQualityConfig = DEFAULT_AUTO_QUALITY) {}

  /**
   * Feed one render-FPS sample per second. Returns the quality to switch to, or null.
   * An FPS of 0 (or NaN) means "no measurement" and breaks any streak.
   */
  update(fps: number, current: Quality): Quality | null {
    if (!(fps > 0)) {
      this.streak = 0
      return null
    }
    if (this.warmup < this.config.warmupSeconds) {
      this.warmup++
      this.streak = 0
      return null
    }
    if (fps >= this.config.lowFps) {
      this.streak = 0
      return null
    }
    this.streak++
    if (this.streak < this.config.lowSeconds) return null

    this.streak = 0
    this.warmup = 0 // let the scene settle after the switch (the 3D view restarts)
    return lowerQuality(current)
  }

  reset() {
    this.streak = 0
    this.warmup = 0
  }
}