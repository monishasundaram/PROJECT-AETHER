import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Float32BufferAttribute, type BufferAttribute, type Group } from 'three'
import {
  evaluatePlacement,
  getAssemblySpec,
  portsOf,
  type ModelDef,
  type ModelIndex,
  type PlacementKind,
} from '@aether/engineering'
import { buildPartGeometry } from './partGeometry'
import { useSceneStore } from './sceneStore'

/** Ghost colour = what would happen if the part were released right now. */
const TONE: Record<PlacementKind, string> = {
  placed: '#22d3ee',
  free: '#22d3ee',
  snap: '#34d399',
  order: '#fbbf24',
  misaligned: '#fbbf24',
  'wrong-location': '#f87171',
  incompatible: '#f87171',
}

interface Props {
  objectId: string
  model: ModelDef
  index: ModelIndex
  nodes: Map<string, Group>
}

/** Rendered inside the model's group, so everything here is in model space. */
export function AssemblyOverlay({ objectId, model, index, nodes }: Props) {
  const spec = useMemo(() => getAssemblySpec(model.id), [model.id])

  // The part being carried, else the selected part.
  const activeId = useSceneStore((s) => {
    if (s.assemblingId !== objectId) return null
    if (s.grabbedPart !== null && s.grabbedPart.objectId === objectId) return s.grabbedPart.partId
    if (s.selectedPart !== null && s.selectedPart.objectId === objectId) return s.selectedPart.partId
    return null
  })
  const loose = useSceneStore((s) => activeId !== null && s.assemblies[objectId]?.placed[activeId] === false)

  const found = activeId !== null && loose ? index.byId.get(activeId) : undefined
  const part = found && found.kind === 'part' ? found : undefined

  const ghost = useMemo(() => (part ? buildPartGeometry(part.shape) : null), [part])
  useEffect(() => () => ghost?.dispose(), [ghost])

  const line = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3))
    return g
  }, [])
  useEffect(() => () => line.dispose(), [line])

  const seats = useMemo(
    () => (spec && part ? portsOf(model, spec, part.id).filter((p) => p.role === 'fit') : []),
    [model, spec, part],
  )

  const [kind, setKind] = useState<PlacementKind>('free')
  const lastKind = useRef<PlacementKind>('free')

  useFrame(() => {
    if (!spec || !part) return
    const asm = useSceneStore.getState().assemblies[objectId]
    if (!asm) return

    const k = evaluatePlacement(model, spec, asm, part.id).kind
    if (k !== lastKind.current) {
      lastKind.current = k
      setKind(k)
    }

    const from = nodes.get(part.id)?.position
    if (!from) return
    const pos = line.getAttribute('position') as BufferAttribute
    pos.setXYZ(0, from.x, from.y, from.z)
    pos.setXYZ(1, part.position[0], part.position[1], part.position[2])
    pos.needsUpdate = true
  })

  if (!spec || !part || !ghost) return null
  const color = TONE[kind]

  return (
    <group>
      <group position={part.position} rotation={part.rotation ?? [0, 0, 0]}>
        <mesh geometry={ghost} renderOrder={5}>
          <meshBasicMaterial color={color} transparent opacity={0.14} depthTest={false} depthWrite={false} />
        </mesh>
        <mesh geometry={ghost} renderOrder={6}>
          <meshBasicMaterial color={color} wireframe transparent opacity={0.45} depthTest={false} depthWrite={false} />
        </mesh>
      </group>

      <lineSegments geometry={line} frustumCulled={false} renderOrder={9}>
        <lineBasicMaterial color={color} transparent opacity={0.8} depthTest={false} />
      </lineSegments>

      {seats.map((s) => (
        <mesh key={s.mateId} position={s.at} renderOrder={10}>
          <sphereGeometry args={[0.05, 12, 8]} />
          <meshBasicMaterial color="#fbbf24" depthTest={false} />
        </mesh>
      ))}
    </group>
  )
}