import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Float32BufferAttribute, Quaternion, Vector3, type BufferAttribute, type Group } from 'three'
import {
  DEFAULT_EXPLODE,
  computeExplodeLayout,
  connectionsOf,
  getModel,
  indexModel,
  isWithin,
  partPosition,
  quatFromEulerXYZ,
  quatMultiply,
  type AssetShape,
  type ExplodeLayout,
  type ModelDef,
  type ModelIndex,
  type PartDef,
} from '@aether/engineering'
import { createLogger } from '@aether/shared'
import { acquireAsset, releaseAsset } from './assets/assetStore'
import { instantiate, type PartInstance } from './assets/instance'
import { applyLook } from './assets/look'
import { assetPlacement } from './assets/placement'
import { AssemblyOverlay } from './AssemblyOverlay'
import { buildPartGeometry } from './partGeometry'
import { useSceneStore } from './sceneStore'

const log = createLogger('render')
const tmpPos = new Vector3()
const tmpQuat = new Quaternion()
const partQuat = new Quaternion()
const SMOOTHING = 16 // object transform follow speed
const POSE_SMOOTHING = 24 // assembly part follow speed
const EXPLODE_RATE = 5 // explode/assemble animation speed
const NO_ROTATION: [number, number, number] = [0, 0, 0]

interface BodyProps {
  part: PartDef
  glow: number
  highlighted: boolean
  opacity: number
}

/** A built-in part: geometry generated from its shape. */
function PrimitiveBody({ part, glow, highlighted, opacity }: BodyProps) {
  const geometry = useMemo(() => buildPartGeometry(part.shape), [part.shape])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh geometry={geometry} userData={{ partId: part.id }}>
      <meshStandardMaterial
        color={part.color}
        metalness={0.4}
        roughness={0.5}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity >= 1}
        emissive={highlighted ? '#22d3ee' : part.color}
        emissiveIntensity={glow}
      />
    </mesh>
  )
}

type AssetState = { kind: 'ready'; instance: PartInstance } | { kind: 'missing' } | null

/** An imported part: the loaded mesh, with its own copy of the materials so it can be lit independently. */
function AssetBody({ part, shape, glow, opacity }: { part: PartDef; shape: AssetShape; glow: number; opacity: number }) {
  const [state, setState] = useState<AssetState>(null)
  const placement = useMemo(() => assetPlacement(shape), [shape])

  // Every successful acquire is paired with a release, so the asset's GPU data is freed exactly once,
  // after the last part using it has left the screen.
  useEffect(() => {
    const record = acquireAsset(shape.assetId)
    const template = record?.templates.get(shape.meshIndex)
    if (!record || !template) {
      if (record) releaseAsset(record)
      log.warn(`Imported part "${part.name}" has no loaded data (asset ${shape.assetId}, mesh ${shape.meshIndex})`)
      setState({ kind: 'missing' })
      return
    }
    const instance = instantiate(template)
    setState({ kind: 'ready', instance })
    return () => {
      instance.dispose()
      releaseAsset(record)
    }
  }, [shape.assetId, shape.meshIndex, part.name])

  useEffect(() => {
    if (state?.kind === 'ready') applyLook(state.instance.materials, { glow, opacity })
  }, [state, glow, opacity])

  if (state === null) return null

  if (state.kind === 'missing') {
    return (
      <mesh userData={{ partId: part.id }}>
        <boxGeometry args={[Math.max(shape.size[0], 0.05), Math.max(shape.size[1], 0.05), Math.max(shape.size[2], 0.05)]} />
        <meshBasicMaterial color="#f87171" wireframe />
      </mesh>
    )
  }

  return (
    <group userData={{ partId: part.id }}>
      <group position={placement.position} scale={placement.scale}>
        {/* dispose={null}: the asset store owns the shared geometry and textures, not React. */}
        <primitive object={state.instance.root} dispose={null} />
      </group>
    </group>
  )
}

interface PartMeshProps {
  part: PartDef
  objectId: string
  index: ModelIndex
  /** Object-level glow: hover / selected / grabbed. */
  emphasis: number
  register: (id: string, node: Group | null) => void
}

function PartMesh({ part, objectId, index, emphasis, register }: PartMeshProps) {
  const node = useRef<Group>(null)

  useEffect(() => {
    register(part.id, node.current)
    return () => register(part.id, null)
  }, [part.id, register])

  const picked = useSceneStore((s) => {
    const sp = s.selectedPart
    return sp !== null && sp.objectId === objectId && isWithin(index, part.id, sp.partId)
  })
  const hovered = useSceneStore((s) => {
    const hp = s.hoveredPart
    return hp !== null && hp.objectId === objectId && hp.partId === part.id
  })
  const dimmed = useSceneStore((s) => s.inspectingId === objectId && s.selectedPart?.objectId === objectId)
  const loose = useSceneStore((s) => s.assemblingId === objectId && s.assemblies[objectId]?.placed[part.id] === false)
  const carried = useSceneStore(
    (s) => s.grabbedPart !== null && s.grabbedPart.objectId === objectId && s.grabbedPart.partId === part.id,
  )

  const baseOpacity = part.opacity ?? 1
  const opacity = dimmed && !picked ? Math.min(baseOpacity, 0.18) : baseOpacity
  const highlighted = picked || hovered || carried
  const glow = carried ? 0.6 : picked ? 0.7 : hovered ? 0.4 : loose ? Math.max(emphasis, 0.14) : emphasis

  const shape = part.shape
  return (
    <group ref={node} position={part.position} rotation={part.rotation ?? NO_ROTATION}>
      {shape.type === 'asset' ? (
        <AssetBody part={part} shape={shape} glow={glow} opacity={dimmed && !picked ? 0.18 : 1} />
      ) : (
        <PrimitiveBody part={part} glow={glow} highlighted={highlighted} opacity={opacity} />
      )}
    </group>
  )
}

/** Lines from the selected part (or assembly) to everything it connects to. */
function ConnectionLines({ objectId, model, nodes }: { objectId: string; model: ModelDef; nodes: Map<string, Group> }) {
  const selected = useSceneStore((s) => (s.selectedPart?.objectId === objectId ? s.selectedPart.partId : null))
  const inspecting = useSceneStore((s) => s.inspectingId === objectId)
  const links = useMemo(() => (selected ? connectionsOf(model, selected) : []), [model, selected])

  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(Math.max(links.length, 1) * 6), 3))
    return g
  }, [links.length])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(() => {
    if (!inspecting || links.length === 0) return
    const pos = geometry.getAttribute('position') as BufferAttribute
    links.forEach((l, i) => {
      const a = nodes.get(l.self)?.position
      const b = nodes.get(l.other)?.position
      if (!a || !b) return
      pos.setXYZ(i * 2, a.x, a.y, a.z)
      pos.setXYZ(i * 2 + 1, b.x, b.y, b.z)
    })
    pos.needsUpdate = true
  })

  if (!inspecting || links.length === 0) return null
  return (
    <lineSegments geometry={geometry} frustumCulled={false} renderOrder={10}>
      <lineBasicMaterial color="#22d3ee" transparent opacity={0.85} depthTest={false} />
    </lineSegments>
  )
}

function ModelBody({ id, model }: { id: string; model: ModelDef }) {
  const group = useRef<Group>(null)
  const init = useMemo(() => useSceneStore.getState().objects[id], [id])
  const index = useMemo(() => indexModel(model), [model])
  const nodes = useMemo(() => new Map<string, Group>(), [])
  const bases = useMemo(
    () => new Map(index.parts.map((p) => [p.id, quatFromEulerXYZ(p.rotation ?? NO_ROTATION)] as const)),
    [index],
  )
  const register = useCallback(
    (partId: string, node: Group | null) => {
      if (node) nodes.set(partId, node)
      else nodes.delete(partId)
    },
    [nodes],
  )

  const config = useSceneStore((s) => s.views[id]?.config ?? DEFAULT_EXPLODE)
  const layout = useMemo(() => computeExplodeLayout(model, config), [model, config])

  const hovered = useSceneStore((s) => s.hoveredId === id)
  const selected = useSceneStore((s) => s.selectedId === id)
  const grabbed = useSceneStore((s) => s.grabbedId === id)
  const emphasis = grabbed ? 0.35 : selected ? 0.18 : hovered ? 0.1 : 0.03

  const factor = useRef(0)
  const applied = useRef<{ factor: number; layout: ExplodeLayout | null }>({ factor: Number.NaN, layout: null })

  // Transforms are applied imperatively: tracking and animation never re-render React.
  useFrame((_, delta) => {
    const g = group.current
    const state = useSceneStore.getState()
    const o = state.objects[id]
    if (!g || !o) return

    const k = 1 - Math.exp(-delta * SMOOTHING)
    g.position.lerp(tmpPos.set(...o.position), k)
    g.quaternion.slerp(tmpQuat.set(...o.quaternion), k)
    g.scale.setScalar(g.scale.x + (o.scale - g.scale.x) * k)

    // Virtual assembly: part poses come from the assembly state, not the explode layout.
    const asm = state.assemblingId === id ? state.assemblies[id] : undefined
    if (asm) {
      applied.current = { factor: Number.NaN, layout: null } // force a clean re-apply when leaving
      const kp = 1 - Math.exp(-delta * POSE_SMOOTHING)
      for (const part of index.parts) {
        const node = nodes.get(part.id)
        const pose = asm.poses[part.id]
        const base = bases.get(part.id)
        if (!node || !pose || !base) continue

        const target = tmpPos.set(pose.position[0], pose.position[1], pose.position[2])
        if (node.position.distanceToSquared(target) < 1e-6) node.position.copy(target)
        else node.position.lerp(target, kp)

        const q = quatMultiply(pose.delta, base) // final orientation = delta ∘ base
        partQuat.set(q[0], q[1], q[2], q[3])
        if (node.quaternion.angleTo(partQuat) < 1e-3) node.quaternion.copy(partQuat)
        else node.quaternion.slerp(partQuat, kp)
      }
      return
    }

    const target = state.views[id]?.exploded ? 1 : 0
    let f = factor.current
    if (f !== target) {
      f += (target - f) * (1 - Math.exp(-delta * EXPLODE_RATE))
      if (Math.abs(target - f) < 0.0005) f = target // land exactly on the assembled / exploded pose
      factor.current = f
    }

    if (applied.current.factor === f && applied.current.layout === layout) return
    applied.current = { factor: f, layout }
    for (const part of index.parts) {
      const node = nodes.get(part.id)
      if (!node) continue
      const p = partPosition(part, layout[part.id], f)
      node.position.set(p[0], p[1], p[2])
      const b = bases.get(part.id)
      if (b) node.quaternion.set(b[0], b[1], b[2], b[3]) // undo any assembly-mode rotation
    }
  })

  return (
    <group ref={group} userData={{ objectId: id }} position={init.position} quaternion={init.quaternion} scale={init.scale}>
      {index.parts.map((part) => (
        <PartMesh key={part.id} part={part} objectId={id} index={index} emphasis={emphasis} register={register} />
      ))}
      <ConnectionLines objectId={id} model={model} nodes={nodes} />
      <AssemblyOverlay objectId={id} model={model} index={index} nodes={nodes} />
    </group>
  )
}

export function ModelObject({ id }: { id: string }) {
  const modelId = useSceneStore((s) => s.objects[id]?.modelId)
  const model = useMemo(() => (modelId ? getModel(modelId) : undefined), [modelId])
  if (!model) return null
  return <ModelBody id={id} model={model} />
}