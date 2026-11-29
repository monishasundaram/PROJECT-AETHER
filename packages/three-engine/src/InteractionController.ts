import type { Camera, Vector3 } from 'three'
import type { GestureEvent, GestureFrame, Vec2 } from '@aether/gestures'
import { quatFromAxisAngle, quatMultiply, quatNormalize } from '@aether/engineering'
import {
  adjustGrabDistance,
  beginGrab,
  cameraForward,
  clampPosition,
  clampScale,
  dollyCamera,
  dragPartPosition,
  dragPosition,
  mapCursor,
  modelAxis,
  modelToWorld,
  orbitCamera,
  rotateAboutAxis,
  toNdc,
  type GrabSession,
  type Ndc,
} from './math'
import type { AssemblyApi, InspectionApi, SceneApi, TransformPatch } from './types'

/** Tuning knobs. Flip a sign here if a motion feels inverted. */
export const GAIN = {
  /** Hand size change → object distance. */
  depth: 1.5,
  /** Two-hand span change → object scale / camera dolly. */
  zoom: 1.2,
  /** Wrist roll → object roll (1 = follows your hand exactly). */
  rotate: 1,
  /** Radians of camera orbit per full-frame hand movement. */
  orbit: 2.5,
} as const

export interface PartHit {
  objectId: string
  partId: string
}

export interface InteractionContext {
  camera: Camera
  /** Point the camera orbits and dollies around. */
  target: Vector3
  pick(ndc: Ndc): string | null
  /** Needed for inspection and assembly modes. */
  pickPart?(ndc: Ndc): PartHit | null
}

const ndcOf = (c: Vec2 | null): Ndc | null => (c ? toNdc(mapCursor(c)) : null)

interface PartGrab {
  objectId: string
  partId: string
  session: GrabSession
}

export class InteractionController {
  private grab: GrabSession | null = null
  private partGrab: PartGrab | null = null
  private pinchTarget: string | null = null
  private pinchPart: PartHit | null = null
  /** True once the current pinch became a grab or two-hand gesture (so releasing it isn't a "tap"). */
  private pinchConsumed = false

  constructor(
    private readonly scene: SceneApi,
    private readonly inspection?: InspectionApi,
    private readonly assembly?: AssemblyApi,
  ) {}

  /** Inspection and assembly both work on individual parts. */
  private get partMode(): boolean {
    return !!(this.inspection?.getInspecting() || this.assembly?.getAssembling())
  }

  process(frame: GestureFrame, ctx: InteractionContext): void {
    const ndc = ndcOf(frame.cursor)

    for (const e of frame.events) this.onEvent(e, ctx)

    switch (frame.state) {
      case 'grabbing':
        this.applyPartGrab(frame, ndc, ctx)
        this.applyGrab(frame, ndc, ctx)
        break
      case 'two_hand':
        this.applyTwoHand(frame, ndc, ctx)
        break
      case 'workspace':
        this.applyWorkspace(frame, ctx)
        break
      default:
        break
    }

    const hovering = frame.state === 'workspace' || frame.state === 'pinching' || frame.state === 'idle'
    const hoverNdc = hovering ? ndc : null

    if (this.partMode && ctx.pickPart) {
      const hit = hoverNdc ? ctx.pickPart(hoverNdc) : null
      this.scene.hover(hit ? hit.objectId : null)
      this.inspection?.hoverPart(hit ? hit.objectId : null, hit ? hit.partId : null)
    } else {
      this.scene.hover(hoverNdc ? ctx.pick(hoverNdc) : null)
      this.inspection?.hoverPart(null, null)
    }
  }

  reset() {
    this.endGrab()
    this.endPartGrab()
    this.pinchTarget = null
    this.pinchPart = null
    this.pinchConsumed = false
    this.scene.hover(null)
    this.inspection?.hoverPart(null, null)
  }

  private onEvent(e: GestureEvent, ctx: InteractionContext) {
    switch (e.type) {
      case 'pinch_start': {
        const ndc = ndcOf(e.cursor)
        this.pinchConsumed = false
        this.pinchPart = null

        if (this.partMode && ctx.pickPart) {
          const hit = ndc ? ctx.pickPart(ndc) : null
          this.pinchTarget = hit ? hit.objectId : null
          this.pinchPart = hit
          if (hit) {
            this.scene.select(hit.objectId)
            this.inspection?.selectPart(hit.objectId, hit.partId)
          }
          break
        }

        const id = ndc ? ctx.pick(ndc) : null
        this.pinchTarget = id
        if (id) this.scene.select(id)
        break
      }
      case 'grab_start':
        this.pinchConsumed = true
        if (this.assembly?.getAssembling()) {
          this.startPartGrab(e.cursor, ctx)
          break
        }
        // Grab what was pinched; if the pinch was on empty space, "remote-grab" the selection.
        this.startSession(this.pinchTarget ?? this.scene.getSelected(), e.cursor, ctx)
        break
      case 'grab_end':
        this.endGrab()
        this.endPartGrab()
        break
      case 'two_hand_start':
        this.pinchConsumed = true
        this.startSession(this.scene.getSelected(), e.cursor, ctx)
        break
      case 'two_hand_end':
        this.endGrab()
        break
      case 'pinch_end':
        // A quick tap on empty space clears the selection (the part, in part modes).
        if (!this.pinchConsumed && this.pinchTarget === null) {
          if (this.partMode) this.inspection?.selectPart(null, null)
          else this.scene.select(null)
        }
        this.pinchTarget = null
        this.pinchPart = null
        this.pinchConsumed = false
        break
      case 'double_pinch': {
        if (this.assembly?.getAssembling()) break // would silently leave assembly mode
        const id = this.scene.getSelected()
        if (id && this.inspection?.hasModel(id)) {
          this.inspection.setInspecting(this.inspection.getInspecting() === id ? null : id)
        }
        break
      }
      case 'explode':
      case 'reassemble': {
        if (this.assembly?.getAssembling()) break // the assembly state owns part positions
        const id = this.inspection?.getInspecting() ?? this.scene.getSelected()
        if (id && this.inspection?.hasModel(id)) this.inspection.setExploded(id, e.type === 'explode')
        break
      }
      default:
        break
    }
  }

  // ---------- whole-object grabbing ----------

  private startSession(id: string | null, cursor: Vec2 | null, ctx: InteractionContext) {
    const ndc = ndcOf(cursor)
    const obj = id ? this.scene.getObject(id) : undefined
    if (!id || !ndc || !obj) return
    const session = beginGrab(ctx.camera, ndc, obj.position, id)
    if (!session) return
    this.grab = session
    this.scene.select(id)
    this.scene.setGrabbed(id)
  }

  private endGrab() {
    this.grab = null
    this.scene.setGrabbed(null)
  }

  private applyGrab(frame: GestureFrame, ndc: Ndc | null, ctx: InteractionContext) {
    const grab = this.grab
    if (!grab || !ndc) return
    const obj = this.scene.getObject(grab.id)
    if (!obj) return this.endGrab()

    const { depth, rotate } = frame.motion
    if (depth !== 0) adjustGrabDistance(grab, -depth * GAIN.depth) // hand toward camera → object closer

    const patch: TransformPatch = {}
    const pos = dragPosition(ctx.camera, ndc, grab)
    if (pos) patch.position = clampPosition(pos)
    if (rotate !== 0) {
      patch.quaternion = rotateAboutAxis(obj.quaternion, cameraForward(ctx.camera), rotate * GAIN.rotate)
    }
    this.scene.update(grab.id, patch)
  }

  // ---------- part grabbing (assembly) ----------

  private startPartGrab(cursor: Vec2 | null, ctx: InteractionContext) {
    const assembly = this.assembly
    const objectId = assembly?.getAssembling()
    const ndc = ndcOf(cursor)
    if (!assembly || !objectId || !ndc) return

    const pinched = this.pinchPart && this.pinchPart.objectId === objectId ? this.pinchPart.partId : null
    const selected = assembly.getSelectedPart()
    const remote = pinched === null && selected !== null && selected.objectId === objectId ? selected.partId : null
    const partId = pinched ?? remote
    if (!partId) return

    const obj = this.scene.getObject(objectId)
    const pose = assembly.getPartPose(objectId, partId)
    if (!obj || !pose) return
    if (pinched === null && pose.placed) return // a remote grab never pulls an installed part out

    if (!assembly.beginDrag(objectId, partId)) return
    const fresh = assembly.getPartPose(objectId, partId)
    const session = fresh ? beginGrab(ctx.camera, ndc, modelToWorld(obj, fresh.position), partId) : null
    if (!session) {
      assembly.endDrag(objectId, partId)
      return
    }
    this.partGrab = { objectId, partId, session }
    this.inspection?.selectPart(objectId, partId)
  }

  private endPartGrab() {
    const g = this.partGrab
    this.partGrab = null
    if (g) this.assembly?.endDrag(g.objectId, g.partId)
  }

  private applyPartGrab(frame: GestureFrame, ndc: Ndc | null, ctx: InteractionContext) {
    const g = this.partGrab
    const assembly = this.assembly
    if (!g || !assembly || !ndc) return

    const obj = this.scene.getObject(g.objectId)
    const pose = assembly.getPartPose(g.objectId, g.partId)
    if (!obj || !pose) return this.endPartGrab()

    const { depth, rotate } = frame.motion
    if (depth !== 0) adjustGrabDistance(g.session, -depth * GAIN.depth)

    const position = dragPartPosition(ctx.camera, ndc, g.session, obj) ?? pose.position
    let delta = pose.delta
    if (rotate !== 0) {
      const axis = modelAxis(obj, cameraForward(ctx.camera))
      delta = quatNormalize(quatMultiply(quatFromAxisAngle(axis, rotate * GAIN.rotate), pose.delta))
    }
    assembly.moveDrag(g.objectId, g.partId, position, delta)
  }

  // ---------- two-hand and open palm ----------

  private applyTwoHand(frame: GestureFrame, ndc: Ndc | null, ctx: InteractionContext) {
    const { zoom, rotate } = frame.motion
    const grab = this.grab
    const obj = grab ? this.scene.getObject(grab.id) : undefined

    if (grab && obj) {
      const patch: TransformPatch = {}
      const pos = ndc ? dragPosition(ctx.camera, ndc, grab) : null
      if (pos) patch.position = clampPosition(pos)
      if (zoom !== 0) patch.scale = clampScale(obj.scale * Math.exp(zoom * GAIN.zoom))
      if (rotate !== 0) {
        patch.quaternion = rotateAboutAxis(obj.quaternion, cameraForward(ctx.camera), rotate * GAIN.rotate)
      }
      this.scene.update(grab.id, patch)
    } else if (zoom !== 0) {
      // Nothing selected: spreading your hands zooms the view in.
      dollyCamera(ctx.camera, ctx.target, -zoom * GAIN.zoom)
    }
  }

  private applyWorkspace(frame: GestureFrame, ctx: InteractionContext) {
    if (this.scene.getHandMode() !== 'orbit') return
    const { x, y } = frame.motion.move
    if (x === 0 && y === 0) return
    // Dragging the scene: hand right turns the scene right, hand up tilts the view from below.
    orbitCamera(ctx.camera, ctx.target, -x * GAIN.orbit, -y * GAIN.orbit)
  }
}