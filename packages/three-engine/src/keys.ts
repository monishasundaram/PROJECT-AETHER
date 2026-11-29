import { Vector3 } from 'three'
import { quatFromAxisAngle, quatMultiply, quatNormalize } from '@aether/engineering'
import { clampPartPosition, clampPosition, clampScale, rotateAboutAxis } from './math'
import type { Quat, SceneObjectData, TransformPatch, Vec3 } from './types'

const STEP = 0.15
const YAW = 0.12
const SCALE_STEP = 1.1
const UP = new Vector3(0, 1, 0)

export const KEYBOARD_HELP: ReadonlyArray<[string, string]> = [
  ['← → ↑ ↓', 'Move X / Y'],
  ['W / S', 'Move away / toward'],
  ['Q / E', 'Rotate'],
  ['+ / −', 'Scale'],
  ['X', 'Explode / assemble'],
  ['I', 'Inspect mode'],
  ['A', 'Assembly mode'],
  ['Tab', 'Select next'],
  ['0', 'Reset selected'],
  ['Home', 'Reset all'],
  ['Del', 'Remove selected'],
  ['Esc', 'Back / deselect'],
]

/** Keyboard fallback: returns the transform change for a key press, or null if the key isn't mapped. */
export function applyKey(key: string, obj: SceneObjectData): TransformPatch | null {
  const [x, y, z] = obj.position
  const move = (dx: number, dy: number, dz: number): TransformPatch => ({
    position: clampPosition([x + dx, y + dy, z + dz]),
  })

  switch (key) {
    case 'ArrowLeft':
      return move(-STEP, 0, 0)
    case 'ArrowRight':
      return move(STEP, 0, 0)
    case 'ArrowUp':
      return move(0, STEP, 0)
    case 'ArrowDown':
      return move(0, -STEP, 0)
    case 'w':
    case 'W':
      return move(0, 0, -STEP)
    case 's':
    case 'S':
      return move(0, 0, STEP)
    case 'q':
    case 'Q':
      return { quaternion: rotateAboutAxis(obj.quaternion, UP, YAW) }
    case 'e':
    case 'E':
      return { quaternion: rotateAboutAxis(obj.quaternion, UP, -YAW) }
    case '+':
    case '=':
      return { scale: clampScale(obj.scale * SCALE_STEP) }
    case '-':
    case '_':
      return { scale: clampScale(obj.scale / SCALE_STEP) }
    default:
      return null
  }
}

// ---------- assembly mode ----------

const PART_STEP = 0.12
const PART_TURN = (10 * Math.PI) / 180

export const ASSEMBLY_KEYS: ReadonlyArray<[string, string]> = [
  ['Click / pinch', 'Select a part'],
  ['Drag / pinch-hold', 'Carry a part (wheel = depth)'],
  ['← → ↑ ↓  W S', 'Nudge selected part'],
  ['Q E · Z C', 'Rotate part (yaw · roll)'],
  ['T', 'Reset part orientation'],
  ['Enter', 'Try to install selected part'],
  ['Del', 'Remove installed part'],
  ['A / Esc', 'Leave assembly'],
]

export interface PartKeyPatch {
  position?: Vec3
  delta?: Quat
}

/** Keyboard fallback for carrying a loose part, in model space. */
export function applyPartKey(key: string, pose: { position: Vec3; delta: Quat }): PartKeyPatch | null {
  const [x, y, z] = pose.position
  const move = (dx: number, dy: number, dz: number): PartKeyPatch => ({
    position: clampPartPosition([x + dx, y + dy, z + dz]),
  })
  const turn = (axis: Vec3, angle: number): PartKeyPatch => ({
    delta: quatNormalize(quatMultiply(quatFromAxisAngle(axis, angle), pose.delta)),
  })

  switch (key) {
    case 'ArrowLeft':
      return move(-PART_STEP, 0, 0)
    case 'ArrowRight':
      return move(PART_STEP, 0, 0)
    case 'ArrowUp':
      return move(0, PART_STEP, 0)
    case 'ArrowDown':
      return move(0, -PART_STEP, 0)
    case 'w':
    case 'W':
      return move(0, 0, -PART_STEP)
    case 's':
    case 'S':
      return move(0, 0, PART_STEP)
    case 'q':
    case 'Q':
      return turn([0, 1, 0], PART_TURN)
    case 'e':
    case 'E':
      return turn([0, 1, 0], -PART_TURN)
    case 'z':
    case 'Z':
      return turn([0, 0, 1], PART_TURN)
    case 'c':
    case 'C':
      return turn([0, 0, 1], -PART_TURN)
    case 't':
    case 'T':
      return { delta: [0, 0, 0, 1] }
    default:
      return null
  }
}