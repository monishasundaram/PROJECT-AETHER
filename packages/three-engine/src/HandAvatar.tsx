import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Object3D,
  type BufferAttribute,
  type Group,
  type InstancedMesh,
  type LineBasicMaterial,
  type LineSegments,
  type Mesh,
  type MeshBasicMaterial,
} from 'three'
import { HAND_CONNECTIONS, type Handedness } from '@aether/shared'
import type { GestureBus } from './gestureBus'
import { DEFAULT_HAND_PLACEMENT, createHandPose, pinchStrength, placeHand } from './handMapping'

const COLORS: Record<Handedness, string> = { Right: '#22d3ee', Left: '#60a5fa' }
const TIP_INDEXES = new Set([4, 8, 12, 16, 20])
const JOINT_SIZE = 0.06
const TIP_SIZE = 0.09
const noRaycast = () => null // the hands must never block picking of the objects behind them

function HoloHand({ id, bus }: { id: Handedness; bus: GestureBus }) {
  const camera = useThree((s) => s.camera)
  const group = useRef<Group>(null)
  const joints = useRef<InstancedMesh>(null)
  const bones = useRef<LineSegments>(null)
  const glow = useRef<Mesh>(null)
  const jointMaterial = useRef<MeshBasicMaterial>(null)
  const boneMaterial = useRef<LineBasicMaterial>(null)
  const glowMaterial = useRef<MeshBasicMaterial>(null)
  const config = useRef(DEFAULT_HAND_PLACEMENT)

  const pose = useMemo(() => createHandPose(), [])
  const dummy = useMemo(() => new Object3D(), [])
  const boneGeometry = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(HAND_CONNECTIONS.length * 6), 3))
    return g
  }, [])
  useEffect(() => () => boneGeometry.dispose(), [boneGeometry])
  useEffect(() => {
    joints.current?.instanceMatrix.setUsage(DynamicDrawUsage)
  }, [])

  useFrame(() => {
    const root = group.current
    const jointMesh = joints.current
    const boneLines = bones.current
    const glowMesh = glow.current
    const jointMat = jointMaterial.current
    const boneMat = boneMaterial.current
    const glowMat = glowMaterial.current
    if (!root || !jointMesh || !boneLines || !glowMesh || !jointMat || !boneMat || !glowMat) return

    if (config.current.aspect !== bus.aspect) config.current = { ...DEFAULT_HAND_PLACEMENT, aspect: bus.aspect }
    const hand = bus.latestHands.find((h) => h.id === id)
    if (!hand || !placeHand(hand, camera, config.current, pose)) {
      root.visible = false
      return
    }
    root.visible = true

    const fade = hand.stale ? 0.3 : 1 // a hand being held for a moment after tracking dropped
    jointMat.opacity = 0.95 * fade
    boneMat.opacity = 0.6 * fade

    for (let i = 0; i < 21; i++) {
      dummy.position.copy(pose.joints[i])
      dummy.scale.setScalar(TIP_INDEXES.has(i) ? TIP_SIZE : JOINT_SIZE)
      dummy.updateMatrix()
      jointMesh.setMatrixAt(i, dummy.matrix)
    }
    jointMesh.instanceMatrix.needsUpdate = true

    const position = boneLines.geometry.getAttribute('position') as BufferAttribute
    for (let k = 0; k < HAND_CONNECTIONS.length; k++) {
      const [a, b] = HAND_CONNECTIONS[k]
      const p = pose.joints[a]
      const q = pose.joints[b]
      position.setXYZ(k * 2, p.x, p.y, p.z)
      position.setXYZ(k * 2 + 1, q.x, q.y, q.z)
    }
    position.needsUpdate = true

    // A light where thumb and index meet, brighter and bigger the closer they get.
    const strength = pinchStrength(bus.latest?.hands[id]?.pinchRatio ?? 1)
    const thumb = pose.joints[4]
    const index = pose.joints[8]
    glowMesh.position.set((thumb.x + index.x) / 2, (thumb.y + index.y) / 2, (thumb.z + index.z) / 2)
    glowMesh.scale.setScalar(0.07 + 0.14 * strength)
    glowMat.opacity = (0.15 + 0.75 * strength) * fade
  })

  const color = COLORS[id]
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={joints} args={[undefined, undefined, 21]} frustumCulled={false} renderOrder={20} raycast={noRaycast}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial ref={jointMaterial} color={color} transparent depthTest={false} depthWrite={false} />
      </instancedMesh>
      <lineSegments ref={bones} geometry={boneGeometry} frustumCulled={false} renderOrder={19} raycast={noRaycast}>
        <lineBasicMaterial ref={boneMaterial} color={color} transparent depthTest={false} depthWrite={false} />
      </lineSegments>
      <mesh ref={glow} frustumCulled={false} renderOrder={21} raycast={noRaycast}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshBasicMaterial ref={glowMaterial} color="#ffffff" transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** The user's hands as glowing 3D skeletons inside the scene. Drawn on top of everything, so they are never hidden. */
export function HoloHands({ bus }: { bus: GestureBus }) {
  return (
    <>
      <HoloHand id="Left" bus={bus} />
      <HoloHand id="Right" bus={bus} />
    </>
  )
}