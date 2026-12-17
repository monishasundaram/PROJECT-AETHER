import type { GestureFrame } from '@aether/gestures'
import type { TrackedHand } from '@aether/shared'
import type { Vec3 } from './types'

const MAX_QUEUE = 90
const DEFAULT_ASPECT = 4 / 3

/** Where the hand should rest, worked out each render frame from what the cursor points at. */
export interface ReachInfo {
  /** Distance from the camera, along its forward axis, of the thing being pointed at or held. */
  distance: number
  /** True while an object or part is held. */
  grabbing: boolean
  /** The surface under the cursor when hovering. */
  surface: { point: Vec3; normal: Vec3 } | null
}

/**
 * Carries gesture frames from the vision loop to the render loop.
 * Frames are queued (not overwritten) so discrete events are never lost
 * when tracking and rendering run at different rates.
 */
export class GestureBus {
  /** Most recent frame, for passive readers like the on-screen cursor. */
  latest: GestureFrame | null = null
  /** The tracked hands of the most recent frame (smoothed), for drawing the 3D hands. */
  latestHands: readonly TrackedHand[] = []
  /** Width / height of the camera image. Landmark distances need it to be comparable in x and y. */
  aspect = DEFAULT_ASPECT
  /** Set by the render loop. Null when nothing is pointed at. */
  reach: ReachInfo | null = null
  private queue: GestureFrame[] = []

  publish(frame: GestureFrame, hands: readonly TrackedHand[] = []) {
    this.latest = frame
    this.latestHands = hands
    this.queue.push(frame)
    if (this.queue.length > MAX_QUEUE) {
      // Overflow means rendering stalled. Drop old motion-only frames, never frames carrying events.
      const keepFrom = this.queue.length - MAX_QUEUE / 2
      this.queue = this.queue.filter((f, i) => f.events.length > 0 || i >= keepFrom)
    }
  }

  drain(): GestureFrame[] {
    return this.queue.splice(0)
  }

  clear() {
    this.queue = []
    this.latest = null
    this.latestHands = []
    this.reach = null
  }
}