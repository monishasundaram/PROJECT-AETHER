import { Vector4, type Box3, type Camera } from 'three'
import { clamp } from '../math'

export interface ScreenRect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Viewport {
  width: number
  height: number
}

const corner = new Vector4()

/**
 * The screen rectangle (in pixels, y down) around a world-space box, or null if it should not be drawn:
 * empty, off screen, or reaching behind the camera. Call camera.updateMatrixWorld() first.
 */
export function projectBox(box: Box3, camera: Camera, width: number, height: number, pad = 0): ScreenRect | null {
  if (box.isEmpty() || !(width > 0) || !(height > 0)) return null

  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (let i = 0; i < 8; i++) {
    corner
      .set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1)
      .applyMatrix4(camera.matrixWorldInverse)
      .applyMatrix4(camera.projectionMatrix)
    if (!(corner.w > 1e-6)) return null // a corner is behind the camera
    const x = ((corner.x / corner.w) * 0.5 + 0.5) * width
    const y = (1 - ((corner.y / corner.w) * 0.5 + 0.5)) * height
    if (x < left) left = x
    if (x > right) right = x
    if (y < top) top = y
    if (y > bottom) bottom = y
  }
  if (![left, top, right, bottom].every(Number.isFinite)) return null
  if (right < 0 || bottom < 0 || left > width || top > height) return null
  return { left: left - pad, top: top - pad, right: right + pad, bottom: bottom + pad }
}

/** Glides one rectangle toward another. The speed does not depend on the frame rate. */
export function smoothRect(prev: ScreenRect | null, next: ScreenRect, dt: number, rate = 20): ScreenRect {
  if (!prev) return { ...next }
  if (!(dt > 0)) return prev
  const k = 1 - Math.exp(-rate * Math.min(dt, 0.1)) // a long stall does not make it jump
  return {
    left: prev.left + (next.left - prev.left) * k,
    top: prev.top + (next.top - prev.top) * k,
    right: prev.right + (next.right - prev.right) * k,
    bottom: prev.bottom + (next.bottom - prev.bottom) * k,
  }
}

/** Where a label goes: above the box if there is room, otherwise below, always inside the view. */
export function labelPosition(
  rect: ScreenRect,
  viewport: Viewport,
  label: { width: number; height: number },
  gap = 8,
): { x: number; y: number; below: boolean } {
  const above = rect.top - label.height - gap
  const below = above < 4
  const y = clamp(below ? rect.bottom + gap : above, 4, viewport.height - label.height - 4)
  const x = clamp(rect.left, 4, viewport.width - label.width - 4)
  return { x, y, below }
}