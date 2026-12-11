import { Matrix3, Raycaster, Vector2, Vector3, type Camera, type Material, type Mesh, type Object3D } from 'three'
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

export interface SurfaceHit {
  point: Vector3
  /** Unit normal in world space, turned to face the camera. */
  normal: Vector3
  /** Distance from the camera along its forward axis. */
  distance: number
}

const forward = new Vector3()
const toCamera = new Vector3()
const normalMatrix = new Matrix3()

/** Overlays (ghost outlines, markers, lines, the hands) draw without depth testing. They are not surfaces. */
const isSolid = (m: Material | Material[]): boolean => (Array.isArray(m) ? m.every((x) => x.depthTest !== false) : m.depthTest !== false)

/** The first solid surface of a scene object under the NDC point. Overlays are skipped. */
export function pickSurface(camera: Camera, root: Object3D, ndc: Ndc): SurfaceHit | null {
  camera.updateMatrixWorld()
  raycaster.setFromCamera(v.set(ndc.x, ndc.y), camera)
  camera.getWorldDirection(forward)

  for (const hit of raycaster.intersectObjects(root.children, true)) {
    const mesh = hit.object as Mesh
    if (!mesh.isMesh || !mesh.visible || !isSolid(mesh.material)) continue

    let owned = false
    for (let o: Object3D | null = mesh; o; o = o.parent) {
      if (typeof o.userData.objectId === 'string') {
        owned = true
        break
      }
    }
    if (!owned) continue

    const normal = hit.face ? hit.face.normal.clone().applyMatrix3(normalMatrix.getNormalMatrix(mesh.matrixWorld)).normalize() : forward.clone().negate()
    toCamera.copy(camera.position).sub(hit.point)
    if (normal.dot(toCamera) < 0) normal.negate()
    return { point: hit.point.clone(), normal, distance: toCamera.negate().dot(forward) }
  }
  return null
}