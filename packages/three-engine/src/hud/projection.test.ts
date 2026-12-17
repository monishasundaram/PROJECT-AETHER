import { Box3, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { labelPosition, projectBox, smoothRect, type ScreenRect } from './projection'

const W = 1500
const H = 1000
const camera = () => {
  const c = new PerspectiveCamera(50, 1.5, 0.1, 100)
  c.position.set(0, 0, 10)
  c.lookAt(0, 0, 0)
  c.updateMatrixWorld()
  return c
}
const box = (min: [number, number, number], max: [number, number, number]) => new Box3(new Vector3(...min), new Vector3(...max))

describe('projectBox', () => {
  it('centres a centred box on the view, sized by its nearest face', () => {
    const c = camera()
    const rect = projectBox(box([-1, -1, -1], [1, 1, 1]), c, W, H)!
    expect((rect.left + rect.right) / 2).toBeCloseTo(W / 2, 6)
    expect((rect.top + rect.bottom) / 2).toBeCloseTo(H / 2, 6)
    const nearTopLeft = new Vector3(-1, 1, 1).project(c)
    expect(rect.left).toBeCloseTo((nearTopLeft.x * 0.5 + 0.5) * W, 6)
    expect(rect.top).toBeCloseTo((1 - (nearTopLeft.y * 0.5 + 0.5)) * H, 6)
  })

  it('adds padding on every side', () => {
    const plain = projectBox(box([-1, -1, -1], [1, 1, 1]), camera(), W, H)!
    const padded = projectBox(box([-1, -1, -1], [1, 1, 1]), camera(), W, H, 10)!
    expect(padded.left).toBeCloseTo(plain.left - 10, 9)
    expect(padded.right).toBeCloseTo(plain.right + 10, 9)
    expect(padded.top).toBeCloseTo(plain.top - 10, 9)
    expect(padded.bottom).toBeCloseTo(plain.bottom + 10, 9)
  })

  it('follows the box: right of the view when the box is to the right, smaller when farther away', () => {
    const c = camera()
    const centre = projectBox(box([-1, -1, -1], [1, 1, 1]), c, W, H)!
    const right = projectBox(box([2, -1, -1], [4, 1, 1]), c, W, H)!
    const far = projectBox(box([-1, -1, -9], [1, 1, -7]), c, W, H)!
    expect(right.left).toBeGreaterThan(centre.right)
    expect(far.right - far.left).toBeLessThan(centre.right - centre.left)
  })

  it('returns null when it should not be drawn', () => {
    const c = camera()
    expect(projectBox(box([-1, -1, 20], [1, 1, 22]), c, W, H)).toBeNull() // behind the camera
    expect(projectBox(box([-1, -1, 5], [1, 1, 15]), c, W, H)).toBeNull() // reaches behind the camera
    expect(projectBox(box([100, -1, -1], [102, 1, 1]), c, W, H)).toBeNull() // far off to the side
    expect(projectBox(new Box3(), c, W, H)).toBeNull()
    expect(projectBox(box([-1, -1, -1], [1, 1, 1]), c, 0, H)).toBeNull()
    expect(projectBox(box([-1, -1, -1], [1, 1, 1]), c, W, Number.NaN)).toBeNull()
  })

  it('keeps a box that is only partly on screen', () => {
    const rect = projectBox(box([0, -1, -1], [100, 1, 1]), camera(), W, H)!
    expect(rect.left).toBeLessThan(W)
    expect(rect.right).toBeGreaterThan(W)
  })
})

describe('smoothRect', () => {
  const a: ScreenRect = { left: 0, top: 0, right: 10, bottom: 10 }
  const b: ScreenRect = { left: 100, top: 50, right: 110, bottom: 60 }

  it('starts from the target, and returns a copy', () => {
    const first = smoothRect(null, b, 0.016)
    expect(first).toEqual(b)
    expect(first).not.toBe(b)
  })

  it('moves a fraction of the way, independent of the frame rate', () => {
    expect(smoothRect(a, b, 0.05).left).toBeCloseTo(100 * (1 - Math.exp(-1)), 9)
    const whole = smoothRect(a, b, 0.04)
    const half = smoothRect(smoothRect(a, b, 0.02), b, 0.02)
    expect(half.left).toBeCloseTo(whole.left, 9)
    expect(half.bottom).toBeCloseTo(whole.bottom, 9)
  })

  it('does not jump after a stall, and holds still for zero or negative time', () => {
    expect(smoothRect(a, b, 5).left).toBeCloseTo(100 * (1 - Math.exp(-2)), 9)
    expect(smoothRect(a, b, 0)).toBe(a)
    expect(smoothRect(a, b, -1)).toBe(a)
  })
})

describe('labelPosition', () => {
  const view = { width: 1500, height: 1000 }
  const label = { width: 100, height: 40 }
  const rect = (left: number, top: number): ScreenRect => ({ left, top, right: left + 200, bottom: top + 200 })

  it('sits above the box when there is room', () => {
    expect(labelPosition(rect(300, 300), view, label)).toEqual({ x: 300, y: 252, below: false })
  })

  it('moves below the box when there is no room above', () => {
    expect(labelPosition(rect(300, 20), view, label)).toEqual({ x: 300, y: 228, below: true })
  })

  it('stays inside the view', () => {
    expect(labelPosition(rect(1480, 300), view, label).x).toBe(1396)
    expect(labelPosition(rect(-50, 300), view, label).x).toBe(4)
    expect(labelPosition(rect(300, 990), view, label).y).toBe(956)
  })
})