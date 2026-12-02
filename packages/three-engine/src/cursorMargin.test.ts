import { afterEach, describe, expect, it } from 'vitest'
import { CURSOR_MARGIN, getCursorMargin, mapCursor, setCursorMargin } from './math'

afterEach(() => setCursorMargin(CURSOR_MARGIN))

describe('cursor margin setting', () => {
  it('zero margin maps the frame one-to-one', () => {
    setCursorMargin(0)
    expect(mapCursor({ x: 0.3, y: 0.7 }).x).toBeCloseTo(0.3, 9)
    expect(mapCursor({ x: 0.3, y: 0.7 }).y).toBeCloseTo(0.7, 9)
  })

  it('a larger margin reaches the edges with less hand travel', () => {
    setCursorMargin(0.2)
    expect(mapCursor({ x: 0.2, y: 0.5 }).x).toBe(0)
    expect(mapCursor({ x: 0.8, y: 0.5 }).x).toBe(1)
  })

  it('clamps absurd values', () => {
    setCursorMargin(5)
    expect(getCursorMargin()).toBe(0.25)
    setCursorMargin(-1)
    expect(getCursorMargin()).toBe(0)
  })
})