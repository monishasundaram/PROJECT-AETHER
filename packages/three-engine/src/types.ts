import type { ExplodeConfig, Message } from '@aether/engineering'

export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]
export type PrimitiveKind = 'box' | 'sphere' | 'torus' | 'cylinder' | 'model'
export type HandMode = 'select' | 'orbit'

export interface SceneObjectData {
  id: string
  name: string
  kind: PrimitiveKind
  /** Set when kind is 'model'. */
  modelId?: string
  color: string
  position: Vec3
  /** Unit quaternion [x, y, z, w]. */
  quaternion: Quat
  /** Uniform scale. */
  scale: number
  /** Transform restored by reset. */
  home: { position: Vec3; quaternion: Quat; scale: number }
}

export type TransformPatch = Partial<Pick<SceneObjectData, 'position' | 'quaternion' | 'scale'>>

export interface PartRef {
  objectId: string
  /** A part id or an assembly id (selecting an assembly highlights all its parts). */
  partId: string
}

export interface ModelView {
  exploded: boolean
  config: ExplodeConfig
}

/** A message for the user, with a sequence number so repeats can be told apart. */
export interface Feedback extends Message {
  seq: number
}

/** The slice of the scene the interaction controller needs. Implemented by the Zustand store. */
export interface SceneApi {
  getObject(id: string): SceneObjectData | undefined
  getSelected(): string | null
  getHandMode(): HandMode
  select(id: string | null): void
  hover(id: string | null): void
  setGrabbed(id: string | null): void
  update(id: string, patch: TransformPatch): void
}

/** Engineering inspection operations. Optional for the controller. */
export interface InspectionApi {
  getInspecting(): string | null
  setInspecting(id: string | null): void
  selectPart(objectId: string | null, partId: string | null): void
  hoverPart(objectId: string | null, partId: string | null): void
  setExploded(id: string, exploded: boolean): void
  hasModel(id: string): boolean
}

export interface PartPoseView {
  position: Vec3
  delta: Quat
  placed: boolean
}

/** Virtual-assembly operations. Optional for the controller. */
export interface AssemblyApi {
  getAssembling(): string | null
  getSelectedPart(): PartRef | null
  getPartPose(objectId: string, partId: string): PartPoseView | undefined
  /** Picks a part up (removing it from the assembly if installed). False if it can't be picked up. */
  beginDrag(objectId: string, partId: string): boolean
  moveDrag(objectId: string, partId: string, position: Vec3, delta: Quat): void
  /** Releases the part: installs it if it's at its seat, otherwise leaves it where it is. */
  endDrag(objectId: string, partId: string): void
}