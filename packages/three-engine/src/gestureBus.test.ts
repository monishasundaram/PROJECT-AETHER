import { describe, expect, it } from 'vitest'
import type { GestureEvent, GestureFrame } from '@aether/gestures'
import type { TrackedHand } from '@aether/shared'
import { GestureBus } from './gestureBus'

const frame = (events: GestureEvent[] = []): GestureFrame => ({
  t: 0,
  state: 'idle',
  primary: null,
  cursor: null,
  motion: { move: { x: 0, y: 0 }, depth: 0, rotate: 0, zoom: 0 },
  events,
  hands: {},
})

describe('GestureBus', () => {
  it('delivers frames in order and empties on drain', () => {
    const bus = new GestureBus()
    const a = frame()
    const b = frame()
    bus.publish(a)
    bus.publish(b)
    expect(bus.drain()).toEqual([a, b])
    expect(bus.drain()).toEqual([])
    expect(bus.latest).toBe(b)
  })

  it('never drops frames that carry events on overflow', () => {
    const bus = new GestureBus()
    const important = frame([{ type: 'grab_start', t: 0, cursor: null }])
    bus.publish(important)
    for (let i = 0; i < 200; i++) bus.publish(frame())
    const drained = bus.drain()
    expect(drained).toContain(important)
    expect(drained.length).toBeLessThan(100)
  })

  it('clear resets everything', () => {
    const bus = new GestureBus()
    bus.publish(frame())
    bus.clear()
    expect(bus.drain()).toEqual([])
    expect(bus.latest).toBeNull()
  })
})

describe('GestureBus hands', () => {
  const hand: TrackedHand = { id: 'Right', landmarks: [], worldLandmarks: [], confidence: 0.9, stale: false }

  it('keeps the latest hands alongside the frame, and an empty list when none are given', () => {
    const bus = new GestureBus()
    bus.publish(frame(), [hand])
    expect(bus.latestHands).toEqual([hand])
    bus.publish(frame())
    expect(bus.latestHands).toEqual([])
  })

    it('starts with no reach and forgets it when cleared', () => {
    const bus = new GestureBus()
    expect(bus.reach).toBeNull()
    bus.reach = { distance: 5, grabbing: false, surface: null }
    bus.clear()
    expect(bus.reach).toBeNull()
  })

  it('forgets the hands when cleared, and starts with a 4:3 camera', () => {
    const bus = new GestureBus()
    expect(bus.aspect).toBeCloseTo(4 / 3, 9)
    bus.publish(frame(), [hand])
    bus.clear()
    expect(bus.latestHands).toEqual([])
  })
})