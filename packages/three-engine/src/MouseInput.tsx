import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import {
  adjustGrabDistance,
  beginGrab,
  clampPosition,
  dragPartPosition,
  dragPosition,
  modelToWorld,
  type GrabSession,
  type Ndc,
} from './math'
import { pickObject, pickPart } from './picking'
import { assemblyApi, inspectionApi, sceneApi } from './sceneStore'

interface PartDrag {
  objectId: string
  partId: string
  session: GrabSession
}
interface PendingPart {
  objectId: string
  partId: string
  x: number
  y: number
}

const DRAG_THRESHOLD_PX = 6
const WHEEL_DEPTH = 0.0015

/**
 * Mouse fallback. Dragging an object moves it in the view plane; dragging empty space
 * orbits (OrbitControls); a click on empty space deselects; the wheel zooms.
 * In inspection mode a click selects a part. In assembly mode a drag carries a part
 * (the wheel changes its depth); an installed part only comes out when dragged.
 */
export function MouseInput() {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)

  useEffect(() => {
    const el = gl.domElement
    let session: GrabSession | null = null
    let partDrag: PartDrag | null = null
    let pending: PendingPart | null = null
    let emptyDown: { x: number; y: number } | null = null
    let lastNdc: Ndc = { x: 0, y: 0 }

    const ndcOf = (e: PointerEvent): Ndc => {
      const r = el.getBoundingClientRect()
      return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) }
    }

    const beginPartDrag = (objectId: string, partId: string, ndc: Ndc): boolean => {
      if (!assemblyApi.beginDrag(objectId, partId)) return false
      const obj = sceneApi.getObject(objectId)
      const pose = assemblyApi.getPartPose(objectId, partId)
      const s = obj && pose ? beginGrab(get().camera, ndc, modelToWorld(obj, pose.position), partId) : null
      if (!s) {
        assemblyApi.endDrag(objectId, partId)
        return false
      }
      partDrag = { objectId, partId, session: s }
      return true
    }

    const reposition = () => {
      if (!partDrag) return
      const obj = sceneApi.getObject(partDrag.objectId)
      const pose = assemblyApi.getPartPose(partDrag.objectId, partDrag.partId)
      if (!obj || !pose) return
      const pos = dragPartPosition(get().camera, lastNdc, partDrag.session, obj)
      if (pos) assemblyApi.moveDrag(partDrag.objectId, partDrag.partId, pos, pose.delta)
    }

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const { camera, scene } = get()
      const ndc = ndcOf(e)
      lastNdc = ndc

      const partMode = !!(inspectionApi.getInspecting() || assemblyApi.getAssembling())
      const partHit = partMode ? pickPart(camera, scene, ndc) : null
      const id = partHit ? partHit.objectId : pickObject(camera, scene, ndc)

      if (!id) {
        emptyDown = { x: e.clientX, y: e.clientY }
        return // let OrbitControls orbit
      }
      const obj = sceneApi.getObject(id)
      if (!obj) return
      sceneApi.select(id)
      if (partHit) inspectionApi.selectPart(partHit.objectId, partHit.partId)

      if (partHit && assemblyApi.getAssembling() === partHit.objectId) {
        const pose = assemblyApi.getPartPose(partHit.objectId, partHit.partId)
        if (pose && !pose.placed) beginPartDrag(partHit.objectId, partHit.partId, ndc)
        else if (pose) pending = { objectId: partHit.objectId, partId: partHit.partId, x: e.clientX, y: e.clientY }
        el.setPointerCapture(e.pointerId)
        e.stopImmediatePropagation()
        return
      }

      const s = beginGrab(camera, ndc, obj.position, id)
      if (!s) return
      session = s
      sceneApi.setGrabbed(id)
      el.setPointerCapture(e.pointerId)
      e.stopImmediatePropagation() // keep OrbitControls from also orbiting
    }

    const onMove = (e: PointerEvent) => {
      lastNdc = ndcOf(e)

      if (partDrag) {
        reposition()
        return
      }
      if (pending) {
        if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > DRAG_THRESHOLD_PX) {
          const p = pending
          pending = null
          beginPartDrag(p.objectId, p.partId, lastNdc) // refused → the store explains why; no drag
        }
        return
      }
      if (!session) return
      const pos = dragPosition(get().camera, lastNdc, session)
      if (pos) sceneApi.update(session.id, { position: clampPosition(pos) })
    }

    const onUp = (e: PointerEvent) => {
      if (partDrag) {
        const d = partDrag
        partDrag = null
        assemblyApi.endDrag(d.objectId, d.partId)
        return
      }
      if (pending) {
        pending = null
        return
      }
      if (session) {
        session = null
        sceneApi.setGrabbed(null)
        return
      }
      if (emptyDown && Math.hypot(e.clientX - emptyDown.x, e.clientY - emptyDown.y) < 4) {
        if (inspectionApi.getInspecting() || assemblyApi.getAssembling()) inspectionApi.selectPart(null, null)
        else sceneApi.select(null)
      }
      emptyDown = null
    }

    const onWheel = (e: WheelEvent) => {
      if (!partDrag) return // otherwise OrbitControls zooms
      e.preventDefault()
      e.stopImmediatePropagation()
      adjustGrabDistance(partDrag.session, e.deltaY * WHEEL_DEPTH) // scroll down = farther
      reposition()
    }

    el.addEventListener('pointerdown', onDown, { capture: true })
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => {
      el.removeEventListener('pointerdown', onDown, { capture: true })
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel, { capture: true })
    }
  }, [gl, get])

  return null
}