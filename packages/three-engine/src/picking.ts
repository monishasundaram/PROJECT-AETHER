import { Raycaster, Vector2, type Camera, type Object3D } from 'three'
import type { Ndc } from './math'

const raycaster = new Raycaster()
const v = new Vector2()

/** Returns the id of the first scene object under the NDC point, or null. */
export function pickObject(camera: Camera, root: Object3D, ndc: Ndc): string | null {
  raycaster.setFromCamera(v.set(ndc.x, ndc.y), camera)
  for (const hit of raycaster.intersectObjects(root.children, true)) {
    let o: Object3D | null = hit.object
    while (o) {
      const id: unknown = o.userData.objectId
      if (typeof id === 'string') return id
      o = o.parent
    }
  }
  return null
}

export interface PartPick {
  objectId: string
  partId: string
}

/** Returns the model instance and leaf part under the NDC point, or null. */
export function pickPart(camera: Camera, root: Object3D, ndc: Ndc): PartPick | null {
  raycaster.setFromCamera(v.set(ndc.x, ndc.y), camera)
  for (const hit of raycaster.intersectObjects(root.children, true)) {
    let partId: string | null = null
    let objectId: string | null = null
    let o: Object3D | null = hit.object
    while (o) {
      if (partId === null && typeof o.userData.partId === 'string') partId = o.userData.partId
      if (typeof o.userData.objectId === 'string') {
        objectId = o.userData.objectId
        break
      }
      o = o.parent
    }
    if (partId && objectId) return { objectId, partId }
  }
  return null
}