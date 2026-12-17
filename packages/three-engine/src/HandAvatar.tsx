import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Object3D,
  Vector3,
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
import {
  DEFAULT_HAND_PLACEMENT,
  createHandPose,
  glowRadius,
  handDistance,
  jointRadius,
  palmLength,
  pinchStrength,
  placeHand,
} from './handMapping'
import { reachTarget, smoothToward } from './reach'

const COLORS: Record<Handedness, string> = { Right: '#22d3ee', Left: '#60a5fa' }
const TIP_INDEXES = new Set([4, 8, 12, 16, 20])
const noRaycast = () => null // the hands must never block picking of the objects behind them

interface HandProps {
  id: Handedness
  bus: GestureBus
  touch: boolean
  joints: boolean
}

function HoloHand({ id, bus, touch, joints: showJoints }: HandProps) {
  const camera = useThree((s) => s.camera)
  const group = useRef<Group>(null)
  const joints = useRef<InstancedMesh>(null)
  const bones = useRef<LineSegments>(null)
  const glow = useRef<Mesh>(null)
  const jointMaterial = useRef<MeshBasicMaterial>(null)
  const boneMaterial = useRef<LineBasicMaterial>(null)
  const glowMaterial = useRef<MeshBasicMaterial>(null)
  const config = useRef(DEFAULT_HAND_PLACEMENT)
  const depth = useRef<number | null>(null)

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

  useFrame((_, delta) => {
    const root = group.current
    const jointMesh = joints.current
    const boneLines = bones.current
    const glowMesh = glow.current
    const jointMat = jointMaterial.current
    const boneMat = boneMaterial.current
    const glowMat = glowMaterial.current
    if (!root || !jointMesh || !boneLines || !glowMesh || !jointMat || !boneMat || !glowMat) return

    if (config.current.aspect !== bus.aspect) config.current = { ...DEFAULT_HAND_PLACEMENT, aspect: bus.aspect }
    const cfg = config.current
    const hand = bus.latestHands.find((h) => h.id === id)
    if (!hand || hand.landmarks.length < 21) {
      root.visible = false
      depth.current = null
      return
    }

    // The hand glides to rest just in front of whatever it points at, and stays with an object it holds.
    const sizeDistance = handDistance(palmLength(hand.landmarks, cfg.aspect), cfg)
    const target = touch ? reachTarget(bus.reach, sizeDistance, cfg.maxDistance) : sizeDistance
    depth.current = smoothToward(depth.current ?? sizeDistance, target, delta)
    if (!placeHand(hand, camera, cfg, pose, depth.current)) {
      root.visible = false
      return
    }
    root.visible = true

    // Locked to an object, the hand can go behind nearer objects. Otherwise it is drawn on top of everything.
    const locked = touch && bus.reach !== null
    jointMat.depthTest = locked
    boneMat.depthTest = locked
    glowMat.depthTest = locked

    const fade = hand.stale ? 0.3 : 1 // a hand being held for a moment after tracking dropped
    jointMat.opacity = 0.95 * fade
    boneMat.opacity = 0.6 * fade

    jointMesh.visible = showJoints
    if (showJoints) {
      for (let i = 0; i < 21; i++) {
        dummy.position.copy(pose.joints[i])
        dummy.scale.setScalar(jointRadius(pose.distance, TIP_INDEXES.has(i)))
        dummy.updateMatrix()
        jointMesh.setMatrixAt(i, dummy.matrix)
      }
      jointMesh.instanceMatrix.needsUpdate = true
    }

    const position = boneLines.geometry.getAttribute('position') as BufferAttribute
    for (let k = 0; k < HAND_CONNECTIONS.length; k++) {
      const [a, b] = HAND_CONNECTIONS[k]
      const p = pose.joints[a]
      const q = pose.joints[b]
      position.setXYZ(k * 2, p.x, p.y, p.z)
      position.setXYZ(k * 2 + 1, q.x, q.y, q.z)
    }
    position.needsUpdate = true

    // A small light where thumb and index meet. Invisible until the fingers start to close.
    const strength = pinchStrength(bus.latest?.hands[id]?.pinchRatio ?? 1)
    const thumb = pose.joints[4]
    const index = pose.joints[8]
    glowMesh.position.set((thumb.x + index.x) / 2, (thumb.y + index.y) / 2, (thumb.z + index.z) / 2)
    glowMesh.scale.setScalar(glowRadius(pose.distance, strength))
    glowMat.opacity = 0.9 * strength * fade
    glowMesh.visible = strength > 0.02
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

/** A ring on the surface under the cursor, turned to match the surface. Shows what the hand is about to touch. */
export function ContactRing({ bus }: { bus: GestureBus }) {
  const camera = useThree((s) => s.camera)
  const mesh = useRef<Mesh>(null)
  const axis = useMemo(() => new Vector3(0, 0, 1), [])
  const point = useMemo(() => new Vector3(), [])
  const normal = useMemo(() => new Vector3(), [])
  const toCamera = useMemo(() => new Vector3(), [])

  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const surface = bus.reach && !bus.reach.grabbing ? bus.reach.surface : null
    if (!surface) {
      m.visible = false
      return
    }
    point.set(surface.point[0], surface.point[1], surface.point[2])
    normal.set(surface.normal[0], surface.normal[1], surface.normal[2])
    toCamera.copy(camera.position).sub(point)
    if (normal.dot(toCamera) < 0) normal.negate()

    m.visible = true
    m.position.copy(point).addScaledVector(normal, 0.02)
    m.quaternion.setFromUnitVectors(axis, normal)
    m.scale.setScalar(1 + 0.08 * Math.sin(clock.elapsedTime * 6))
  })

  return (
    <mesh ref={mesh} visible={false} renderOrder={18} raycast={noRaycast}>
      <ringGeometry args={[0.14, 0.2, 40]} />
      <meshBasicMaterial color="#22d3ee" transparent opacity={0.9} depthWrite={false} side={DoubleSide} />
    </mesh>
  )
}

/** The user's hands as glowing 3D skeletons inside the scene. `joints` turns the small dots on the joints on or off. */
export function HoloHands({ bus, touch = true, joints = true }: { bus: GestureBus; touch?: boolean; joints?: boolean }) {
  return (
    <>
      <HoloHand id="Left" bus={bus} touch={touch} joints={joints} />
      <HoloHand id="Right" bus={bus} touch={touch} joints={joints} />
      {touch && <ContactRing bus={bus} />}
    </>
  )
}