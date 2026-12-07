import { Color, type Material } from 'three'

export interface PartLook {
  /** 0 = normal. Above a small threshold the part is lit cyan. */
  glow: number
  /** 1 = as authored. Lower values fade the part (inspection dims everything except the selection). */
  opacity: number
}

const CYAN = new Color('#22d3ee')
const GLOW_THRESHOLD = 0.05
const BASE_KEY = 'aetherBase'

type WithEmissive = Material & { emissive: Color; emissiveIntensity: number }
type WithColor = Material & { color: Color }
const hasEmissive = (m: Material): m is WithEmissive => (m as Partial<WithEmissive>).emissive instanceof Color
const hasColor = (m: Material): m is WithColor => (m as Partial<WithColor>).color instanceof Color

interface Base {
  opacity: number
  transparent: boolean
  depthWrite: boolean
  emissive?: Color
  emissiveIntensity?: number
  color?: Color
}

/** The material's look as authored, captured the first time we touch it. */
function baseOf(m: Material): Base {
  const existing = m.userData[BASE_KEY] as Base | undefined
  if (existing) return existing
  const base: Base = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite }
  if (hasEmissive(m)) {
    base.emissive = m.emissive.clone()
    base.emissiveIntensity = m.emissiveIntensity
  } else if (hasColor(m)) {
    base.color = m.color.clone()
  }
  m.userData[BASE_KEY] = base
  return base
}

/** Applies a highlight and fade on top of the authored look, and fully restores it when the look is neutral. */
export function applyLook(materials: readonly Material[], look: PartLook): void {
  const lit = look.glow > GLOW_THRESHOLD
  for (const m of materials) {
    const base = baseOf(m)

    if (hasEmissive(m) && base.emissive) {
      if (lit) {
        m.emissive.copy(CYAN)
        m.emissiveIntensity = look.glow
      } else {
        m.emissive.copy(base.emissive)
        m.emissiveIntensity = base.emissiveIntensity ?? 1
      }
    } else if (hasColor(m) && base.color) {
      // Unlit materials have no emissive channel, so tint the colour instead.
      m.color.copy(base.color)
      if (lit) m.color.lerp(CYAN, Math.min(0.6, look.glow))
    }

    const opacity = Math.min(base.opacity, look.opacity)
    m.opacity = opacity
    m.transparent = base.transparent || opacity < 1
    m.depthWrite = base.depthWrite && opacity >= 1
  }
}